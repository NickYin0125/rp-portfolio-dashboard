/**
 * Live browser verifier for the deployed Option B Portfolio service at
 * `http://rp-2607.localhost:18080/portfolio/`.
 *
 * Reads the viewer's Bearer session token from `process.env.RP_LIVE_TOKEN`
 * (never prints, logs, or embeds it in URLs or screenshots).
 *
 * Usage:
 *   node bff/scripts/verify-browser-live.mjs --stage=preseed
 *   node bff/scripts/verify-browser-live.mjs --stage=after-l1 --l1-id=<id>
 *   node bff/scripts/verify-browser-live.mjs --stage=final --l1-id=<id> --l2-id=<id>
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

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  }),
);
const STAGE = args.stage || 'final';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function assert(cond, msg) {
  if (!cond) throw new Error(`LIVE BROWSER ASSERTION FAILED: ${msg}`);
}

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
  assert(TOKEN.length > 0, 'RP_LIVE_TOKEN environment variable must be set');
  const chromeProfile = mkdtempSync(join(tmpdir(), 'rp-live-chrome-'));
  const dbgPort = 9400 + Math.floor(Math.random() * 400);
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

  const out = { stage: STAGE, origin: BASE_ORIGIN, project: PROJECT, capturedAt: new Date().toISOString() };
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
    assert(!!wsUrl, 'Failed to attach to headless Chrome CDP');
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });
    const cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });

    const waitFor = async (expr, label, maxTries = 80) => {
      for (let i = 0; i < maxTries; i++) {
        if (await cdp.eval(expr)) return;
        await sleep(150);
      }
      const diag = await cdp.eval(`({ href: location.href, text: document.body?.innerText?.slice(0, 500) })`).catch(() => null);
      throw new Error(`Timed out waiting for: ${label}\ndiag=${JSON.stringify(diag)}\nconsoleErrors=${JSON.stringify(cdp.consoleErrors)}\npageErrors=${JSON.stringify(cdp.pageErrors)}`);
    };

    const setSession = async () => {
      await cdp.eval(`localStorage.setItem('token', JSON.stringify({ type: 'Bearer', value: ${JSON.stringify(TOKEN)} }))`);
    };

    if (STAGE === 'preseed') {
      // 1. Signed-out check + /portfolio -> /portfolio/ redirect
      await cdp.send('Page.navigate', { url: `${BASE_ORIGIN}/portfolio` });
      await waitFor(`!!document.getElementById('auth-title')`, 'signed-out card');
      out.signedOut = await cdp.eval(`({
        url: location.href,
        pathname: location.pathname,
        title: document.getElementById('auth-title')?.textContent?.trim(),
        loginHref: document.querySelector('.auth-card a')?.getAttribute('href'),
        footer: document.querySelector('.footer')?.textContent?.trim(),
        hasDemoBadge: !!document.querySelector('.demo-badge'),
      })`);
      assert(out.signedOut.pathname === '/portfolio/', 'must redirect /portfolio -> /portfolio/');
      assert(out.signedOut.loginHref === '/ui/#login', 'must link to /ui/#login');
      assert(!out.signedOut.hasDemoBadge, 'signed-out must not fall back to demo');
      await cdp.shot('01-live-signed-out.png');

      // 2. Signed-in empty stream check (0 launches in clearing)
      await setSession();
      await cdp.send('Page.reload', {});
      await waitFor(`!!document.querySelector('.live-badge') && !!document.querySelector('.evidence')`, 'live empty stream');
      await sleep(200);
      out.emptyStream = await cdp.eval(`({
        url: location.href,
        liveBadge: document.querySelector('.live-badge')?.textContent?.trim(),
        rate: document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim(),
        reporting: document.querySelector('.coverage-value strong')?.textContent?.replace(/\\s+/g, ' ').trim(),
        attentionRow: document.querySelector('#mrow-${PROJECT}')?.textContent?.replace(/\\s+/g, ' ').trim(),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      })`);
      assert(out.emptyStream.liveBadge === 'Live', 'must show Live badge');
      assert(out.emptyStream.reporting === '0 of 1', `empty stream must show 0 of 1 counted, got ${out.emptyStream.reporting}`);
      await cdp.shot('02-live-empty-stream.png');
    } else if (STAGE === 'after-l1') {
      const l1Id = Number(args['l1-id']);
      await cdp.send('Page.navigate', { url: `${BASE_ORIGIN}/portfolio/` });
      await waitFor(`!!document.getElementById('auth-title')`, 'initial page ready');
      await setSession();
      await cdp.send('Page.reload', {});
      await waitFor(`document.querySelector('.coverage-value strong')?.textContent?.replace(/\\s+/g, ' ').trim() === '1 of 1'`, 'L1 overview loaded');
      await sleep(250);
      out.afterL1 = await cdp.eval(`({
        url: location.href,
        liveBadge: document.querySelector('.live-badge')?.textContent?.trim(),
        rate: document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim(),
        coverage: document.querySelector('.coverage-value')?.textContent?.replace(/\\s+/g, ' ').trim(),
        reporting: document.querySelector('.coverage-value strong')?.textContent?.replace(/\\s+/g, ' ').trim(),
        deltaText: document.querySelector('.metrics .metric:nth-child(1) .metric-detail b')?.textContent?.trim() || null,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      })`);
      assert(out.afterL1.rate === '90.0%', `expected 90.0% after L1, got ${out.afterL1.rate}`);
      assert(out.afterL1.reporting === '1 of 1', `expected 1 of 1 after L1, got ${out.afterL1.reporting}`);
      await cdp.shot('03-live-after-l1.png');

      // Open panel to confirm L1 numeric ID
      await cdp.eval(`document.getElementById('mrow-${PROJECT}')?.click()`);
      await waitFor(`!!document.querySelector('.cx')`, 'L1 project panel');
      out.afterL1PanelHref = await cdp.eval(`document.querySelector('.panel-recommendation .panel-links a.run-link')?.getAttribute('href')`);
      if (l1Id) {
        assert(out.afterL1PanelHref === `${BASE_ORIGIN}/ui/#${PROJECT}/launches/all/${l1Id}`, `expected L1 link #${l1Id}, got ${out.afterL1PanelHref}`);
      }
    } else if (STAGE === 'final') {
      const l1Id = Number(args['l1-id']);
      const l2Id = Number(args['l2-id']);
      assert(l1Id > 0 && l2Id > 0, 'final stage requires --l1-id and --l2-id');

      await cdp.send('Page.navigate', { url: `${BASE_ORIGIN}/portfolio/` });
      await waitFor(`!!document.getElementById('auth-title')`, 'initial page ready');
      await setSession();
      await cdp.send('Page.reload', {});
      await waitFor(`document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim() === '80.0%'`, 'final L2 overview');
      await sleep(250);

      // 1. Live Overview (EN)
      out.overviewEn = await cdp.eval(`({
        url: location.href,
        liveBadge: document.querySelector('.live-badge')?.textContent?.trim(),
        rate: document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim(),
        coverage: document.querySelector('.coverage-value')?.textContent?.replace(/\\s+/g, ' ').trim(),
        delta: document.querySelector('.metrics .metric:nth-child(1) .metric-detail')?.textContent?.trim(),
        reporting: document.querySelector('.coverage-value strong')?.textContent?.replace(/\\s+/g, ' ').trim(),
        footer: document.querySelector('.footer')?.textContent?.trim(),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      })`);
      assert(out.overviewEn.liveBadge === 'Live', 'must show Live badge');
      assert(out.overviewEn.rate === '80.0%', `expected 80.0%, got ${out.overviewEn.rate}`);
      assert(out.overviewEn.delta.includes('10.0 pp'), `expected -10.0 pp delta, got ${out.overviewEn.delta}`);
      assert(out.overviewEn.reporting === '1 of 1', `expected 1 of 1 reporting, got ${out.overviewEn.reporting}`);
      assert(out.overviewEn.overflowX === 0, 'no horizontal overflow in EN overview');
      await cdp.shot('04-live-overview-en.png');

      // 2. Explicit Refresh button triggers ?refresh=1 cleanly
      await cdp.eval(`document.querySelector('[aria-label="Refresh snapshot"]')?.click()`);
      await sleep(400);
      await waitFor(`document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim() === '80.0%'`, 'after refresh');

      // 3. ProjectPanel (EN)
      await cdp.eval(`document.getElementById('mrow-${PROJECT}')?.click()`);
      await waitFor(`!!document.querySelector('.cx')`, 'ProjectPanel');
      await sleep(200);
      out.panelEn = await cdp.eval(`({
        url: location.href,
        title: document.getElementById('cx-title')?.textContent?.trim(),
        primaryHref: document.querySelector('.panel-recommendation .panel-links a.run-link')?.getAttribute('href'),
        primaryText: document.querySelector('.panel-recommendation .panel-links a.run-link')?.textContent?.trim(),
        streamHref: document.querySelector('.panel-recommendation .panel-links a.detail-link')?.getAttribute('href'),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      })`);
      const expectedNativeUrl = `${BASE_ORIGIN}/ui/#${PROJECT}/launches/all/${l2Id}`;
      assert(out.panelEn.primaryHref === expectedNativeUrl, `expected primaryHref ${expectedNativeUrl}, got ${out.panelEn.primaryHref}`);
      assert(out.panelEn.overflowX === 0, 'no horizontal overflow with ProjectPanel open');
      await cdp.shot('05-live-panel-en.png');

      // 4. StreamDetail direct route + excluded launches (L4 adhoc)
      await cdp.send('Page.navigate', { url: `${BASE_ORIGIN}/portfolio/#/p/${PROJECT}/ccd-regression-sit?excluded=1` });
      await waitFor(`!!document.querySelector('.compare')`, 'StreamDetail');
      await sleep(250);
      out.streamDetail = await cdp.eval(`({
        url: location.href,
        title: document.querySelector('.dhead__title')?.textContent?.trim(),
        latestRate: document.querySelector('.runcard__rate')?.textContent?.trim(),
        delta: document.querySelector('.compare__delta .delta')?.textContent?.trim(),
        primaryHref: document.querySelector('.dhead__actions a.btn--primary')?.getAttribute('href'),
        hasExcludedRow: !!document.querySelector('tr.is-excluded'),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      })`);
      assert(out.streamDetail.latestRate === '80.00%', `expected 80.00%, got ${out.streamDetail.latestRate}`);
      assert(out.streamDetail.hasExcludedRow, 'excluded L4 adhoc row should be visible with ?excluded=1');
      assert(out.streamDetail.primaryHref === expectedNativeUrl, `expected detail link ${expectedNativeUrl}`);
      await cdp.shot('06-live-stream-detail-en.png');

      // 5. Locale switch to Hong Kong Traditional Chinese (zh-HK) on live Overview
      await cdp.send('Page.navigate', { url: `${BASE_ORIGIN}/portfolio/#/` });
      await waitFor(`!!document.querySelector('.evidence')`, 'return to overview');
      await cdp.eval(`(() => { const s = document.querySelector('.lang select'); s.value = 'zh-TW'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await waitFor(`document.documentElement.lang === 'zh-HK'`, 'zh-HK locale');
      await sleep(250);
      out.overviewZhHk = await cdp.eval(`({
        url: location.href,
        htmlLang: document.documentElement.lang,
        liveBadge: document.querySelector('.live-badge')?.textContent?.trim(),
        rate: document.querySelector('.metrics .metric:nth-child(1) .metric-lead strong')?.textContent?.trim(),
        delta: document.querySelector('.metrics .metric:nth-child(1) .metric-detail')?.textContent?.trim(),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      })`);
      assert(out.overviewZhHk.liveBadge === '線上', `expected 線上, got ${out.overviewZhHk.liveBadge}`);
      assert(out.overviewZhHk.overflowX === 0, 'no overflow in zh-HK');
      await cdp.shot('07-live-overview-zh-HK.png');

      // Record Portfolio console/page errors BEFORE leaving Portfolio for ReportPortal UI
      out.portfolioConsoleErrors = [...cdp.consoleErrors];
      out.portfolioPageErrors = [...cdp.pageErrors];
      assert(out.portfolioConsoleErrors.length === 0, `Portfolio console errors: ${out.portfolioConsoleErrors.join('; ')}`);
      assert(out.portfolioPageErrors.length === 0, `Portfolio page errors: ${out.portfolioPageErrors.join('; ')}`);

      // 6. Follow exact native ReportPortal Launch URL for L2
      await cdp.send('Page.navigate', { url: expectedNativeUrl });
      await sleep(3500);
      out.nativeLaunch = await cdp.eval(`({
        url: location.href,
        title: document.title,
        bodySample: document.body?.innerText?.replace(/\\s+/g, ' ').slice(0, 500),
      })`);
      await cdp.shot('08-live-rp-native-launch.png');
    }

    out.consoleErrors = cdp.consoleErrors;
    out.pageErrors = cdp.pageErrors;
    if (STAGE !== 'final') {
      assert(cdp.consoleErrors.length === 0, `Console errors: ${cdp.consoleErrors.join('; ')}`);
      assert(cdp.pageErrors.length === 0, `Page errors: ${cdp.pageErrors.join('; ')}`);
    } else {
      // Only assert zero Portfolio errors (native RP UI may log its own non-Portfolio warnings if API key vs UI JWT differs)
      out.note = 'Native RP tab checked after Portfolio assertions';
    }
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
