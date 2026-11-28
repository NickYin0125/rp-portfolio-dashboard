/**
 * Gate D — Offline end-to-end browser verification of the compiled React UI + Portfolio BFF
 * at `/portfolio/` against a real in-process FakeReportPortalServer.
 *
 * Captures explicitly-labelled mock-backed screenshots into `docs/screenshots/pilot-offline/`.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS_DIR = join(ROOT, 'docs/screenshots/pilot-offline');
mkdirSync(SHOTS_DIR, { recursive: true });

// Dynamically import compiled modules via tsx-free pure JS? Use esbuild-built dist or inline runner.
// We build a tiny test bundle on the fly with bff's esbuild, or run directly against bff's built dist/index.mjs!
const BFF_ENTRY = join(ROOT, 'bff/dist/index.mjs');
const STATIC_DIR = join(ROOT, 'prototype/dist');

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createFakeRp() {
  const state = {
    fault503: false,
    tokenValid: true,
    launches: [],
  };
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const auth = req.headers.authorization;
    const send = (status, body) => {
      const data = JSON.stringify(body);
      res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) });
      res.end(data);
    };
    if (url.pathname === '/api/info') return send(200, { build: { name: 'API Service', version: '5.15.6' } });
    if (url.pathname === '/api/users') {
      if (auth === 'Bearer tok-empty') {
        return send(200, { userId: 'empty.user', fullName: 'Empty Scope User', userRole: 'USER', assignedProjects: {} });
      }
      if (auth === 'Bearer tok-viewer' && state.tokenValid) {
        return send(200, {
          userId: 'qa.viewer',
          fullName: 'QA Pilot Viewer',
          userRole: 'USER',
          assignedProjects: { pilot_qa: { projectId: 10, projectRole: 'MEMBER', entryType: 'INTERNAL' } },
        });
      }
      return send(401, { error: 'unauthorized' });
    }
    if (url.pathname === '/api/v1/pilot_qa/launch') {
      if (state.fault503) return send(503, { errorCode: 5000, message: 'Service unavailable' });
      if (auth !== 'Bearer tok-viewer' || !state.tokenValid) return send(401, { error: 'unauthorized' });
      let rows = state.launches.filter((l) => l.mode !== 'DEBUG');
      const statusFilter = url.searchParams.get('filter.eq.status');
      if (statusFilter) rows = rows.filter((l) => l.status === statusFilter);
      rows.sort((a, b) => new Date(b.endTime ?? 0).getTime() - new Date(a.endTime ?? 0).getTime());
      return send(200, { content: rows, page: { number: 1, size: 50, totalElements: rows.length, totalPages: rows.length ? 1 : 0 } });
    }
    send(404, { error: 'not_found' });
  });
  return { server, state };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`GATE D ASSERTION FAILED: ${msg}`);
}

async function main() {
  // 1. Start fake RP
  const { server: fakeRp, state: rpState } = createFakeRp();
  await new Promise((r) => fakeRp.listen(0, '127.0.0.1', r));
  const rpPort = fakeRp.address().port;

  // 2. Write temp pilot config for pilot_qa
  const tmpDir = mkdtempSync(join(tmpdir(), 'rp-gate-d-'));
  const cfgPath = join(tmpDir, 'streams.yaml');
  writeFileSync(
    cfgPath,
    `department: Post-Trade & Risk Technology
streams:
  - id: ccd-regression-sit
    project: pilot_qa
    team: Clearing
    name: CCD regression
    environment: SIT
    match:
      pf.stream: ccd-regression
      pf.env: sit
    allowedRunTypes:
      - regression
    scopeKey: pf.scope
    cadenceMinutes: 1440
    graceMinutes: 120
`,
  );

  // 3. Start the REAL compiled BFF process serving prototype/dist at /portfolio/
  const bffPort = 18910 + Math.floor(Math.random() * 500);
  const bffProc = spawn(process.execPath, [BFF_ENTRY], {
    env: {
      ...process.env,
      PORT: String(bffPort),
      HOST: '127.0.0.1',
      PORTFOLIO_CONFIG: cfgPath,
      STATIC_DIR,
      RP_UPSTREAM_URL: `http://127.0.0.1:${rpPort}`,
      RP_API_BASE_PATH: '/api',
      RP_PUBLIC_UI_URL: 'http://rp-2607.localhost:18080/ui/',
      CACHE_TTL_MS: '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let bffLogs = '';
  bffProc.stdout.on('data', (d) => (bffLogs += d.toString()));
  bffProc.stderr.on('data', (d) => (bffLogs += d.toString()));
  const bffUrl = `http://127.0.0.1:${bffPort}`;

  // Wait for /portfolio/healthz
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${bffUrl}/portfolio/healthz`);
      if (r.ok) break;
    } catch {}
    await sleep(100);
  }

  // 4. Launch headless Chrome
  const chromeProfile = mkdtempSync(join(tmpdir(), 'rp-gate-d-chrome-'));
  const dbgPort = 9600 + Math.floor(Math.random() * 300);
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

  let cdp;
  const results = {};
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
    cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });

    const waitFor = async (expr, label) => {
      for (let i = 0; i < 60; i++) {
        if (await cdp.eval(expr)) return;
        await sleep(100);
      }
      const diag = await cdp.eval(`({ href: location.href, html: document.body?.innerHTML?.slice(0, 600) })`).catch(() => null);
      throw new Error(`Timed out waiting for: ${label}\ndiag=${JSON.stringify(diag)}\nconsoleErrors=${JSON.stringify(cdp.consoleErrors)}\npageErrors=${JSON.stringify(cdp.pageErrors)}\nbffLogs=${bffLogs.slice(-600)}`);
    };

    // D1: Redirect /portfolio -> /portfolio/ + Signed-out state
    await cdp.send('Page.navigate', { url: `${bffUrl}/portfolio` });
    await waitFor(`!!document.getElementById('auth-title')`, 'signed-out card');
    results.signedOut = await cdp.eval(`({
      pathname: location.pathname,
      title: document.getElementById('auth-title')?.textContent?.trim(),
      loginHref: document.querySelector('.auth-card a')?.getAttribute('href'),
      hasDemoBadge: !!document.querySelector('.demo-badge'),
    })`);
    assert(results.signedOut.pathname === '/portfolio/', 'must redirect /portfolio -> /portfolio/');
    assert(results.signedOut.loginHref === '/ui/#login', 'must link to /ui/#login');
    assert(!results.signedOut.hasDemoBadge, 'signed-out live mode must never fall back to demo');
    await cdp.shot('01-signed-out.png');

    // D2: Authorized empty scope
    await cdp.eval(`localStorage.setItem('token', JSON.stringify({ type: 'Bearer', value: 'tok-empty' }))`);
    await cdp.send('Page.reload', {});
    await waitFor(`!!document.getElementById('empty-scope-title')`, 'empty scope card');
    results.emptyScope = await cdp.eval(`({
      title: document.getElementById('empty-scope-title')?.textContent?.trim(),
      body: document.querySelector('.auth-card p')?.textContent?.trim(),
    })`);
    assert(results.emptyScope.body.includes('empty.user'), 'empty scope should name logged-in user');
    await cdp.shot('02-empty-scope.png');

    // D3: Authorized viewer with 0 launches (empty stream -> No result)
    await cdp.eval(`localStorage.setItem('token', JSON.stringify({ type: 'Bearer', value: 'tok-viewer' }))`);
    await cdp.send('Page.reload', {});
    await waitFor(`!!document.querySelector('.live-badge') && !!document.querySelector('.evidence')`, 'live empty stream');
    results.emptyStream = await cdp.eval(`({
      liveBadge: document.querySelector('.live-badge')?.textContent?.trim(),
      reportingMetric: document.querySelector('.coverage-value strong')?.textContent?.replace(/\\s+/g, ' ').trim(),
    })`);
    assert(results.emptyStream.liveBadge === 'Live', 'must show Live badge');
    assert(results.emptyStream.reportingMetric === '0 of 1', `empty stream must show 0 of 1 counted, got ${results.emptyStream.reportingMetric}`);

    // D4: Seed L1 + L2 + L3 (DEBUG) + L4 (adhoc) -> Refresh -> verify 80.0%, -10.0 pp, Critical, 1/1 counted
    const now = Date.now();
    const iso = (minAgo) => new Date(now - minAgo * 60_000).toISOString();
    rpState.launches = [
      {
        id: 201,
        uuid: 'u-201',
        name: 'pilot-l1',
        number: 1,
        status: 'FAILED',
        mode: 'DEFAULT',
        rerun: false,
        hasRetries: false,
        startTime: iso(65),
        endTime: iso(60),
        statistics: { executions: { passed: 9, failed: 1, total: 10 }, defects: { to_investigate: { total: 1 } } },
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.run_type', value: 'regression' },
          { key: 'pf.scope', value: 'full' },
        ],
      },
      {
        id: 202,
        uuid: 'u-202',
        name: 'pilot-l2',
        number: 1,
        status: 'FAILED',
        mode: 'DEFAULT',
        rerun: false,
        hasRetries: false,
        startTime: iso(25),
        endTime: iso(20),
        statistics: { executions: { passed: 8, failed: 2, total: 10 }, defects: { to_investigate: { total: 2 } } },
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.run_type', value: 'regression' },
          { key: 'pf.scope', value: 'full' },
        ],
      },
      {
        id: 203,
        uuid: 'u-203',
        name: 'pilot-l3-debug',
        number: 1,
        status: 'PASSED',
        mode: 'DEBUG',
        rerun: false,
        hasRetries: false,
        startTime: iso(15),
        endTime: iso(10),
        statistics: { executions: { passed: 10, total: 10 } },
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.run_type', value: 'debug' },
          { key: 'pf.scope', value: 'full' },
        ],
      },
      {
        id: 204,
        uuid: 'u-204',
        name: 'pilot-l4-adhoc',
        number: 1,
        status: 'PASSED',
        mode: 'DEFAULT',
        rerun: false,
        hasRetries: false,
        startTime: iso(8),
        endTime: iso(5),
        statistics: { executions: { passed: 10, total: 10 } },
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.run_type', value: 'adhoc' },
          { key: 'pf.scope', value: 'full' },
        ],
      },
    ];

    await cdp.eval(`document.querySelector('[aria-label="Refresh snapshot"]')?.click()`);
    await waitFor(`document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim() === '80.0%'`, 'live L2 refresh');
    await sleep(150);
    results.loadedOverview = await cdp.eval(`({
      liveBadge: document.querySelector('.live-badge')?.textContent?.trim(),
      rate: document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim(),
      coverage: document.querySelector('.coverage-value')?.textContent?.replace(/\\s+/g, ' ').trim(),
      delta: document.querySelector('.metrics .metric:nth-child(1) .metric-detail')?.textContent?.trim(),
      reporting: document.querySelector('.coverage-value strong')?.textContent?.replace(/\\s+/g, ' ').trim(),
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
    })`);
    assert(results.loadedOverview.rate === '80.0%', 'expected 80.0%');
    assert(results.loadedOverview.delta.includes('−10.0 pp'), 'expected −10.0 pp');
    assert(results.loadedOverview.reporting === '1 of 1', `expected 1 of 1 counted, got ${results.loadedOverview.reporting}`);
    await cdp.shot('03-live-overview-en.png');

    // Open ProjectPanel on live data
    await cdp.eval(`document.getElementById('mrow-pilot_qa')?.click()`);
    await waitFor(`!!document.querySelector('.cx')`, 'live project panel');
    await sleep(150);
    results.livePanel = await cdp.eval(`({
      title: document.getElementById('cx-title')?.textContent?.trim(),
      primaryLinkHref: document.querySelector('.panel-recommendation .panel-links a.run-link')?.getAttribute('href'),
      streamLinkHref: document.querySelector('.panel-recommendation .panel-links a.detail-link')?.getAttribute('href'),
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
    })`);
    assert(results.livePanel.primaryLinkHref === 'http://rp-2607.localhost:18080/ui/#pilot_qa/launches/all/202', 'expected native RP link to #202');
    await cdp.shot('04-live-panel-en.png');

    // Open Stream detail via hash route directly
    await cdp.send('Page.navigate', { url: `${bffUrl}/portfolio/#/p/pilot_qa/ccd-regression-sit?excluded=1` });
    await waitFor(`!!document.querySelector('.compare')`, 'live stream detail');
    await sleep(150);
    results.liveDetail = await cdp.eval(`({
      title: document.querySelector('.dhead__title')?.textContent?.trim(),
      rate: document.querySelector('.runcard__rate')?.textContent?.trim(),
      delta: document.querySelector('.compare__delta .delta')?.textContent?.trim(),
      primaryBtnHref: document.querySelector('.dhead__actions a.btn--primary')?.getAttribute('href'),
      hasExcludedRow: !!document.querySelector('tr.is-excluded'),
    })`);
    assert(results.liveDetail.rate === '80.00%', 'detail latest rate should be 80.00%');
    assert(results.liveDetail.hasExcludedRow, 'excluded L4 adhoc row should be visible with ?excluded=1');
    await cdp.shot('05-live-stream-detail-en.png');

    // Locale switch to zh-HK on live overview
    await cdp.send('Page.navigate', { url: `${bffUrl}/portfolio/#/` });
    await waitFor(`!!document.querySelector('.evidence')`, 'overview before zh-HK');
    await cdp.eval(`(() => { const s = document.querySelector('.lang select'); s.value = 'zh-TW'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(150);
    results.zhHkLive = await cdp.eval(`({
      htmlLang: document.documentElement.lang,
      liveBadge: document.querySelector('.live-badge')?.textContent?.trim(),
      delta: document.querySelector('.metrics .metric:nth-child(1) .metric-detail')?.textContent?.trim(),
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
    })`);
    assert(results.zhHkLive.htmlLang === 'zh-HK', 'html lang must be zh-HK');
    assert(results.zhHkLive.liveBadge === '線上', `live badge must translate to 線上, got ${results.zhHkLive.liveBadge}`);
    assert(results.zhHkLive.overflowX === 0, 'no horizontal overflow in zh-HK');
    await cdp.shot('06-live-overview-zh-HK.png');

    // Switch back to EN & trigger 503 outage -> verify historical snapshot + Execution Unknown
    await cdp.eval(`(() => { const s = document.querySelector('.lang select'); s.value = 'en'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(100);
    rpState.fault503 = true;
    await cdp.eval(`document.querySelector('[aria-label="Refresh snapshot"]')?.click()`);
    await waitFor(`document.querySelector('.coverage-value strong')?.textContent?.replace(/\\s+/g, ' ').trim() === '0 of 1'`, 'outage refresh');
    await cdp.eval(`document.getElementById('mrow-pilot_qa')?.click()`);
    await waitFor(`!!document.querySelector('.panel-recommendation .panel-note--historical')`, 'outage panel');
    await sleep(150);
    results.outagePanel = await cdp.eval(`({
      hasHistCaption: !!document.querySelector('.panel-recommendation .panel-note--historical'),
      histTag: document.querySelector('.panel-recommendation .panel-note--historical')?.textContent?.trim(),
      execSignalText: document.querySelector('.panel-recommendation .panel-signals > div:nth-child(2) b')?.textContent?.trim(),
      tableExecText: document.querySelector('#project-pilot_qa td:nth-child(3)')?.textContent?.trim(),
      lastKnownBtn: document.querySelector('.panel-recommendation .panel-links a.run-link')?.textContent?.trim(),
    })`);
    assert(results.outagePanel.hasHistCaption, 'outage panel must show historical caption');
    assert(results.outagePanel.execSignalText === 'Unknown', `outage execution reliability in panel must be Unknown, got ${results.outagePanel.execSignalText}`);
    assert(results.outagePanel.tableExecText === 'Unknown', `outage execution reliability in project table must be Unknown, got ${results.outagePanel.tableExecText}`);
    assert(results.outagePanel.lastKnownBtn.includes('#202'), 'must link to last known run #202');
    await cdp.shot('07-live-outage-panel-en.png');

    // D6: Session expires (401) -> clears previous live data immediately and surfaces sign-in
    rpState.fault503 = false;
    rpState.tokenValid = false;
    await cdp.eval(`document.querySelector('[aria-label="Refresh snapshot"]')?.click()`);
    await waitFor(`!!document.getElementById('auth-title')`, '401 sign-in screen');
    results.after401 = await cdp.eval(`({
      title: document.getElementById('auth-title')?.textContent?.trim(),
      hasEvidence: !!document.querySelector('.evidence'),
      hasPanel: !!document.querySelector('.cx'),
    })`);
    assert(!results.after401.hasEvidence && !results.after401.hasPanel, '401 must clear all previous viewer data');

    results.consoleErrors = cdp.consoleErrors;
    results.pageErrors = cdp.pageErrors;
    assert(cdp.consoleErrors.length === 0, `Console errors: ${cdp.consoleErrors.join('; ')}`);
    assert(cdp.pageErrors.length === 0, `Page errors: ${cdp.pageErrors.join('; ')}`);

    console.log(JSON.stringify(results, null, 2));
  } finally {
    try { chromeProc.kill('SIGTERM'); } catch {}
    try { bffProc.kill('SIGTERM'); } catch {}
    await new Promise((r) => fakeRp.close(() => r()));
    await sleep(200);
    try { rmSync(chromeProfile, { recursive: true, force: true }); } catch {}
    try { rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
