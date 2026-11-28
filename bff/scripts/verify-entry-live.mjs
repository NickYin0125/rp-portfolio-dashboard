/**
 * Verifies Option 1 (`?embed=rp` + SAMEORIGIN iframe) and Option 2A (`?entry=portal`
 * signed-out auto-redirect to `/ui/#login` + `sessionStorage.anonymousRedirectPath` handoff)
 * against live `http://rp-2607.localhost:18080`.
 *
 * Also supports `--check-rp-sidebar` once the REMOTE plugin manifest has been uploaded
 * by a ReportPortal administrator (`POST /api/v1/plugin`).
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS_DIR = join(ROOT, 'docs/screenshots/pilot-live');
mkdirSync(SHOTS_DIR, { recursive: true });

const BASE_ORIGIN = process.env.RP_LIVE_ORIGIN || 'http://rp-2607.localhost:18080';
const PROJECT = process.env.RP_PROJECT || 'clearing';
const TOKEN = process.env.RP_LIVE_TOKEN || '';
const CHECK_RP_SIDEBAR = process.argv.includes('--check-rp-sidebar');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (c, m) => {
  if (!c) throw new Error(`ENTRY VERIFY FAILED: ${m}`);
};

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id) {
        const p = this.pending.get(m.id);
        if (p) {
          this.pending.delete(m.id);
          if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`));
          else p.resolve(m.result);
        }
      } else {
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
          this.consoleErrors.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
        }
        if (m.method === 'Runtime.exceptionThrown') {
          this.pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        }
      }
    });
  }
  send(method, params = {}) {
    return new Promise((res, rej) => {
      const id = ++this.id;
      this.pending.set(id, { resolve: res, reject: rej, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  }
  async shot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const file = join(SHOTS_DIR, name);
    writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  }
}

async function main() {
  const chromeProfile = mkdtempSync(join(tmpdir(), 'rp-entry-chrome-'));
  const dbgPort = 9500 + Math.floor(Math.random() * 350);
  const chromeProc = spawn(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${chromeProfile}`,
      `--remote-debugging-port=${dbgPort}`,
      '--accept-lang=en-GB',
      '--window-size=1440,900',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  const out = {};
  try {
    let wsUrl;
    for (let i = 0; i < 60; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
        const page = list.find((t) => t.type === 'page');
        if (page?.webSocketDebuggerUrl) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {}
      await sleep(150);
    }
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });
    const cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });

    const waitFor = async (expr, label) => {
      for (let i = 0; i < 60; i++) {
        if (await cdp.eval(expr)) return;
        await sleep(150);
      }
      const diag = await cdp.eval(`({ href: location.href, text: document.body?.innerText?.slice(0, 300) })`).catch(() => null);
      throw new Error(`Timed out waiting for: ${label}, diag=${JSON.stringify(diag)}`);
    };

    // 1. Option 2A signed-out portal link -> auto-redirects to /ui/#login + sets anonymousRedirectPath
    await cdp.send('Page.navigate', { url: `${BASE_ORIGIN}/portfolio/?entry=portal&project=${PROJECT}` });
    await waitFor(`location.pathname.startsWith('/ui') && location.hash.includes('login')`, 'auto-redirect to /ui/#login');
    await sleep(400);
    out.portalAutoLogin = await cdp.eval(`({
      href: location.href,
      anonymousRedirectPath: sessionStorage.getItem('anonymousRedirectPath'),
      redirectGuardSet: !!sessionStorage.getItem('pf.portalRedirectAt'),
    })`);
    assert(
      out.portalAutoLogin.anonymousRedirectPath === JSON.stringify(`/${PROJECT}/plugin/portfolio`),
      `expected anonymousRedirectPath "/${PROJECT}/plugin/portfolio", got ${out.portalAutoLogin.anonymousRedirectPath}`,
    );

    // 2. Option 1 embedded mode (`?embed=rp`) with live session -> shows Full view pop-out button + live data
    if (TOKEN) {
      await cdp.eval(`localStorage.setItem('token', JSON.stringify({ type: 'Bearer', value: ${JSON.stringify(TOKEN)} }))`);
      await cdp.send('Page.navigate', { url: `${BASE_ORIGIN}/portfolio/?embed=rp` });
      await waitFor(`document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim() === '80.0%'`, 'embedded portfolio live data');
      await sleep(250);
      out.embeddedMode = await cdp.eval(`({
        href: location.href,
        liveBadge: document.querySelector('.live-badge')?.textContent?.trim(),
        rate: document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim(),
        fullViewText: document.querySelector('.fullview-link')?.textContent?.trim(),
        fullViewHref: document.querySelector('.fullview-link')?.getAttribute('href'),
        fullViewTarget: document.querySelector('.fullview-link')?.getAttribute('target'),
        lastProjectSaved: localStorage.getItem('pf.lastProject'),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      })`);
      assert(out.embeddedMode.fullViewHref === '/portfolio/', `expected /portfolio/, got ${out.embeddedMode.fullViewHref}`);
      assert(out.embeddedMode.fullViewTarget === '_blank', 'full view link must open in new tab');
      assert(out.embeddedMode.lastProjectSaved === PROJECT, `expected pf.lastProject=${PROJECT}`);
      assert(out.embeddedMode.overflowX === 0, 'zero overflow in embedded mode');
      await cdp.shot('09-live-embedded-mode-en.png');

      // 3. Optional: if REMOTE plugin manifest is already uploaded to RP, verify real RP sidebar + embedded iframe!
      if (CHECK_RP_SIDEBAR) {
        await cdp.send('Page.navigate', { url: `${BASE_ORIGIN}/ui/#${PROJECT}/plugin/portfolio` });
        await waitFor(`!!document.querySelector('iframe[src*="/portfolio/?embed=rp"]')`, 'RP REMOTE plugin iframe');
        await sleep(2000);
        out.rpNativeSidebar = await cdp.eval(`({
          href: location.href,
          iframeSrc: document.querySelector('iframe[src*="/portfolio/?embed=rp"]')?.getAttribute('src'),
          sidebarHasPortfolio: Array.from(document.querySelectorAll('a,button')).some(el => (el.textContent||'').trim() === 'Portfolio'),
        })`);
        await cdp.shot('10-live-rp-sidebar-remote-plugin.png');
      }
    }

    out.consoleErrors = cdp.consoleErrors;
    out.pageErrors = cdp.pageErrors;
    assert(cdp.consoleErrors.length === 0, `Console errors: ${cdp.consoleErrors.join('; ')}`);
    assert(cdp.pageErrors.length === 0, `Page errors: ${cdp.pageErrors.join('; ')}`);
    console.log(JSON.stringify(out, null, 2));
  } finally {
    try { chromeProc.kill('SIGTERM'); } catch {}
    await sleep(200);
    try { rmSync(chromeProfile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
