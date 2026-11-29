#!/usr/bin/env node
/**
 * Real-browser UX evidence collector for the Portfolio Dashboard UX Design Review Handoff.
 *
 * - Drives real Google Chrome via Chrome DevTools Protocol (CDP) using Node 22 built-ins.
 * - Reads live auth token strictly from `process.env.RP_LIVE_TOKEN` (never prints, logs, or persists it).
 * - Captures high-resolution PNG evidence across desktop, responsive, interactions, i18n, and edge states
 *   (clearly distinguishing `live-seeded-rp2607` from `simulated-local-bff`).
 * - Writes `manifests/evidence_manifest.json` with verified pixel dimensions, overflowX measurements,
 *   automated interaction assertions, and reproduction steps.
 */

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const HANDOFF_DIR = resolve(__dirname, '..');
const REPO_ROOT = resolve(HANDOFF_DIR, '..');

const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const NODE_BIN = '/Users/nick/.volta/bin/node';
const LIVE_ORIGIN = (process.env.RP_LIVE_ORIGIN || 'http://rp-2607.localhost:18080').replace(/\/+$/, '');
const LIVE_TOKEN = process.env.RP_LIVE_TOKEN || '';

if (!LIVE_TOKEN) {
  process.stderr.write('ERROR: RP_LIVE_TOKEN environment variable is required (source /tmp/rp_ux_review_env first).\n');
  process.exit(1);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function ensureDir(p) {
  mkdirSync(p, { recursive: true });
}

function pngDimensions(buf) {
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error('Invalid PNG buffer');
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

class ChromeSession {
  constructor() {
    this.chrome = null;
    this.ws = null;
    this.userDataDir = null;
    this.nextId = 0;
    this.pending = new Map();
    this.chromeVersion = '';
  }

  async start(width = 1440, height = 900) {
    this.userDataDir = mkdtempSync(join(tmpdir(), 'rp-ux-evidence-'));
    this.chrome = spawn(
      CHROME_BIN,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--hide-scrollbars',
        '--force-color-profile=srgb',
        '--font-render-hinting=none',
        `--window-size=${width},${height}`,
        '--remote-debugging-port=0',
        `--user-data-dir=${this.userDataDir}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );

    const wsUrl = await new Promise((resolveUrl, rejectUrl) => {
      let stderrBuf = '';
      const timer = setTimeout(() => rejectUrl(new Error('Timed out waiting for Chrome DevTools')), 15000);
      this.chrome.stderr.on('data', (chunk) => {
        stderrBuf += chunk.toString();
        const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          clearTimeout(timer);
          resolveUrl(m[1]);
        }
      });
      this.chrome.on('exit', (code) => {
        clearTimeout(timer);
        rejectUrl(new Error(`Chrome exited prematurely (${code})`));
      });
    });

    const port = new URL(wsUrl).port;
    const versionInfo = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    this.chromeVersion = versionInfo.Browser || 'Google Chrome';
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = targets.find((t) => t.type === 'page') || targets[0];
    if (!page) throw new Error('No Chrome page target found');

    this.ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else res(msg.result);
      }
    });

    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('DOM.enable');
    await this.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'light' }],
    });
    await this.setViewport(width, height);
  }

  send(method, params = {}) {
    return new Promise((resolveMsg, rejectMsg) => {
      const id = ++this.nextId;
      this.pending.set(id, { resolve: resolveMsg, reject: rejectMsg });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async setViewport(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await wait(120);
  }

  async evalJs(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) {
      throw new Error(`JS error: ${r.exceptionDetails.text || r.exceptionDetails.exception?.description || 'unknown'}`);
    }
    return r.result?.value;
  }

  async goto(url, waitMs = 400) {
    await this.send('Page.navigate', { url });
    await wait(waitMs);
  }

  async waitFor(fnExpr, timeoutMs = 15000, pollMs = 150) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const ok = await this.evalJs(`Boolean(${fnExpr})`);
        if (ok) return true;
      } catch {
        // Page navigating; keep polling.
      }
      await wait(pollMs);
    }
    throw new Error(`Timed out waiting for condition: ${fnExpr}`);
  }

  async waitFontsAndIdle(ms = 350) {
    await this.evalJs(`document.fonts ? document.fonts.ready.then(() => true) : true`).catch(() => {});
    await wait(ms);
  }

  async setAuthToken(origin, token) {
    await this.goto(`${origin}/portfolio/healthz`, 350);
    await this.evalJs(`
      localStorage.setItem('token', JSON.stringify({ type: 'Bearer', value: ${JSON.stringify(token)} }));
      localStorage.setItem('portfolio.locale', 'en');
      localStorage.setItem('portfolio.theme', 'light');
      true;
    `);
  }

  async clearAuthToken(origin) {
    await this.goto(`${origin}/portfolio/healthz`, 300);
    await this.evalJs(`localStorage.removeItem('token'); true;`);
  }

  async clickSelector(selector) {
    const box = await this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!box) throw new Error(`Element not found for click: ${selector}`);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    await wait(250);
  }

  async hoverSelector(selector) {
    const box = await this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!box) throw new Error(`Element not found for hover: ${selector}`);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
    await wait(180);
  }

  async pressKey(key, code = key, windowsVirtualKeyCode = 0) {
    const keyCodes = {
      Escape: { code: 'Escape', vk: 27 },
      Tab: { code: 'Tab', vk: 9 },
      Enter: { code: 'Enter', vk: 13 },
      '/': { code: 'Slash', vk: 191 },
    };
    const info = keyCodes[key] || { code, vk: windowsVirtualKeyCode };
    await this.send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key,
      code: info.code,
      windowsVirtualKeyCode: info.vk,
      nativeVirtualKeyCode: info.vk,
    });
    if (key.length === 1) {
      await this.send('Input.dispatchKeyEvent', { type: 'char', text: key });
    }
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code: info.code,
      windowsVirtualKeyCode: info.vk,
      nativeVirtualKeyCode: info.vk,
    });
    await wait(200);
  }

  async typeIntoSelector(selector, text) {
    await this.clickSelector(selector);
    await this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await this.send('Input.insertText', { text });
    await wait(250);
  }

  async measurePage() {
    return this.evalJs(`(() => {
      const doc = document.documentElement;
      const iframe = document.querySelector('iframe[src*="/portfolio/"]');
      let iframeOverflowX = null;
      let iframeLang = null;
      let iframeTheme = null;
      if (iframe && iframe.contentDocument) {
        const idoc = iframe.contentDocument.documentElement;
        iframeOverflowX = Math.max(0, idoc.scrollWidth - iframe.contentWindow.innerWidth);
        iframeLang = idoc.lang || null;
        iframeTheme = idoc.dataset.theme || null;
      }
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        scrollWidth: doc.scrollWidth,
        scrollHeight: doc.scrollHeight,
        overflowX: Math.max(0, doc.scrollWidth - window.innerWidth),
        lang: doc.lang || '',
        theme: doc.dataset.theme || 'light',
        iframeOverflowX,
        iframeLang,
        iframeTheme,
      };
    })()`);
  }

  async capturePng(relPath, { fullPage = false } = {}) {
    const absPath = join(HANDOFF_DIR, relPath);
    ensureDir(dirname(absPath));
    if (fullPage) {
      await wait(120);
      await this.evalJs(`new Promise(resolve => {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        requestAnimationFrame(() => requestAnimationFrame(() => {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
          setTimeout(() => resolve(window.scrollY), 160);
        }));
      })`);
      await wait(180);
    }
    const res = await this.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: fullPage,
    });
    const buf = Buffer.from(res.data, 'base64');
    writeFileSync(absPath, buf);
    const dims = pngDimensions(buf);
    const metrics = await this.measurePage();
    return { dims, bytes: buf.length, metrics };
  }

  async close() {
    try {
      this.ws?.close();
    } catch {}
    if (this.chrome) {
      const proc = this.chrome;
      const exited = new Promise((res) => proc.once('exit', res));
      proc.kill('SIGTERM');
      await Promise.race([exited, wait(3000)]);
      if (proc.exitCode === null) {
        proc.kill('SIGKILL');
        await wait(300);
      }
    }
    if (this.userDataDir && existsSync(this.userDataDir)) {
      rmSync(this.userDataDir, { recursive: true, force: true });
    }
  }
}

/**
 * Starts a local in-process mock ReportPortal server + compiled BFF (`bff/dist/index.mjs`)
 * on ephemeral localhost ports for reproducible edge-state captures (`simulated-local-bff`).
 */
async function startSimulatedStack() {
  const simDir = mkdtempSync(join(tmpdir(), 'rp-ux-sim-'));
  const now = Date.now();
  const h = (hrs) => new Date(now - hrs * 3600_000).toISOString();

  const state = {
    usersDelayMs: 0,
    usersStatus: 200,
    projectStatus: {},
    users: {
      'sim-viewer-full': {
        userId: 'sim_manager',
        fullName: 'Simulated Manager',
        userRole: 'USER',
        assignedProjects: {
          clearing: { projectId: 1, projectRole: 'MEMBER', entryType: 'INTERNAL' },
          risk: { projectId: 2, projectRole: 'MEMBER', entryType: 'INTERNAL' },
          trading: { projectId: 3, projectRole: 'MEMBER', entryType: 'INTERNAL' },
        },
      },
      'sim-viewer-empty': {
        userId: 'sim_new_user',
        fullName: 'Unassigned Viewer',
        userRole: 'USER',
        assignedProjects: {
          sim_new_user_personal: { projectId: 99, projectRole: 'PROJECT_MANAGER', entryType: 'PERSONAL' },
        },
      },
    },
    launchesByProject: {
      clearing: [
        {
          id: 9102,
          number: 2,
          name: 'CCD regression SIT',
          status: 'PASSED',
          mode: 'DEFAULT',
          startTime: h(3.5),
          endTime: h(3.0),
          attributes: [
            { key: 'pf.stream', value: 'ccd-regression' },
            { key: 'pf.env', value: 'sit' },
            { key: 'pf.run_type', value: 'regression' },
            { key: 'pf.scope', value: 'full' },
            { key: 'pf.business_date', value: '2026-11-27' },
          ],
          statistics: {
            executions: { total: 20, passed: 20, failed: 0, skipped: 0 },
            defects: {},
          },
          hasRetries: false,
          rerun: false,
        },
        {
          id: 9101,
          number: 1,
          name: 'CCD regression SIT',
          status: 'PASSED',
          mode: 'DEFAULT',
          startTime: h(27.5),
          endTime: h(27.0),
          attributes: [
            { key: 'pf.stream', value: 'ccd-regression' },
            { key: 'pf.env', value: 'sit' },
            { key: 'pf.run_type', value: 'regression' },
            { key: 'pf.scope', value: 'full' },
          ],
          statistics: {
            executions: { total: 20, passed: 20, failed: 0, skipped: 0 },
            defects: {},
          },
          hasRetries: false,
          rerun: false,
        },
      ],
      risk: [
        {
          id: 9202,
          number: 2,
          name: 'VaR engine regression SIT',
          status: 'FAILED',
          mode: 'DEFAULT',
          startTime: h(4.5),
          endTime: h(4.0),
          attributes: [
            { key: 'pf.stream', value: 'var-engine' },
            { key: 'pf.env', value: 'sit' },
            { key: 'pf.run_type', value: 'regression' },
            { key: 'pf.scope', value: 'full' },
            { key: 'pf.business_date', value: '2026-11-27' },
          ],
          statistics: {
            executions: { total: 25, passed: 19, failed: 6, skipped: 0 },
            defects: {
              to_investigate: { total: 2 },
              product_bug: { total: 2 },
              automation_bug: { total: 1 },
              system_issue: { total: 1 },
            },
          },
          hasRetries: false,
          rerun: false,
        },
        {
          id: 9201,
          number: 1,
          name: 'VaR engine regression SIT',
          status: 'FAILED',
          mode: 'DEFAULT',
          startTime: h(28.5),
          endTime: h(28.0),
          attributes: [
            { key: 'pf.stream', value: 'var-engine' },
            { key: 'pf.env', value: 'sit' },
            { key: 'pf.run_type', value: 'regression' },
            { key: 'pf.scope', value: 'full' },
          ],
          statistics: {
            executions: { total: 25, passed: 21, failed: 4, skipped: 0 },
            defects: { to_investigate: { total: 1 }, product_bug: { total: 3 } },
          },
          hasRetries: false,
          rerun: false,
        },
      ],
      trading: [
        {
          id: 9302,
          number: 2,
          name: 'OMS core regression SIT',
          status: 'PASSED',
          mode: 'DEFAULT',
          startTime: h(2.5),
          endTime: h(2.0),
          attributes: [
            { key: 'pf.stream', value: 'oms-core' },
            { key: 'pf.env', value: 'sit' },
            { key: 'pf.run_type', value: 'regression' },
            { key: 'pf.scope', value: 'full' },
          ],
          statistics: {
            executions: { total: 25, passed: 25, failed: 0, skipped: 0 },
            defects: {},
          },
          hasRetries: false,
          rerun: false,
        },
      ],
    },
  };

  const mockRp = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const sendJson = (status, body) => {
      const payload = JSON.stringify(body);
      res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) });
      res.end(payload);
    };

    if (url.pathname === '/api/info') {
      sendJson(200, { build: { name: 'API Service', version: '5.15.6' } });
      return;
    }

    if (url.pathname === '/api/users') {
      if (state.usersDelayMs > 0) await wait(state.usersDelayMs);
      if (state.usersStatus !== 200) {
        sendJson(state.usersStatus, { error: `simulated_${state.usersStatus}` });
        return;
      }
      const auth = req.headers.authorization || '';
      const tok = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      const user = state.users[tok];
      if (!user) {
        sendJson(401, { error: 'unauthorized' });
        return;
      }
      sendJson(200, user);
      return;
    }

    const m = /^\/api\/v1\/([^/]+)\/launch$/.exec(url.pathname);
    if (m) {
      const project = decodeURIComponent(m[1]);
      if (state.projectStatus[project]) {
        const st = state.projectStatus[project];
        sendJson(st, { errorCode: st * 10, message: `Simulated upstream ${st}` });
        return;
      }
      const auth = req.headers.authorization || '';
      const tok = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      const user = state.users[tok];
      if (!user) {
        sendJson(401, { error: 'unauthorized' });
        return;
      }
      if (!(project in user.assignedProjects)) {
        sendJson(403, { errorCode: 4003, message: 'ACCESS_DENIED' });
        return;
      }
      let rows = [...(state.launchesByProject[project] || [])];
      const attrFilter = url.searchParams.get('filter.has.compositeAttribute');
      if (attrFilter) {
        const reqAttrs = attrFilter.split(',').filter(Boolean).map((p) => p.split(':'));
        rows = rows.filter((l) =>
          reqAttrs.every(([k, v]) => (l.attributes || []).some((a) => a.key === k && a.value === v)),
        );
      }
      const stFilter = url.searchParams.get('filter.eq.status');
      if (stFilter) rows = rows.filter((l) => l.status === stFilter);
      sendJson(200, { content: rows, page: { number: 1, size: 50, totalElements: rows.length, totalPages: rows.length ? 1 : 0 } });
      return;
    }

    sendJson(404, { error: 'not_found' });
  });

  await new Promise((res) => mockRp.listen(0, '127.0.0.1', res));
  const rpPort = mockRp.address().port;

  // Allocate ephemeral free port for compiled BFF
  const probe = createServer();
  await new Promise((res) => probe.listen(0, '127.0.0.1', res));
  const bffPort = probe.address().port;
  await new Promise((res) => probe.close(res));

  const configPath = join(simDir, 'sim-streams.json');
  writeFileSync(
    configPath,
    JSON.stringify({
      department: 'Post-Trade & Risk Technology',
      streams: [
        {
          id: 'ccd-regression-sit',
          project: 'clearing',
          team: 'Clearing',
          name: 'CCD regression',
          environment: 'SIT',
          description: 'Continuous clearing cycle, full SIT regression',
          match: { 'pf.stream': 'ccd-regression', 'pf.env': 'sit' },
          allowedRunTypes: ['regression'],
        },
        {
          id: 'var-engine-regression-sit',
          project: 'risk',
          team: 'Market Risk',
          name: 'VaR engine regression',
          environment: 'SIT',
          description: 'Value-at-Risk Monte Carlo SIT regression',
          match: { 'pf.stream': 'var-engine', 'pf.env': 'sit' },
          allowedRunTypes: ['regression'],
        },
        {
          id: 'oms-core-regression-sit',
          project: 'trading',
          team: 'Equities Trading',
          name: 'OMS core regression',
          environment: 'SIT',
          description: 'Order management system routing SIT regression',
          match: { 'pf.stream': 'oms-core', 'pf.env': 'sit' },
          allowedRunTypes: ['regression'],
        },
      ],
    }),
  );

  const bffProc = spawn(NODE_BIN, [join(REPO_ROOT, 'bff/dist/index.mjs')], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(bffPort),
      PORTFOLIO_CONFIG: configPath,
      PORTFOLIO_BASE_PATH: '/portfolio',
      STATIC_DIR: join(REPO_ROOT, 'prototype/dist'),
      RP_UPSTREAM_URL: `http://127.0.0.1:${rpPort}`,
      RP_API_BASE_PATH: '/api',
      RP_PUBLIC_UI_URL: `${LIVE_ORIGIN}/ui/`,
      RP_TIMEOUT_MS: '8000',
      CACHE_TTL_MS: '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('Simulated BFF startup timeout')), 10000);
    bffProc.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('"listening"')) {
        clearTimeout(timer);
        res();
      }
    });
    bffProc.on('exit', (code) => {
      clearTimeout(timer);
      rej(new Error(`Simulated BFF exited (${code})`));
    });
  });

  return {
    bffOrigin: `http://127.0.0.1:${bffPort}`,
    state,
    async stop() {
      const exited = new Promise((res) => bffProc.once('exit', res));
      bffProc.kill('SIGTERM');
      await Promise.race([exited, wait(1500)]);
      if (bffProc.exitCode === null) {
        bffProc.kill('SIGKILL');
        await wait(200);
      }
      mockRp.closeAllConnections?.();
      await Promise.race([new Promise((res) => mockRp.close(res)), wait(1500)]);
      rmSync(simDir, { recursive: true, force: true });
    },
  };
}

async function main() {
  const session = new ChromeSession();
  const records = [];
  const interactionChecks = {};

  const recordEvidence = async (meta, { fullPage = false } = {}) => {
    const { dims, bytes, metrics } = await session.capturePng(meta.file, { fullPage });
    const entry = {
      id: meta.id,
      category: meta.category,
      file: meta.file,
      route: meta.route,
      hostContext: meta.hostContext,
      viewport: meta.viewport,
      captureMode: fullPage ? 'full-page' : 'viewport',
      language: meta.language || metrics.iframeLang || metrics.lang || 'en',
      theme: meta.theme || metrics.iframeTheme || metrics.theme || 'light',
      dataScenario: meta.dataScenario,
      interactionState: meta.interactionState,
      measurements: {
        width: dims.width,
        height: dims.height,
        bytes,
        overflowX: meta.hostContext === 'rp-embedded' ? (metrics.iframeOverflowX ?? metrics.overflowX) : metrics.overflowX,
        hostOverflowX: meta.hostContext === 'rp-embedded' ? metrics.overflowX : undefined,
      },
      reproductionSteps: meta.reproductionSteps,
    };
    records.push(entry);
    process.stdout.write(`Captured ${entry.id} -> ${entry.file} (${dims.width}x${dims.height}, overflowX=${entry.measurements.overflowX})\n`);
    return entry;
  };

  let sim = null;
  try {
    await session.start(1440, 900);
    await session.setAuthToken(LIVE_ORIGIN, LIVE_TOKEN);

    // =========================================================================
    // 1. DESKTOP (1920x1080 & 1440x900 — Embedded RP + Standalone + Dark Theme)
    // =========================================================================
    await session.setViewport(1440, 900);
    await session.goto(`${LIVE_ORIGIN}/ui/#clearing/launches/all`, 1200);
    await session.waitFor(`document.querySelector('a[href="#clearing/plugin/portfolio"]') && document.body.innerText.includes('Actions') && document.body.innerText.includes('Refresh')`, 20000);
    await session.waitFontsAndIdle(700);
    await recordEvidence({
      id: 'EV-DESK-01',
      category: 'desktop',
      file: 'evidence/desktop/01-rp-launches-sidebar-1440.png',
      route: '/ui/#clearing/launches/all',
      hostContext: 'rp-native',
      viewport: '1440x900',
      language: 'en',
      theme: 'light',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'ReportPortal native Launches view with Portfolio REMOTE plugin icon at sidebar position #1 (menuOrder: 0)',
      reproductionSteps: [
        'Authenticate to ReportPortal 26.0.7 at /ui/',
        'Navigate to /ui/#clearing/launches/all at 1440x900',
        'Verify Portfolio icon sits at top of left sidebar above Dashboards and Launches',
      ],
    });

    // Embedded Portfolio 1920x1080
    await session.setViewport(1920, 1080);
    await session.goto(`${LIVE_ORIGIN}/ui/#clearing/plugin/portfolio`, 1000);
    await session.waitFor(`(() => { const f = document.querySelector('iframe[src*="/portfolio/"]'); return f && f.contentDocument && f.contentDocument.querySelector('.exec') && f.contentDocument.querySelector('.ptable'); })()`, 20000);
    await session.waitFontsAndIdle(600);
    interactionChecks.embeddedIframe = await session.evalJs(`(() => {
      const f = document.querySelector('iframe[src*="/portfolio/"]');
      return {
        src: f?.src,
        sandbox: f?.getAttribute('sandbox'),
        rect: f?.getBoundingClientRect().toJSON(),
        hasFullViewButton: Boolean(f?.contentDocument?.querySelector('.fullview-link')),
      };
    })()`);
    await recordEvidence({
      id: 'EV-DESK-02',
      category: 'desktop',
      file: 'evidence/desktop/02-rp-embedded-portfolio-1920.png',
      route: '/ui/#clearing/plugin/portfolio',
      hostContext: 'rp-embedded',
      viewport: '1920x1080',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'ReportPortal REMOTE plugin iframe (/portfolio/?embed=rp) embedded inside RP shell at 1920x1080',
      reproductionSteps: [
        'Open /ui/#clearing/plugin/portfolio at 1920x1080',
        'Wait for same-origin iframe /portfolio/?embed=rp to finish loading .exec and .ptable',
      ],
    });

    // Embedded Portfolio 1440x900 + scrolled iframe proof
    await session.setViewport(1440, 900);
    await session.waitFontsAndIdle(500);
    await recordEvidence({
      id: 'EV-DESK-03',
      category: 'desktop',
      file: 'evidence/desktop/03-rp-embedded-portfolio-1440.png',
      route: '/ui/#clearing/plugin/portfolio',
      hostContext: 'rp-embedded',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'ReportPortal REMOTE plugin iframe (/portfolio/?embed=rp) top fold at 1440x900',
      reproductionSteps: [
        'Resize viewport to 1440x900 on /ui/#clearing/plugin/portfolio',
        'Capture top fold showing RP left rail, Portfolio topbar with Full view link, Executive Summary, and Management Attention',
      ],
    });

    await session.evalJs(`(() => {
      const f = document.querySelector('iframe[src*="/portfolio/"]');
      const target = f.contentDocument.getElementById('portfolio');
      target?.scrollIntoView({ block: 'start', behavior: 'instant' });
      return f.contentWindow.scrollY;
    })()`);
    await wait(350);
    await recordEvidence({
      id: 'EV-DESK-04',
      category: 'desktop',
      file: 'evidence/desktop/04-rp-embedded-portfolio-scrolled-1440.png',
      route: '/ui/#clearing/plugin/portfolio',
      hostContext: 'rp-embedded',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Iframe scrolled inside RP shell proving lower Portfolio Projects (3) table & filter bar inside same-origin iframe',
      reproductionSteps: [
        'On /ui/#clearing/plugin/portfolio at 1440x900, scroll iframe content to #portfolio',
        'Capture lower Portfolio table and filters inside the RP iframe container',
      ],
    });

    // Standalone 1920x1080 (viewport + full-page)
    await session.setViewport(1920, 1080);
    await session.goto(`${LIVE_ORIGIN}/portfolio/`, 600);
    await session.waitFor(`document.querySelector('.exec') && document.querySelector('.ptable')`, 15000);
    await session.waitFontsAndIdle(500);

    // Record live summary snapshot text for factual docs
    interactionChecks.liveSnapshotMetrics = await session.evalJs(`(() => {
      const cols = [...document.querySelectorAll('.exec__col')].map(c => c.innerText.replace(/\\s+/g, ' ').trim());
      const mrows = [...document.querySelectorAll('.mtable tbody .mrow')].map(r => r.innerText.replace(/\\s+/g, ' ').trim());
      const prows = [...document.querySelectorAll('.ptable tbody .prow')].map(r => r.innerText.replace(/\\s+/g, ' ').trim());
      const header = document.querySelector('.ovhead')?.innerText.replace(/\\s+/g, ' ').trim();
      const topbar = document.querySelector('.topbar')?.innerText.replace(/\\s+/g, ' ').trim();
      return { header, topbar, cols, mrows, prows };
    })()`);

    await recordEvidence({
      id: 'EV-DESK-05',
      category: 'desktop',
      file: 'evidence/desktop/05-standalone-overview-1920-vp.png',
      route: '/portfolio/#/',
      hostContext: 'standalone',
      viewport: '1920x1080',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Standalone Portfolio Overview default state (Projects tab, light theme, English) at 1920x1080 viewport',
      reproductionSteps: ['Open /portfolio/ at 1920x1080 while authenticated as viewer nick'],
    });
    await recordEvidence(
      {
        id: 'EV-DESK-06',
        category: 'desktop',
        file: 'evidence/desktop/06-standalone-overview-1920-full.png',
        route: '/portfolio/#/',
        hostContext: 'standalone',
        viewport: '1920x1080',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Standalone Portfolio Overview full-page capture at 1920x1080',
        reproductionSteps: ['Open /portfolio/ at 1920x1080 and capture full document height'],
      },
      { fullPage: true },
    );

    // Standalone 1440x900 (viewport + full-page)
    await session.setViewport(1440, 900);
    await session.waitFontsAndIdle(400);
    await recordEvidence({
      id: 'EV-DESK-07',
      category: 'desktop',
      file: 'evidence/desktop/07-standalone-overview-1440-vp.png',
      route: '/portfolio/#/',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Standalone Portfolio Overview default state at 1440x900 viewport',
      reproductionSteps: ['Open /portfolio/ at 1440x900 while authenticated as viewer nick'],
    });
    await recordEvidence(
      {
        id: 'EV-DESK-08',
        category: 'desktop',
        file: 'evidence/desktop/08-standalone-overview-1440-full.png',
        route: '/portfolio/#/',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Standalone Portfolio Overview full-page capture at 1440x900',
        reproductionSteps: ['Open /portfolio/ at 1440x900 and capture full document height'],
      },
      { fullPage: true },
    );

    // Dark theme standalone 1440x900
    await session.clickSelector('.topbar__right button.icon-btn:nth-of-type(2)');
    await session.waitFor(`document.documentElement.dataset.theme === 'dark'`, 5000);
    await wait(250);
    await recordEvidence(
      {
        id: 'EV-DESK-09',
        category: 'desktop',
        file: 'evidence/desktop/09-standalone-overview-dark-1440-full.png',
        route: '/portfolio/#/',
        hostContext: 'standalone',
        viewport: '1440x900',
        theme: 'dark',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Standalone Portfolio Overview after toggling dark theme via topbar theme button',
        reproductionSteps: [
          'Open /portfolio/ at 1440x900',
          'Click topbar theme toggle button (moon icon) to activate data-theme="dark"',
          'Capture full-page dark theme layout',
        ],
      },
      { fullPage: true },
    );
    // Toggle back to light theme
    await session.clickSelector('.topbar__right button.icon-btn:nth-of-type(2)');
    await session.waitFor(`document.documentElement.dataset.theme === 'light'`, 5000);
    await wait(200);

    // =========================================================================
    // 2. RESPONSIVE (1280x800 & 1024x768 standalone full/vp + embedded vp)
    // =========================================================================
    for (const [idx, dims] of [
      [1, { w: 1280, h: 800 }],
      [4, { w: 1024, h: 768 }],
    ]) {
      await session.setViewport(dims.w, dims.h);
      await session.goto(`${LIVE_ORIGIN}/portfolio/`, 400);
      await session.waitFor(`document.querySelector('.exec') && document.querySelector('.ptable')`, 15000);
      await session.waitFontsAndIdle(400);
      await recordEvidence({
        id: `EV-RESP-0${idx}`,
        category: 'responsive',
        file: `evidence/responsive/0${idx}-standalone-${dims.w}x${dims.h}-vp.png`,
        route: '/portfolio/#/',
        hostContext: 'standalone',
        viewport: `${dims.w}x${dims.h}`,
        dataScenario: 'live-seeded-rp2607',
        interactionState: `Standalone Overview viewport at ${dims.w}x${dims.h}`,
        reproductionSteps: [`Resize browser to ${dims.w}x${dims.h} and load /portfolio/`],
      });
      await recordEvidence(
        {
          id: `EV-RESP-0${idx + 1}`,
          category: 'responsive',
          file: `evidence/responsive/0${idx + 1}-standalone-${dims.w}x${dims.h}-full.png`,
          route: '/portfolio/#/',
          hostContext: 'standalone',
          viewport: `${dims.w}x${dims.h}`,
          dataScenario: 'live-seeded-rp2607',
          interactionState: `Standalone Overview full-page at ${dims.w}x${dims.h}`,
          reproductionSteps: [`Resize browser to ${dims.w}x${dims.h}, load /portfolio/, capture full document`],
        },
        { fullPage: true },
      );

      await session.goto(`${LIVE_ORIGIN}/ui/#clearing/plugin/portfolio`, 900);
      await session.waitFor(`(() => { const f = document.querySelector('iframe[src*="/portfolio/"]'); return f && f.contentDocument && f.contentDocument.querySelector('.exec'); })()`, 20000);
      await session.waitFontsAndIdle(500);
      await recordEvidence({
        id: `EV-RESP-0${idx + 2}`,
        category: 'responsive',
        file: `evidence/responsive/0${idx + 2}-embedded-${dims.w}x${dims.h}-vp.png`,
        route: '/ui/#clearing/plugin/portfolio',
        hostContext: 'rp-embedded',
        viewport: `${dims.w}x${dims.h}`,
        dataScenario: 'live-seeded-rp2607',
        interactionState: `Embedded RP Portfolio iframe at ${dims.w}x${dims.h} viewport`,
        reproductionSteps: [`Resize browser to ${dims.w}x${dims.h} and open /ui/#clearing/plugin/portfolio`],
      });
    }

    // =========================================================================
    // 3. INTERACTIONS (1440x900 live data)
    // =========================================================================
    await session.setViewport(1440, 900);
    await session.goto(`${LIVE_ORIGIN}/portfolio/`, 500);
    await session.waitFor(`document.querySelector('.exec__toggle') && document.querySelector('.ptable')`, 15000);
    await session.waitFontsAndIdle(400);

    // EV-INT-01: Executive Summary breakdown expanded
    await session.clickSelector('.exec__toggle');
    await session.waitFor(`document.querySelector('.exec.is-open')`, 5000);
    await session.evalJs(`window.scrollTo({ top: 0, behavior: 'instant' }); true;`);
    await wait(250);
    await recordEvidence({
      id: 'EV-INT-01',
      category: 'interactions',
      file: 'evidence/interactions/01-exec-breakdown-expanded-1440.png',
      route: '/portfolio/#/',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Executive Summary with "Show breakdown" expanded across all 4 cards',
      reproductionSteps: ['Open /portfolio/ at 1440x900', 'Click "Show breakdown" toggle button (.exec__toggle)'],
    });
    // Collapse breakdown
    await session.clickSelector('.exec__toggle');
    await wait(200);

    // EV-INT-02: Management Attention hover & keyboard focus-visible state
    await session.evalJs(`document.getElementById('mrow-risk')?.scrollIntoView({ block: 'center', behavior: 'instant' }); true;`);
    await wait(150);
    // Focus via real keyboard Tab from preceding element or focus + Tab so :focus-visible engages
    await session.evalJs(`(() => {
      const btn = document.getElementById('mrow-risk');
      const all = [...document.querySelectorAll('a[href], button:not([disabled]), input, select, [tabindex="0"]')];
      const idx = all.indexOf(btn);
      if (idx > 0) all[idx - 1].focus();
      return idx;
    })()`);
    await session.pressKey('Tab');
    await session.hoverSelector('#mrow-trading');
    interactionChecks.mgmtFocusVisible = await session.evalJs(`({
      activeId: document.activeElement?.id,
      matchesFocusVisible: document.activeElement?.matches(':focus-visible')
    })`);
    await recordEvidence({
      id: 'EV-INT-02',
      category: 'interactions',
      file: 'evidence/interactions/02-mgmt-attention-hover-focus-1440.png',
      route: '/portfolio/#/',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Management Attention table showing keyboard :focus-visible ring on #1 risk and mouse hover state on #2 trading',
      reproductionSteps: ['Tab-focus #mrow-risk in Management Attention', 'Hover pointer over #2 trading row'],
    });

    // EV-INT-03: Projects (3) tab with expanded project row showing inline stream sub-rows
    await session.clickSelector('#project-risk .prow__toggle');
    await session.waitFor(`document.querySelectorAll('.psub').length >= 3`, 5000);
    await session.evalJs(`document.getElementById('portfolio')?.scrollIntoView({ block: 'start', behavior: 'instant' }); true;`);
    await wait(300);
    await recordEvidence({
      id: 'EV-INT-03',
      category: 'interactions',
      file: 'evidence/interactions/03-projects-tab-expanded-row-1440.png',
      route: '/portfolio/#/?open=risk',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Portfolio table Projects (3) tab with risk project row expanded in-place displaying 3 inline stream sub-rows',
      reproductionSteps: ['Scroll to #portfolio', 'Click expand chevron (#project-risk .prow__toggle) on risk project row'],
    });
    // Collapse row
    await session.clickSelector('#project-risk .prow__toggle');
    await wait(200);

    // EV-INT-04 & 05: Streams (10) tab (viewport + full-page)
    await session.clickSelector('.toolbar__titlebar .segmented button:nth-child(2)');
    await session.waitFor(`document.querySelector('.matrix') && document.querySelectorAll('.srow').length === 10`, 5000);
    await session.evalJs(`document.getElementById('portfolio')?.scrollIntoView({ block: 'start', behavior: 'instant' }); true;`);
    await wait(300);
    await recordEvidence({
      id: 'EV-INT-04',
      category: 'interactions',
      file: 'evidence/interactions/04-streams-tab-1440-vp.png',
      route: '/portfolio/#/?view=streams',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Portfolio Streams (10) matrix tab scrolled into view at 1440x900',
      reproductionSteps: ['Click "Streams (10)" segmented control in #portfolio toolbar'],
    });
    await recordEvidence(
      {
        id: 'EV-INT-05',
        category: 'interactions',
        file: 'evidence/interactions/05-streams-tab-1440-full.png',
        route: '/portfolio/#/?view=streams',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Portfolio Streams (10) matrix full-page showing all 3 project groups and 10 reporting streams with sparklines and freshness meters',
        reproductionSteps: ['Switch to Streams (10) tab and capture full-page document'],
      },
      { fullPage: true },
    );

    // EV-INT-06: Keyboard '/' focuses search + Team filter dropdown open + status pills visible
    await session.clickSelector('.toolbar__titlebar .segmented button:nth-child(1)');
    await session.waitFor(`document.querySelector('.ptable')`, 5000);
    await session.evalJs(`document.getElementById('portfolio')?.scrollIntoView({ block: 'start', behavior: 'instant' }); true;`);
    await wait(200);
    // Test '/' shortcut
    await session.evalJs(`document.body.focus(); true;`);
    await session.pressKey('/');
    interactionChecks.slashSearchShortcut = await session.evalJs(`document.activeElement === document.querySelector('.search input')`);
    // Open Team filter dropdown
    await session.clickSelector('.toolbar__menus .fmenu:nth-child(1) .fmenu__btn');
    await session.waitFor(`document.querySelector('.fmenu__pop')`, 5000);
    await wait(200);
    await recordEvidence({
      id: 'EV-INT-06',
      category: 'interactions',
      file: 'evidence/interactions/06-filter-dropdown-team-1440.png',
      route: '/portfolio/#/',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Portfolio toolbar with Team multi-select filter popover open, search input, status chips, and sort select visible',
      reproductionSteps: ['Scroll to #portfolio', 'Verify "/" keyboard shortcut focuses search input', 'Click Team filter dropdown button'],
    });
    await session.pressKey('Escape');
    await wait(150);

    // EV-INT-07: Streams tab with Freshness dropdown open & Sort control visible
    await session.clickSelector('.toolbar__titlebar .segmented button:nth-child(2)');
    await session.waitFor(`document.querySelector('.matrix')`, 5000);
    await session.evalJs(`document.getElementById('portfolio')?.scrollIntoView({ block: 'start', behavior: 'instant' }); true;`);
    await wait(200);
    await session.clickSelector('.toolbar__menus .fmenu:nth-child(5) .fmenu__btn');
    await session.waitFor(`document.querySelector('.fmenu__pop')`, 5000);
    await wait(200);
    await recordEvidence({
      id: 'EV-INT-07',
      category: 'interactions',
      file: 'evidence/interactions/07-filter-freshness-streams-1440.png',
      route: '/portfolio/#/?view=streams',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Streams (10) toolbar with Freshness filter popover open, 6 display-state chips, grouping toggle, and sort select visible',
      reproductionSteps: ['Switch to Streams (10) view', 'Open Freshness filter menu popover'],
    });
    await session.pressKey('Escape');
    await wait(150);

    // EV-INT-08: Cross-filter — click Executive Summary "4 streams with failed test cases"
    await session.goto(`${LIVE_ORIGIN}/portfolio/`, 400);
    await session.waitFor(`document.querySelector('.exec__col:nth-child(2) .xlink')`, 15000);
    await session.clickSelector('.exec__col:nth-child(2) .xlink');
    await session.waitFor(`document.querySelector('.toolbar__active .chip') && location.hash.includes('sig=failed-cases')`, 5000);
    await wait(350);
    await recordEvidence(
      {
        id: 'EV-INT-08',
        category: 'interactions',
        file: 'evidence/interactions/08-crossfilter-failed-cases-1440-full.png',
        route: '/portfolio/#/?sig=failed-cases&view=streams',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Cross-filtered by clicking "4 streams with failed test cases" in Executive Summary — active filter chip & dual-scope behavior (D6)',
        reproductionSteps: ['Open /portfolio/', 'Click "4 streams with failed test cases" link in Test Quality card'],
      },
      { fullPage: true },
    );

    // EV-INT-09: Cross-filter — "1 interrupted" (expand breakdown and click exact interrupted link)
    await session.clickSelector('.toolbar__active .link-btn');
    await wait(200);
    await session.evalJs(`window.scrollTo({ top: 0, behavior: 'instant' }); true;`);
    await session.clickSelector('.exec__toggle');
    await session.waitFor(`document.querySelector('.exec__col:nth-child(3) .exec__more .xlink')`, 5000);
    await session.clickSelector('.exec__col:nth-child(3) .exec__more .xlink');
    await session.waitFor(`location.hash.includes('sig=interrupted')`, 5000);
    await wait(350);
    await recordEvidence(
      {
        id: 'EV-INT-09',
        category: 'interactions',
        file: 'evidence/interactions/09-crossfilter-interrupted-1440-full.png',
        route: '/portfolio/#/?sig=interrupted&view=streams',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Cross-filtered by "1 interrupted" — narrows table to EOD clearing batch while Management Attention preserves full scope and marks hidden projects "Not in table"',
        reproductionSteps: ['Expand Executive Summary breakdown', 'Click "1 interrupted" link in Execution Reliability card'],
      },
      { fullPage: true },
    );

    // EV-INT-10: Cross-filter — "1 overdue"
    await session.clickSelector('.toolbar__active .link-btn');
    await wait(200);
    await session.evalJs(`window.scrollTo({ top: 0, behavior: 'instant' }); true;`);
    await session.evalJs(`(() => {
      const btn = [...document.querySelectorAll('.exec__col:nth-child(4) .xlink--chip')].find(b => /overdue/i.test(b.textContent || ''));
      btn?.click();
      return Boolean(btn);
    })()`);
    await session.waitFor(`location.hash.includes('coverage=overdue')`, 5000);
    await wait(350);
    await recordEvidence(
      {
        id: 'EV-INT-10',
        category: 'interactions',
        file: 'evidence/interactions/10-crossfilter-overdue-1440-full.png',
        route: '/portfolio/#/?coverage=overdue&view=streams',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Cross-filtered by "1 overdue" chip in Reporting Confidence card — shows Margin calc smoke Staging',
        reproductionSteps: ['Click "1 overdue" exclusion chip in Reporting Confidence card'],
      },
      { fullPage: true },
    );

    // EV-INT-11, 12, 13: ProjectPanel drawers for risk, trading, clearing + Esc focus restoration check
    await session.goto(`${LIVE_ORIGIN}/portfolio/`, 400);
    await session.waitFor(`document.getElementById('mrow-risk')`, 15000);
    await session.clickSelector('#mrow-risk');
    await session.waitFor(`document.querySelector('.cx') && document.getElementById('cx-title')?.textContent?.trim() === 'risk'`, 5000);
    await wait(350);
    const panelFocusOnOpen = await session.evalJs(`document.activeElement?.id`);
    const panelPushClass = await session.evalJs(`document.documentElement.classList.contains('cx-push')`);
    await recordEvidence({
      id: 'EV-INT-11',
      category: 'interactions',
      file: 'evidence/interactions/11-panel-risk-1440.png',
      route: '/portfolio/#/?panel=risk',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'ProjectPanel side drawer open for risk at 1440x900 (pushed beside portfolio via cx-push)',
      reproductionSteps: ['Open /portfolio/ at 1440x900', 'Click #1 risk in Management Attention'],
    });
    // Test Esc close & focus restoration
    await session.pressKey('Escape');
    await session.waitFor(`!document.querySelector('.cx')`, 5000);
    await wait(150);
    const panelFocusAfterEsc = await session.evalJs(`document.activeElement?.id`);
    interactionChecks.projectPanelKeyboard = {
      panelFocusOnOpen,
      panelPushClass,
      escClosedPanel: true,
      focusRestoredToId: panelFocusAfterEsc,
    };

    // Trading drawer
    await session.clickSelector('#mrow-trading');
    await session.waitFor(`document.querySelector('.cx') && document.getElementById('cx-title')?.textContent?.trim() === 'trading'`, 5000);
    await wait(350);
    await recordEvidence({
      id: 'EV-INT-12',
      category: 'interactions',
      file: 'evidence/interactions/12-panel-trading-1440.png',
      route: '/portfolio/#/?panel=trading',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'ProjectPanel side drawer open for trading showing Algo pricing Critical, FIX gateway Running #4147, and Dropcopy No result',
      reproductionSteps: ['Click #2 trading in Management Attention'],
    });

    // Clearing drawer
    await session.clickSelector('#mrow-clearing');
    await session.waitFor(`document.querySelector('.cx') && document.getElementById('cx-title')?.textContent?.trim() === 'clearing'`, 5000);
    await wait(350);
    await recordEvidence({
      id: 'EV-INT-13',
      category: 'interactions',
      file: 'evidence/interactions/13-panel-clearing-1440.png',
      route: '/portfolio/#/?panel=clearing',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'ProjectPanel side drawer open for clearing showing CCD regression Critical, EOD clearing batch Interrupted, and NCD settlement Healthy',
      reproductionSteps: ['Click #3 clearing in Management Attention'],
    });

    // EV-INT-14: StreamDetail — risk / var-engine-regression-sit (full-page)
    await session.goto(`${LIVE_ORIGIN}/portfolio/#/p/risk/var-engine-regression-sit`, 500);
    await session.waitFor(`document.querySelector('.failures') && document.querySelector('.history svg')`, 15000);
    await session.waitFontsAndIdle(500);
    await recordEvidence(
      {
        id: 'EV-INT-14',
        category: 'interactions',
        file: 'evidence/interactions/14-stream-var-engine-1440-full.png',
        route: '/portfolio/#/p/risk/var-engine-regression-sit',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'StreamDetail full-page for VaR engine regression SIT (76.00%, 7-day trend chart, 4-color Failure Triage PB/AB/SI/TI, launch ledger, provenance)',
        reproductionSteps: ['Navigate to /portfolio/#/p/risk/var-engine-regression-sit at 1440x900'],
      },
      { fullPage: true },
    );

    // EV-INT-15: StreamDetail — clearing / ccd-regression-sit?excluded=1 (click real toggle!)
    await session.goto(`${LIVE_ORIGIN}/portfolio/#/p/clearing/ccd-regression-sit`, 500);
    await session.waitFor(`document.querySelector('.history .toggle input')`, 15000);
    await session.clickSelector('.history .toggle');
    await session.waitFor(`document.querySelector('.ltable tr.is-excluded')`, 5000);
    await session.waitFontsAndIdle(400);
    await recordEvidence(
      {
        id: 'EV-INT-15',
        category: 'interactions',
        file: 'evidence/interactions/15-stream-ccd-excluded-1440-full.png',
        route: '/portfolio/#/p/clearing/ccd-regression-sit?excluded=1',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'StreamDetail for CCD regression SIT with "Show excluded launches" toggled ON showing excluded adhoc points and ledger rows',
        reproductionSteps: [
          'Navigate to /portfolio/#/p/clearing/ccd-regression-sit',
          'Toggle "Show excluded launches" switch in Qualified run history panel',
        ],
      },
      { fullPage: true },
    );

    // EV-INT-16: StreamDetail — clearing / clearing-eod-batch-preprod (INTERRUPTED)
    await session.goto(`${LIVE_ORIGIN}/portfolio/#/p/clearing/clearing-eod-batch-preprod`, 500);
    await session.waitFor(`document.querySelector('.status-word--interrupted')`, 15000);
    await session.waitFontsAndIdle(400);
    await recordEvidence(
      {
        id: 'EV-INT-16',
        category: 'interactions',
        file: 'evidence/interactions/16-stream-eod-interrupted-1440-full.png',
        route: '/portfolio/#/p/clearing/clearing-eod-batch-preprod',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'StreamDetail for EOD clearing batch Pre-Prod showing INTERRUPTED execution reliability failure and no-trend delta',
        reproductionSteps: ['Navigate to /portfolio/#/p/clearing/clearing-eod-batch-preprod'],
      },
      { fullPage: true },
    );

    // EV-INT-17: StreamDetail — trading / fix-gateway-conformance-uat (Running #4147 + 100% baseline #4146)
    await session.goto(`${LIVE_ORIGIN}/portfolio/#/p/trading/fix-gateway-conformance-uat`, 500);
    await session.waitFor(`document.querySelector('.running') && document.querySelector('.compare')`, 15000);
    await session.waitFontsAndIdle(400);
    await recordEvidence(
      {
        id: 'EV-INT-17',
        category: 'interactions',
        file: 'evidence/interactions/17-stream-fix-running-1440-full.png',
        route: '/portfolio/#/p/trading/fix-gateway-conformance-uat',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'StreamDetail for FIX gateway conformance UAT showing live Running #4147 progress banner alongside completed 100.00% baseline #4146',
        reproductionSteps: ['Navigate to /portfolio/#/p/trading/fix-gateway-conformance-uat'],
      },
      { fullPage: true },
    );

    // EV-INT-18: Native ReportPortal launch drill-down #4121
    await session.goto(`${LIVE_ORIGIN}/ui/#risk/launches/all/4121`, 1400);
    await session.waitFor(`document.body.innerText.includes('76.00%') && document.body.innerText.includes('25')`, 20000);
    await session.waitFontsAndIdle(800);
    await recordEvidence({
      id: 'EV-INT-18',
      category: 'interactions',
      file: 'evidence/interactions/18-rp-native-launch-4121-1440.png',
      route: '/ui/#risk/launches/all/4121',
      hostContext: 'rp-native',
      viewport: '1440x900',
      language: 'en',
      theme: 'light',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Native ReportPortal Launch #4121 drill-down target showing matching 25 total / 19 passed / 6 failed (76.00%) and defect badges',
      reproductionSteps: ['Follow drill-down link from Portfolio to /ui/#risk/launches/all/4121'],
    });

    // =========================================================================
    // 4. INTERNATIONALIZATION (en, zh-CN, zh-TW / zh-HK at 1440x900)
    // =========================================================================
    await session.setViewport(1440, 900);
    await session.goto(`${LIVE_ORIGIN}/portfolio/`, 500);
    await session.waitFor(`document.querySelector('.lang select') && document.querySelector('.ptable')`, 15000);

    const switchLocale = async (code, expectedHtmlLang) => {
      await session.evalJs(`(() => {
        const sel = document.querySelector('.lang select');
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(sel, ${JSON.stringify(code)});
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        return sel.value;
      })()`);
      await session.waitFor(`document.documentElement.lang === ${JSON.stringify(expectedHtmlLang)}`, 5000);
      await session.waitFontsAndIdle(400);
    };

    const i18nSpecs = [
      { code: 'en', htmlLang: 'en', slug: 'en', ovId: 'EV-I18N-01', panId: 'EV-I18N-04', ovIdx: '01', panIdx: '04' },
      { code: 'zh-CN', htmlLang: 'zh-CN', slug: 'zh-CN', ovId: 'EV-I18N-02', panId: 'EV-I18N-05', ovIdx: '02', panIdx: '05' },
      { code: 'zh-TW', htmlLang: 'zh-HK', slug: 'zh-HK', ovId: 'EV-I18N-03', panId: 'EV-I18N-06', ovIdx: '03', panIdx: '06' },
    ];
    for (const loc of i18nSpecs) {
      await session.goto(`${LIVE_ORIGIN}/portfolio/`, 400);
      await session.waitFor(`document.querySelector('.lang select') && document.querySelector('.ptable')`, 15000);
      await switchLocale(loc.code, loc.htmlLang);
      await recordEvidence(
        {
          id: loc.ovId,
          category: 'internationalization',
          file: `evidence/internationalization/${loc.ovIdx}-overview-${loc.slug}-1440-full.png`,
          route: '/portfolio/#/',
          hostContext: 'standalone',
          viewport: '1440x900',
          language: loc.htmlLang,
          dataScenario: 'live-seeded-rp2607',
          interactionState: `Overview full-page in locale ${loc.code} (<html lang="${loc.htmlLang}">)`,
          reproductionSteps: [`Select locale "${loc.code}" in topbar language selector`, 'Capture Overview full-page'],
        },
        { fullPage: true },
      );

      await session.clickSelector('#mrow-risk');
      await session.waitFor(`document.querySelector('.cx')`, 5000);
      await wait(300);
      await recordEvidence({
        id: loc.panId,
        category: 'internationalization',
        file: `evidence/internationalization/${loc.panIdx}-panel-risk-${loc.slug}-1440.png`,
        route: '/portfolio/#/?panel=risk',
        hostContext: 'standalone',
        viewport: '1440x900',
        language: loc.htmlLang,
        dataScenario: 'live-seeded-rp2607',
        interactionState: `ProjectPanel for risk in locale ${loc.code} (<html lang="${loc.htmlLang}">)`,
        reproductionSteps: [`With locale "${loc.code}" active, open ProjectPanel for risk`],
      });
    }

    // StreamDetail in zh-CN & zh-HK
    for (const [id, idx, code, htmlLang, slug] of [
      ['EV-I18N-07', '07', 'zh-CN', 'zh-CN', 'zh-CN'],
      ['EV-I18N-08', '08', 'zh-TW', 'zh-HK', 'zh-HK'],
    ]) {
      await session.goto(`${LIVE_ORIGIN}/portfolio/#/p/risk/var-engine-regression-sit`, 500);
      await session.waitFor(`document.querySelector('.failures')`, 15000);
      await switchLocale(code, htmlLang);
      await recordEvidence(
        {
          id,
          category: 'internationalization',
          file: `evidence/internationalization/${idx}-stream-var-${slug}-1440-full.png`,
          route: '/portfolio/#/p/risk/var-engine-regression-sit',
          hostContext: 'standalone',
          viewport: '1440x900',
          language: htmlLang,
          dataScenario: 'live-seeded-rp2607',
          interactionState: `StreamDetail for VaR engine regression SIT in locale ${code} (<html lang="${htmlLang}">)`,
          reproductionSteps: [`Open /portfolio/#/p/risk/var-engine-regression-sit and select "${code}"`],
        },
        { fullPage: true },
      );
    }
    // Restore English
    await switchLocale('en', 'en');

    // =========================================================================
    // 5. EDGE STATES — LIVE (live-seeded-rp2607)
    // =========================================================================
    // EV-EDGE-01: Signed-out /portfolio/
    await session.clearAuthToken(LIVE_ORIGIN);
    await session.goto(`${LIVE_ORIGIN}/portfolio/`, 500);
    await session.waitFor(`document.querySelector('.auth-card')`, 15000);
    await session.waitFontsAndIdle(350);
    await recordEvidence({
      id: 'EV-EDGE-01',
      category: 'edge-states',
      file: 'evidence/edge-states/01-live-signed-out-1440.png',
      route: '/portfolio/#/',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Signed-out /portfolio/ renders Sign-in card pointing to /ui/#login with zero fallback to demo data',
      reproductionSteps: ['Remove localStorage.token on rp-2607 origin', 'Navigate to /portfolio/'],
    });

    // Restore live auth
    await session.setAuthToken(LIVE_ORIGIN, LIVE_TOKEN);

    // EV-EDGE-02: Empty search filter state
    await session.goto(`${LIVE_ORIGIN}/portfolio/`, 500);
    await session.waitFor(`document.querySelector('.search input')`, 15000);
    await session.typeIntoSelector('.search input', 'no-matching-stream-xyz');
    await session.waitFor(`document.querySelector('.matrix-empty')`, 5000);
    await wait(250);
    await recordEvidence({
      id: 'EV-EDGE-02',
      category: 'edge-states',
      file: 'evidence/edge-states/02-live-empty-search-1440.png',
      route: '/portfolio/#/?q=no-matching-stream-xyz',
      hostContext: 'standalone',
      viewport: '1440x900',
      dataScenario: 'live-seeded-rp2607',
      interactionState: 'Empty search filter state when query matches zero projects/streams',
      reproductionSteps: ['Open /portfolio/', 'Type "no-matching-stream-xyz" into search box'],
    });

    // EV-EDGE-03: No qualified run stream detail (dropcopy-recon-sit)
    await session.goto(`${LIVE_ORIGIN}/portfolio/#/p/trading/dropcopy-recon-sit`, 500);
    await session.waitFor(`document.querySelector('.empty-state')`, 15000);
    await session.waitFontsAndIdle(400);
    await recordEvidence(
      {
        id: 'EV-EDGE-03',
        category: 'edge-states',
        file: 'evidence/edge-states/03-live-no-qualified-run-1440-full.png',
        route: '/portfolio/#/p/trading/dropcopy-recon-sit',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Live "No result" stream detail (Dropcopy reconciliation SIT) with excluded launch automatically surfaced as sole evidence',
        reproductionSteps: ['Navigate to /portfolio/#/p/trading/dropcopy-recon-sit'],
      },
      { fullPage: true },
    );

    // EV-EDGE-04: Stale / Overdue stream detail (margin-calc-smoke-staging)
    await session.goto(`${LIVE_ORIGIN}/portfolio/#/p/risk/margin-calc-smoke-staging`, 500);
    await session.waitFor(`document.querySelector('.state-badge--stale')`, 15000);
    await session.waitFontsAndIdle(400);
    await recordEvidence(
      {
        id: 'EV-EDGE-04',
        category: 'edge-states',
        file: 'evidence/edge-states/04-live-stale-overdue-1440-full.png',
        route: '/portfolio/#/p/risk/margin-calc-smoke-staging',
        hostContext: 'standalone',
        viewport: '1440x900',
        dataScenario: 'live-seeded-rp2607',
        interactionState: 'Live "Stale / Overdue" stream detail (Margin calc smoke Staging, >38h overdue despite 100.00% last pass rate)',
        reproductionSteps: ['Navigate to /portfolio/#/p/risk/margin-calc-smoke-staging'],
      },
      { fullPage: true },
    );

    // =========================================================================
    // 6. EDGE STATES — SIMULATED LOCAL BFF (compiled bff/dist/index.mjs + mock RP)
    // =========================================================================
    sim = await startSimulatedStack();

    // EV-EDGE-05: Loading skeleton state (delayed upstream)
    await session.setAuthToken(sim.bffOrigin, 'sim-viewer-full');
    sim.state.usersDelayMs = 3500;
    await session.send('Page.navigate', { url: `${sim.bffOrigin}/portfolio/` });
    await session.waitFor(`document.querySelector('.skel--title') && document.querySelectorAll('.skel--row').length >= 8`, 8000, 60);
    await recordEvidence({
      id: 'EV-EDGE-05',
      category: 'edge-states',
      file: 'evidence/edge-states/05-sim-loading-skeleton-1440.png',
      route: '/portfolio/#/',
      hostContext: 'simulated-local-bff',
      viewport: '1440x900',
      dataScenario: 'simulated-local-bff',
      interactionState: 'Initial loading skeleton (.skel shimmer layout) captured during delayed BFF response',
      reproductionSteps: [
        'Start local compiled BFF against in-process mock RP with 3500ms /api/users delay',
        'Navigate to /portfolio/ and capture while .skel skeleton is rendered',
      ],
    });
    sim.state.usersDelayMs = 0;
    // Wait for warmed snapshot to finish so lastGood is populated in BFF memory!
    await session.waitFor(`document.querySelector('.exec') && document.querySelector('.ptable')`, 15000);
    await wait(300);

    // EV-EDGE-06: Authorized empty scope state
    await session.setAuthToken(sim.bffOrigin, 'sim-viewer-empty');
    await session.goto(`${sim.bffOrigin}/portfolio/`, 400);
    await session.waitFor(`document.getElementById('empty-scope-title')`, 10000);
    await session.waitFontsAndIdle(300);
    await recordEvidence({
      id: 'EV-EDGE-06',
      category: 'edge-states',
      file: 'evidence/edge-states/06-sim-empty-scope-1440.png',
      route: '/portfolio/#/',
      hostContext: 'simulated-local-bff',
      viewport: '1440x900',
      dataScenario: 'simulated-local-bff',
      interactionState: 'Authorized empty scope card when authenticated viewer has 0 assigned configured projects',
      reproductionSteps: [
        'Authenticate as simulated viewer with assignedProjects containing no configured portfolio projects',
        'Navigate to /portfolio/',
      ],
    });

    // EV-EDGE-07 & 08: Upstream HTTP 503 outage on `risk` (with warmed historical last-known snapshot!)
    await session.setAuthToken(sim.bffOrigin, 'sim-viewer-full');
    sim.state.projectStatus.risk = 503;
    await session.goto(`${sim.bffOrigin}/portfolio/`, 500);
    await session.waitFor(`document.querySelector('.mtable') && document.body.innerText.includes('503')`, 10000);
    await session.waitFontsAndIdle(350);
    await recordEvidence(
      {
        id: 'EV-EDGE-07',
        category: 'edge-states',
        file: 'evidence/edge-states/07-sim-outage-503-overview-1440-full.png',
        route: '/portfolio/#/',
        hostContext: 'simulated-local-bff',
        viewport: '1440x900',
        dataScenario: 'simulated-local-bff',
        interactionState: 'Upstream HTTP 503 outage on risk project: clearing & trading stay healthy, risk marked Unavailable with hatched Reporting Follow-up and Execution Unknown',
        reproductionSteps: [
          'Warm BFF cache/lastGood with healthy risk launches',
          'Inject HTTP 503 on /api/v1/risk/launch in mock RP server',
          'Reload /portfolio/',
        ],
      },
      { fullPage: true },
    );

    await session.clickSelector('#mrow-risk');
    await session.waitFor(`document.querySelector('.cx') && document.querySelector('.cx-action__caption--historical')`, 5000);
    await wait(300);
    await recordEvidence({
      id: 'EV-EDGE-08',
      category: 'edge-states',
      file: 'evidence/edge-states/08-sim-outage-503-panel-1440.png',
      route: '/portfolio/#/?panel=risk',
      hostContext: 'simulated-local-bff',
      viewport: '1440x900',
      dataScenario: 'simulated-local-bff',
      interactionState: 'ProjectPanel during HTTP 503 outage showing dashed historical last-known snapshot caption (D7) and Execution: Unknown',
      reproductionSteps: ['During simulated HTTP 503 outage on risk, click risk in Management Attention'],
    });
    delete sim.state.projectStatus.risk;

    // EV-EDGE-09: Upstream HTTP 502 / service error banner
    sim.state.usersStatus = 500;
    await session.goto(`${sim.bffOrigin}/portfolio/`, 500);
    await session.waitFor(`document.querySelector('.banner--unavailable')`, 10000);
    await session.waitFontsAndIdle(300);
    await recordEvidence({
      id: 'EV-EDGE-09',
      category: 'edge-states',
      file: 'evidence/edge-states/09-sim-error-502-banner-1440.png',
      route: '/portfolio/#/',
      hostContext: 'simulated-local-bff',
      viewport: '1440x900',
      dataScenario: 'simulated-local-bff',
      interactionState: 'Global service error alert banner (.banner--unavailable) when BFF returns HTTP 502 due to /api/users failure',
      reproductionSteps: ['Inject HTTP 500 on mock RP /api/users (BFF responds 502)', 'Load /portfolio/'],
    });

    // EV-EDGE-10: Session expired 401 clearing prior live data -> Sign-in card
    sim.state.usersStatus = 200;
    await session.goto(`${sim.bffOrigin}/portfolio/`, 500);
    await session.waitFor(`document.querySelector('.exec') && document.querySelector('.ptable')`, 10000);
    sim.state.usersStatus = 401;
    await session.clickSelector('.topbar__right button.icon-btn:nth-of-type(1)');
    await session.waitFor(`document.querySelector('.auth-card') && !document.querySelector('.exec')`, 10000);
    await wait(300);
    interactionChecks.sessionExpiryClearsData = await session.evalJs(`({
      hasAuthCard: Boolean(document.querySelector('.auth-card')),
      hasExec: Boolean(document.querySelector('.exec')),
      authMessage: document.querySelector('.auth-card p')?.textContent?.trim()
    })`);
    await recordEvidence({
      id: 'EV-EDGE-10',
      category: 'edge-states',
      file: 'evidence/edge-states/10-sim-session-expired-401-1440.png',
      route: '/portfolio/#/',
      hostContext: 'simulated-local-bff',
      viewport: '1440x900',
      dataScenario: 'simulated-local-bff',
      interactionState: 'Session expired (HTTP 401 on refresh): immediately clears previously rendered portfolio data and renders Sign-in card',
      reproductionSteps: [
        'Load healthy portfolio snapshot on simulated BFF',
        'Switch mock RP /api/users to return HTTP 401',
        'Click topbar Refresh button and verify previous data is cleared',
      ],
    });

    // Write manifests/evidence_manifest.json
    const manifestPath = join(HANDOFF_DIR, 'manifests/evidence_manifest.json');
    ensureDir(dirname(manifestPath));
    const manifest = {
      schemaVersion: '1.0',
      generatedAt: new Date().toISOString(),
      browser: session.chromeVersion,
      appVersion: '0.2.0',
      reportPortalVersion: '26.0.7 (service-api / service-ui 5.15.6)',
      dataScenarios: {
        'live-seeded-rp2607': 'Live ReportPortal 26.0.7 cluster at http://rp-2607.localhost:18080 with seeded launches across clearing, risk, and trading (viewer: nick).',
        'simulated-local-bff': 'Compiled BFF (bff/dist/index.mjs) + local in-process mock ReportPortal HTTP server on ephemeral localhost ports for deterministic loading/empty/503/502/401 states.',
      },
      totalScreenshots: records.length,
      automatedInteractionChecks: interactionChecks,
      evidence: records,
    };
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    process.stdout.write(`\nDone! Captured ${records.length} PNG files -> ${manifestPath}\n`);
  } finally {
    await session.close();
    if (sim) await sim.stop();
  }
}

main().catch((err) => {
  process.stderr.write(`FATAL: ${err?.stack || err}\n`);
  process.exit(1);
});
