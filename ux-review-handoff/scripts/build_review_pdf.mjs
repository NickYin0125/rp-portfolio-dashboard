#!/usr/bin/env node
/**
 * Builds the 16-page landscape UX Design Review PDF (`PORTFOLIO_UX_REVIEW.pdf`)
 * from captured real-browser PNG evidence and extracted JSON manifests.
 *
 * - Renders a cleanly typeset 16-slide landscape HTML document (297mm x 210mm per page)
 *   served over an ephemeral localhost HTTP server to headless Chrome CDP `Page.printToPDF`.
 * - Embeds actual high-resolution PNG screenshots from `evidence/` with exact `EV-*` IDs.
 * - Strictly factual and neutral (zero subjective design critique or recommendations).
 */

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const HANDOFF_DIR = resolve(__dirname, '..');
const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const evidenceManifest = JSON.parse(readFileSync(join(HANDOFF_DIR, 'manifests/evidence_manifest.json'), 'utf8'));
const designTokens = JSON.parse(readFileSync(join(HANDOFF_DIR, 'manifests/design_tokens.json'), 'utf8'));
const interactionInventory = JSON.parse(readFileSync(join(HANDOFF_DIR, 'manifests/interaction_inventory.json'), 'utf8'));

const timelineMetaPath = join(HANDOFF_DIR, 'evidence/video-keyframes/timeline_meta.json');
const timelineMeta = existsSync(timelineMetaPath) ? JSON.parse(readFileSync(timelineMetaPath, 'utf8')) : null;

const byId = new Map(evidenceManifest.evidence.map((e) => [e.id, e]));

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function imgCard(id, caption, extraClass = '') {
  const item = byId.get(id);
  if (!item) throw new Error(`Missing evidence ID for PDF: ${id}`);
  const badgeClass = item.dataScenario === 'simulated-local-bff' ? 'badge badge--sim' : 'badge badge--live';
  const badgeLabel = item.dataScenario === 'simulated-local-bff' ? 'simulated-local-bff' : 'live-seeded-rp2607';
  return `
    <figure class="shot ${extraClass}">
      <div class="shot__frame">
        <img src="/${esc(item.file)}" alt="${esc(id)}" />
      </div>
      <figcaption class="shot__cap">
        <span class="ev-id">${esc(id)}</span>
        <span class="${badgeClass}">${badgeLabel}</span>
        <span class="shot__meta">${esc(item.viewport)} · ${esc(item.captureMode)}</span>
        <span class="shot__text">${esc(caption || item.interactionState)}</span>
      </figcaption>
    </figure>
  `;
}

function pageWrap(pageNum, totalPages, sectionTag, title, subtitle, bodyHtml) {
  return `
    <section class="slide">
      <header class="slide__head">
        <div>
          <div class="slide__kicker">${esc(sectionTag)}</div>
          <h1 class="slide__title">${esc(title)}</h1>
          ${subtitle ? `<p class="slide__sub">${esc(subtitle)}</p>` : ''}
        </div>
        <div class="slide__num">
          <span>Portfolio Overview v0.2.0 · UX Review Handoff</span>
          <strong>${String(pageNum).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')}</strong>
        </div>
      </header>
      <div class="slide__body">${bodyHtml}</div>
      <footer class="slide__foot">
        <span>ReportPortal 26.0.7 (5.15.6) · Same-Origin Option B · Factual Evidence Package (Zero Design Critique)</span>
        <span>Page ${pageNum} of ${totalPages}</span>
      </footer>
    </section>
  `;
}

function swatchGrid(obj) {
  return Object.entries(obj)
    .map(([k, v]) => {
      const bg = v.startsWith('repeating-') ? `background:${v}` : `background:${v}`;
      return `<div class="swatch"><span class="swatch__chip" style="${esc(bg)}"></span><span class="swatch__name">${esc(k)}</span><span class="swatch__val">${esc(v)}</span></div>`;
    })
    .join('');
}

function buildHtml() {
  const TOTAL = 17;
  const checks = evidenceManifest.automatedInteractionChecks || {};
  const videoDuration = timelineMeta ? `${timelineMeta.durationFormatted} (${timelineMeta.durationSec}s, ${timelineMeta.width}x${timelineMeta.height} ${timelineMeta.codec})` : 'PORTFOLIO_WALKTHROUGH.mp4';
  const catCounts = evidenceManifest.evidence.reduce((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + 1;
    return acc;
  }, {});

  const respIds = ['EV-DESK-05', 'EV-DESK-02', 'EV-DESK-07', 'EV-DESK-03', 'EV-RESP-01', 'EV-RESP-03', 'EV-RESP-04', 'EV-RESP-06'];
  const respRows = respIds
    .map((id) => {
      const e = byId.get(id);
      if (!e) return '';
      const vw = Number(e.viewport.split('x')[0]);
      const innerW = e.hostContext === 'rp-embedded' ? `${vw - 56}px (iframe)` : `${vw}px`;
      const layoutNote =
        e.hostContext === 'rp-embedded' && vw <= 1280
          ? 'Exec Summary 2×2 (<=1240px inside iframe)'
          : vw <= 1024
            ? 'Exec Summary 2×2 (<=1240px)'
            : 'Exec Summary 4-col strip';
      return `<tr><td><code>${esc(id)}</code></td><td>${esc(e.viewport)}</td><td>${esc(e.hostContext)}</td><td>${innerW}</td><td>${e.measurements.overflowX}px</td><td>${layoutNote}</td></tr>`;
    })
    .join('');

  const slides = [];

  // PAGE 1 — Cover & Review Scope
  slides.push(`
    <section class="slide slide--cover">
      <div class="cover__grid">
        <div class="cover__left">
          <div class="cover__eyebrow">UX DESIGN REVIEW HANDOFF PACKAGE · NEUTRAL EVIDENCE BASELINE</div>
          <h1 class="cover__h1">ReportPortal<br/>Portfolio Overview</h1>
          <p class="cover__lead">
            Self-contained factual documentation, live browser evidence, extracted design system tokens,
            and interaction inventory for independent Senior Product Designer evaluation.
          </p>
          <table class="meta-table">
            <tbody>
              <tr><th>Application Version</th><td>Portfolio Overview <code>v0.2.0</code> (Read-Only Option B)</td></tr>
              <tr><th>Host Platform</th><td>ReportPortal <code>26.0.7</code> (<code>service-api</code> / <code>service-ui 5.15.6</code>)</td></tr>
              <tr><th>Repository Baseline</th><td>Commit <code>32f3508a</code> · Zero existing source files modified</td></tr>
              <tr><th>Browser &amp; Capture Date</th><td><code>${esc(evidenceManifest.browser)}</code> · <code>2026-11-27</code></td></tr>
              <tr><th>Evidence Package</th><td><strong>${evidenceManifest.totalScreenshots}</strong> real Chrome PNG screenshots · <strong>1</strong> live MP4 walkthrough (<code>${esc(videoDuration)}</code>)</td></tr>
              <tr><th>Data Scenarios</th><td>
                <span class="badge badge--live">live-seeded-rp2607</span> Real RP 26.0.7 cluster (3 projects, 10 streams, 60+ launches, viewer <code>nick</code>)<br/>
                <span class="badge badge--sim">simulated-local-bff</span> Compiled BFF + local mock RP for loading/empty/503/502/401 edge states
              </td></tr>
              <tr><th>Editorial Policy</th><td>100% factual &amp; evidence-based. Zero redesign proposals, zero subjective critique, zero fabricated data.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="cover__right">
          ${imgCard('EV-DESK-02', 'Embedded ReportPortal Portfolio via REMOTE JSON plugin (1920×1080 live)', 'shot--cover')}
          <div class="cover__pills">
            <div><strong>3</strong><span>Projects</span></div>
            <div><strong>10</strong><span>Reporting Streams</span></div>
            <div><strong>51</strong><span>Verified PNGs</span></div>
            <div><strong>3</strong><span>Locales (en/zh-CN/zh-HK)</span></div>
          </div>
        </div>
      </div>
    </section>
  `);

  // PAGE 2 — Product Positioning & Target Users
  slides.push(
    pageWrap(
      2,
      TOTAL,
      '02 · PRODUCT POSITIONING & TARGET USERS',
      'Department-Level Governance Layered Over Native ReportPortal',
      'Portfolio Overview complements project-scoped engineering triage in ReportPortal without altering RP core code, database, or CI SDKs.',
      `
      <div class="grid-2">
        <div class="col-stack">
          <div class="card">
            <h3>Product Boundary</h3>
            <ul class="bullets">
              <li><strong>Native ReportPortal (5.15.6):</strong> Single-project launch list, suite/test tree, failure logs, stack traces, and defect classification editing.</li>
              <li><strong>Portfolio Overview (v0.2.0):</strong> Cross-project department overview (<code>Post-Trade &amp; Risk Technology</code>) aggregating formal regression streams into 3 non-merged signals: <em>Test Quality</em>, <em>Execution Reliability</em>, and <em>Reporting Confidence</em>.</li>
              <li><strong>Zero Duplication:</strong> Every KPI and recommended action links directly back to native ReportPortal launches (<code>/ui/#&lt;project&gt;/launches/all/&lt;id&gt;</code>) for test-level debugging.</li>
            </ul>
          </div>
          <div class="card">
            <h3>Target Personas &amp; Decisions Supported</h3>
            <table class="data-table">
              <thead><tr><th>Persona</th><th>Primary Goal</th><th>Key Management Decision</th></tr></thead>
              <tbody>
                <tr><td><strong>Department / Eng Manager</strong></td><td>10-second morning scan across Clearing, Market Risk, Equities Trading</td><td>Which team needs management follow-up first vs reporting follow-up vs on track</td></tr>
                <tr><td><strong>QA Manager / Test Lead</strong></td><td>Govern release readiness &amp; triage backlog across 10 streams</td><td>Distinguish failed test cases from CI/harness breaks, overdue feeds, and uninvestigated <code>TI</code> items</td></tr>
                <tr><td><strong>Project / Delivery Lead</strong></td><td>Inspect 7-day trend &amp; comparable baseline per stream</td><td>Verify formal vs excluded adhoc/debug runs and jump to native RP failure logs</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="col-stack">
          ${imgCard('EV-DESK-01', 'Native ReportPortal Launches view (#clearing/launches/all) with Portfolio REMOTE plugin icon at sidebar #1')}
          ${imgCard('EV-DESK-03', 'Embedded Portfolio inside ReportPortal shell (#clearing/plugin/portfolio, 1440×900)')}
        </div>
      </div>
      `,
    ),
  );

  // PAGE 3 — Primary User Journeys
  slides.push(
    pageWrap(
      3,
      TOTAL,
      '03 · PRIMARY USER JOURNEYS',
      'Four End-to-End Manager & QA Workflows',
      'Both entry paths reuse ReportPortal’s existing same-origin Bearer session in localStorage without separate credentials.',
      `
      <div class="journey-row">
        <div class="jcard">
          <div class="jcard__n">Journey A</div>
          <h4>ReportPortal Sidebar Entry</h4>
          <p>Signed-in user clicks top sidebar icon <strong>Portfolio</strong> (<code>menuOrder: 0</code>) → opens <code>#clearing/plugin/portfolio</code> embedding <code>/portfolio/?embed=rp</code> → optional <strong>Full view ↗</strong> opens dedicated tab preserving filters/panel.</p>
        </div>
        <div class="jcard">
          <div class="jcard__n">Journey B</div>
          <h4>Portal Auto-Login Bookmark</h4>
          <p>User visits <code>/portfolio/?entry=portal&amp;project=clearing</code>. If signed in, loads immediately; if signed out, writes RP <code>sessionStorage.anonymousRedirectPath</code> and redirects to <code>/ui/#login</code> with 15s loop guard, returning after login.</p>
        </div>
        <div class="jcard">
          <div class="jcard__n">Journey C</div>
          <h4>Morning Executive Scan</h4>
          <p>Scan 4 Executive Summary pillars → optionally expand <em>Show breakdown</em> → scan ranked <em>Management Attention</em> rows → click project row to inspect <code>ProjectPanel</code> beside the portfolio.</p>
        </div>
        <div class="jcard">
          <div class="jcard__n">Journey D</div>
          <h4>Stream &amp; Native RP Drill-Down</h4>
          <p>Open <code>StreamDetail</code> for 7-day trend, excluded-run audit, and 5-category Failure Triage → click <strong>Open run #4121 ↗</strong> to verify identical counts (<code>76.00% · 25 / 19 / 6</code>) in native ReportPortal.</p>
        </div>
      </div>
      <div class="grid-3 mt-10">
        ${imgCard('EV-DESK-01', 'Entry: ReportPortal sidebar #1 (Portfolio icon above Dashboards & Launches)', 'shot--med')}
        ${imgCard('EV-INT-11', 'Triage: Contextual ProjectPanel open beside Overview for #1 risk', 'shot--med')}
        ${imgCard('EV-INT-18', 'Evidence: Native RP Launch #4121 matching 76.00% / 25 total / 19 passed / 6 failed', 'shot--med')}
      </div>
      `,
    ),
  );

  // PAGE 4 — Information Architecture & Host Boundary
  slides.push(
    pageWrap(
      4,
      TOTAL,
      '04 · INFORMATION ARCHITECTURE & HOST BOUNDARY',
      'Route Tree, URL Hash State & ReportPortal REMOTE Iframe Constraints',
      'Same-origin Option B architecture (/portfolio/ alongside /ui/ and /api/) with URL-encoded hash state and explicit iframe sandboxing.',
      `
      <div class="grid-2">
        <div class="col-stack">
          <div class="card">
            <h3>Application Route &amp; Endpoint Tree</h3>
            <pre class="codeblock">http://rp-2607.localhost:18080
├── /ui/#&lt;project&gt;/launches/all[/:launchId]     # Native ReportPortal UI
├── /ui/#&lt;project&gt;/plugin/portfolio             # RP REMOTE plugin host shell
│     └── &lt;iframe src="/portfolio/?embed=rp"
│           sandbox="allow-same-origin allow-scripts allow-popups"&gt;
└── /portfolio/                                 # Standalone React SPA + Read-Only BFF
      ├── /portfolio          -&gt; 302 /portfolio/
      ├── /portfolio/healthz  -&gt; 200 {"status":"ok"}
      ├── /portfolio/rp-plugin-manifest.json
      ├── /portfolio/api/overview[?refresh=1]   # Bearer auth, private no-store
      ├── /portfolio/#/                         # Overview (Projects default)
      ├── /portfolio/#/?view=streams&amp;sig=...&amp;coverage=...&amp;panel=...&amp;open=...
      └── /portfolio/#/p/&lt;project&gt;/&lt;streamId&gt;[?excluded=1&amp;run=&lt;id&gt;]</pre>
          </div>
          <div class="card">
            <h3>Measured ReportPortal 5.15.6 Iframe Constraints</h3>
            <ul class="bullets">
              <li><strong>Host Rail Deduction:</strong> RP fixed sidebar occupies <code>56px</code>; iframe receives <code>viewportWidth − 56px</code> (e.g. <code>1864px</code> at 1920, <code>1384px</code> at 1440, <code>1224px</code> at 1280).</li>
              <li><strong>Sandbox Boundary:</strong> RP host sets <code>sandbox="allow-same-origin allow-scripts allow-popups"</code> (omits <code>allow-top-navigation</code>). External links and <strong>Full view ↗</strong> open via <code>target="_blank"</code>; portal auto-login redirects are suppressed inside iframes.</li>
              <li><strong>Framing Headers:</strong> UI HTML returns <code>X-Frame-Options: SAMEORIGIN</code> + CSP <code>frame-ancestors 'self'</code>; API routes enforce <code>X-Frame-Options: DENY</code>.</li>
            </ul>
          </div>
        </div>
        <div class="col-stack">
          ${imgCard('EV-DESK-03', 'Embedded iframe top fold (1440×900): RP sidebar + Portfolio topbar with Full view ↗')}
          ${imgCard('EV-DESK-04', 'Embedded iframe scrolled to #portfolio: proves lower Projects (3) table inside iframe')}
        </div>
      </div>
      `,
    ),
  );

  // PAGE 5 — Full Dashboard Overview
  slides.push(
    pageWrap(
      5,
      TOTAL,
      '05 · FULL DASHBOARD OVERVIEW',
      'Embedded Host Context vs Full-Page Standalone Portfolio Layout',
      'Vertical reading hierarchy: TopBar → Department Header → Executive Summary → Management Attention → Portfolio Table & Toolbar → Footer.',
      `
      <div class="grid-2-uneven">
        <div class="col-stack">
          ${imgCard('EV-DESK-02', 'Embedded inside ReportPortal 26.0.7 at 1920×1080 (iframe rect 1864×1080, overflowX=0)', 'shot--tall-left')}
          <div class="card">
            <h3>Live Dataset Snapshot (<code>live-seeded-rp2607</code>)</h3>
            <ul class="bullets">
              <li><strong>Viewer:</strong> Non-admin <code>nick</code> (<code>nickhwyin</code>), assigned to <code>clearing</code>, <code>risk</code>, <code>trading</code>.</li>
              <li><strong>Scope:</strong> 3 projects · 3 teams · 10 reporting streams · 60+ launches · 1,320+ scenarios over 7 days.</li>
              <li><strong>Zero Horizontal Overflow:</strong> Measured <code>overflowX = 0</code> on both standalone and embedded surfaces at 1920×1080 and 1440×900.</li>
            </ul>
          </div>
        </div>
        <div>
          ${imgCard('EV-DESK-08', 'Full-page standalone Overview at 1440×900 (document height 1390px, Projects tab default)', 'shot--fullpage')}
        </div>
      </div>
      `,
    ),
  );

  // PAGE 6 — Executive Summary
  slides.push(
    pageWrap(
      6,
      TOTAL,
      '06 · EXECUTIVE SUMMARY',
      'Four Separated Risk Pillars, Coverage Denominators & Expanded Breakdown',
      'Each pillar presents metric → interpretation → context, with on-demand rule explanations and click-to-filter links.',
      `
      <div class="col-stack">
        ${imgCard('EV-INT-01', 'Executive Summary with "Show breakdown" expanded across all 4 cards (1440×900 live)', 'shot--wide')}
        <table class="data-table mt-8">
          <thead><tr><th>Pillar</th><th>Live Headline Value</th><th>Denominator / Context</th><th>Cross-Filter Targets (URL Hash)</th></tr></thead>
          <tbody>
            <tr><td><strong>1. Project Health</strong></td><td><code>3 of 3 projects</code> need management action</td><td>Partition: Management action (3) + Reporting follow-up (0) + On track (0); overlapping signals 3 quality · 1 execution · 3 reporting</td><td><code>pstatus=attention</code>, <code>pstatus=gaps</code>, <code>pstatus=ontrack</code> (Projects view)</td></tr>
            <tr><td><strong>2. Test Quality</strong></td><td><code>89.4%</code> case pass rate (<code>▼ −5.6 pp</code> like-for-like)</td><td><code>Counted: 7 of 10 applicable streams · 160 test cases</code> (paired across 7 same-scope streams); 4 failed, 3 all-passed, 3 not counted</td><td><code>sig=failed-cases</code> (switches to Streams view, scrolls to table)</td></tr>
            <tr><td><strong>3. Execution Reliability</strong></td><td><code>1 of 9 latest runs</code> had an execution problem</td><td><code>1 interrupted · 1 running</code> (in-progress runs explicitly not counted until complete); 0 setup failures, 0 zero-case runs</td><td><code>sig=interrupted,setup-failure,no-cases</code> or individual breakdown links</td></tr>
            <tr><td><strong>4. Reporting Confidence</strong></td><td><code>7/10</code> streams current and complete</td><td>Unit pip bar (1 block per stream) + named exclusion chips: <code>1 no qualified run</code>, <code>1 overdue</code>, <code>1 incomplete run</code></td><td><code>coverage=unavailable,no-result,overdue,incomplete</code> or single exclusion chip</td></tr>
          </tbody>
        </table>
      </div>
      `,
    ),
  );

  // PAGE 7 — Portfolio Overview (Projects & Streams)
  slides.push(
    pageWrap(
      7,
      TOTAL,
      '07 · PORTFOLIO OVERVIEW TABLES',
      'Dual-Mode Portfolio Table: Projects Roll-Up & 10-Stream Matrix',
      'Segmented control switches between Projects (3) and Streams (10), automatically clearing opposite-view table-only filters.',
      `
      <div class="grid-2">
        <div class="col-stack">
          ${imgCard('EV-INT-03', 'Projects (3) view with risk row expanded inline via chevron (.prow__toggle, ?open=risk)', 'shot--med-tall')}
          <div class="card">
            <h3>Projects Table Schema &amp; Controls</h3>
            <ul class="bullets">
              <li><strong>Columns (9):</strong> Project·Team, Status, Test Quality, Execution, Reporting Confidence (pips + gap summary), Pass Rate (with coverage sub-caption), Change (with <code>N down</code>), Stream state glyphs, Open chevron.</li>
              <li><strong>Row Interactions:</strong> Clicking row body or pressing <code>Enter</code>/<code>Space</code> opens <code>ProjectPanel</code>; clicking chevron expands inline <code>.psub</code> stream sub-rows (click opens <code>StreamDetail</code>).</li>
              <li><strong>Filters &amp; Sorts:</strong> Status chips (<code>Management action</code>, <code>Reporting follow-up</code>, <code>On track</code>) + 5 sorts (<code>Priority</code>, <code>Name</code>, <code>Pass rate</code>, <code>Change</code>, <code>Coverage</code>).</li>
            </ul>
          </div>
        </div>
        <div class="col-stack">
          ${imgCard('EV-INT-05', 'Streams (10) matrix full-page showing all 3 project groups, sparklines, freshness meters, and live Running dot', 'shot--fullpage')}
        </div>
      </div>
      `,
    ),
  );

  // PAGE 8 — Management Attention
  slides.push(
    pageWrap(
      8,
      TOTAL,
      '08 · MANAGEMENT ATTENTION',
      'Deterministic Priority Queue & Decision Rows',
      'Ranks projects needing Management action first (cap 8 + Show all), followed by Reporting follow-up (cap 3 + Show all).',
      `
      <div class="col-stack">
        ${imgCard('EV-INT-02', 'Management Attention capturing keyboard :focus-visible ring on #1 risk and pointer hover state on #2 trading', 'shot--wide')}
        <table class="data-table mt-8">
          <thead><tr><th>Rank</th><th>Project · Team</th><th>Primary Risk Tag &amp; Stream</th><th>Impact</th><th>Recommended Action (P7a)</th><th>Secondary Signals &amp; Evidence</th></tr></thead>
          <tbody>
            <tr><td><code>#1</code></td><td><strong>risk</strong> · Team Market Risk</td><td><code>TEST QUALITY</code> · Critical: VaR engine regression <code>SIT</code></td><td><code>6 of 25 failed · −8.0 pp</code></td><td>Triage 2 uninvestigated failures</td><td><code>+2 more</code> (quality + reporting dots) · Run <code>#4121 ↗</code></td></tr>
            <tr><td><code>#2</code></td><td><strong>trading</strong> · Team Equities Trading</td><td><code>TEST QUALITY</code> · Critical: Algo pricing engine <code>Pre-Prod</code></td><td><code>5 of 20 failed · −20.0 pp</code></td><td>Triage 2 uninvestigated failures</td><td><code>+1 more</code> (reporting dot) · Run <code>#4153 ↗</code></td></tr>
            <tr><td><code>#3</code></td><td><strong>clearing</strong> · Team Clearing</td><td><code>TEST QUALITY</code> · Critical: CCD regression <code>SIT</code></td><td><code>4 of 20 failed · −10.0 pp</code></td><td>Triage 2 uninvestigated failures</td><td><code>+2 more</code> (execution + reporting dots) · Run <code>#4105 ↗</code></td></tr>
          </tbody>
        </table>
      </div>
      `,
    ),
  );

  // PAGE 9 — Contextual ProjectPanel & Primary StreamDetail
  slides.push(
    pageWrap(
      9,
      TOTAL,
      '09 · CONTEXTUAL PROJECT PANEL & STREAM DETAIL (1/2)',
      'Contextual Slide-Over Drawer (ProjectPanel) & VaR Engine Stream Detail',
      'Focus-and-context ProjectPanel pushes beside Overview (>=1400px); StreamDetail presents latest vs previous run, 7-day trend, and 5-group Failure Triage.',
      `
      <div class="grid-2">
        <div class="col-stack">
          ${imgCard('EV-INT-11', 'ProjectPanel (risk): pushed drawer (cx-push), recommended action, 3 grouped issues, stream cards', 'shot--med')}
          ${imgCard('EV-INT-12', 'ProjectPanel (trading): Algo pricing Critical, FIX gateway Running #4147, Dropcopy No result', 'shot--med')}
        </div>
        <div>
          ${imgCard('EV-INT-14', 'StreamDetail: VaR engine regression SIT (76.00%, 7-day trend chart, 4-color Failure Triage PB/AB/SI/TI, launch ledger)', 'shot--fullpage')}
        </div>
      </div>
      `,
    ),
  );

  // PAGE 10 — StreamDetail Archetypes (Excluded, Interrupted & Running)
  slides.push(
    pageWrap(
      10,
      TOTAL,
      '09B · STREAM DETAIL ARCHETYPES (2/2)',
      'Excluded Launch Transparency, Execution Reliability Failures & Live Running Runs',
      'StreamDetail adapts cleanly across excluded adhoc runs (?excluded=1), INTERRUPTED runs, and active IN_PROGRESS launches.',
      `
      <div class="grid-3">
        ${imgCard('EV-INT-15', 'CCD regression SIT (?excluded=1): Show excluded launches ON revealing dashed adhoc points & excluded ledger rows', 'shot--full3')}
        ${imgCard('EV-INT-16', 'EOD clearing batch Pre-Prod: INTERRUPTED execution failure (8 cases ran, partial rate withheld, No trend)', 'shot--full3')}
        ${imgCard('EV-INT-17', 'FIX gateway conformance UAT: live Running #4147 progress banner alongside completed 100.00% #4146 baseline', 'shot--full3')}
      </div>
      `,
    ),
  );

  // PAGE 11 — Navigation & Interaction Patterns
  slides.push(
    pageWrap(
      11,
      TOTAL,
      '10 · NAVIGATION & INTERACTION PATTERNS',
      'Cross-Filtering (D6), Filter Popovers, Keyboard Controls, Dark Theme & RP Parity',
      'All filter, view, sort, and drawer states synchronize with URL hash parameters; verified keyboard interactions restore focus deterministically.',
      `
      <div class="grid-2">
        <div class="col-stack">
          ${imgCard('EV-INT-08', 'Cross-filter active ("Signal: Failed test cases ×"): table narrowed to 4 streams; Management Attention preserves full scope (D6)', 'shot--med')}
          ${imgCard('EV-INT-06', 'Team multi-select FilterMenu popover with scoped counts; "/" shortcut verified focusing search input', 'shot--med')}
        </div>
        <div class="col-stack">
          ${imgCard('EV-DESK-09', 'Dark theme toggle (data-theme="dark") persisted in localStorage with 60ms transition suppression', 'shot--med')}
          ${imgCard('EV-INT-18', 'Native ReportPortal drill-down target /ui/#risk/launches/all/4121 matching Portfolio figures (76.00% · 25 / 19 / 6 · PB2 AB1 SI1 TI2)', 'shot--med')}
        </div>
      </div>
      `,
    ),
  );

  // PAGE 12 — Data Visualization & Metric Semantics
  slides.push(
    pageWrap(
      12,
      TOTAL,
      '11 · DATA VISUALIZATION & METRIC SEMANTICS',
      'Deterministic Formulas, Non-Color Visual Encodings & Approved Rules (D1–D8, P1a–P7a)',
      'Every metric follows 05_DATA_CONTRACT_AND_LATEST_RULES.md; visual encodings combine shape, pattern, and text.',
      `
      <div class="grid-2">
        <div class="col-stack">
          <div class="card">
            <h3>KPI Calculation Formulas</h3>
            <table class="data-table">
              <thead><tr><th>Metric</th><th>Exact Formula</th><th>Policy Disclosure</th></tr></thead>
              <tbody>
                <tr><td><strong>Pass Rate (D8)</strong></td><td><code>passed / executions.total</code> (<code>null</code> if total=0)</td><td>Includes skipped cases; matches native RP UI</td></tr>
                <tr><td><strong>Change (pp)</strong></td><td><code>(rate_latest − rate_prev) × 100</code></td><td>Same <code>pf.scope</code>; <code>≈</code> dotted underline if <code>|Δtotal|/prev &gt; 10%</code></td></tr>
                <tr><td><strong>Aggregate Rate (D2)</strong></td><td><code>Σpassed / Σtotal</code> over counted streams only</td><td>4 gates: answering → qualified → on-time → complete</td></tr>
                <tr><td><strong>Like-for-Like (D5)</strong></td><td><code>(Σcur_p/Σcur_t − Σprev_p/Σprev_t) × 100</code></td><td>Only counted streams with normal-confidence baseline</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card">
            <h3>Chart &amp; Visual Encoding Specifications</h3>
            <ul class="bullets">
              <li><strong>StateGlyph Shapes (Non-Color):</strong>
                <span class="glyph-pill"><svg width="11" height="11" viewBox="0 0 12 12"><path d="M6 1 L11 6 L6 11 L1 6 Z" fill="#c13a1f"/></svg> Critical (diamond)</span>
                <span class="glyph-pill"><svg width="11" height="11" viewBox="0 0 12 12"><path d="M6 1 L11.5 10.5 L0.5 10.5 Z" fill="#d18a12"/></svg> Attention (triangle)</span>
                <span class="glyph-pill"><svg width="11" height="11" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.8" fill="none" stroke="#50608a" stroke-width="1.5"/><path d="M6 3.2V6L8.2 7.5" fill="none" stroke="#50608a" stroke-width="1.4"/></svg> Stale (clock)</span>
                <span class="glyph-pill"><svg width="11" height="11" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.8" fill="none" stroke="#6b6860" stroke-width="1.5"/><path d="M3 9L9 3" stroke="#6b6860" stroke-width="1.5"/></svg> Unavailable (slashed)</span>
                <span class="glyph-pill"><svg width="11" height="11" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.8" fill="none" stroke="#6b6860" stroke-width="1.5" stroke-dasharray="2.2 1.8"/></svg> No result (dashed)</span>
                <span class="glyph-pill"><svg width="11" height="11" viewBox="0 0 12 12"><circle cx="6" cy="6" r="3.4" fill="#2d7850"/></svg> Healthy (dot)</span>
              </li>
              <li><strong>Sparkline (92×26px):</strong> Up to 12 qualified runs on a shared <code>85%–100%</code> floor (<code>SPARK_FLOOR=0.85</code>) so rows remain directly comparable; dashed red threshold line; downward caret pins off-scale values below 85%.</li>
              <li><strong>Freshness Meter (92×4px):</strong> Track spans <code>2× cadence</code> with vertical ticks at <code>1× cadence</code> and <code>cadence + grace</code>; hatched track for missing/unavailable.</li>
              <li><strong>7-Day History Chart (232px tall):</strong> Dynamic rounded Y-axis ticks (≤5 gridlines), calendar X-ticks, dashed critical threshold, hollow circle for <code>INTERRUPTED</code>, dashed hollow circle for excluded runs, blue vertical marker for <code>Running</code>.</li>
              <li><strong>Failure Triage Bar (12px tall):</strong> Flex-proportional segments for <code>TI</code> (amber), <code>PB</code> (red), <code>AB</code> (slate blue), <code>SI</code> (muted ink), <code>ND</code> (light ink).</li>
            </ul>
          </div>
        </div>
        <div class="card">
          <h3>Confirmed Product Decisions Reference (D1–D8 &amp; P1a–P7a)</h3>
          <table class="data-table data-table--tight">
            <thead><tr><th>Rule</th><th>Specification</th></tr></thead>
            <tbody>
              <tr><td><code>D1</code></td><td>Domain keeps <code>Unknown</code>; UI splits into <strong>Unavailable</strong> (outage) vs <strong>No result</strong> (no qualified run).</td></tr>
              <tr><td><code>D2</code></td><td>Counted only if answering, qualified run exists, within cadence+grace, and complete (<code>total &gt; 0</code>).</td></tr>
              <tr><td><code>D3</code></td><td>Freshness <em>On time</em> indicates timely arrival only, independent of completeness.</td></tr>
              <tr><td><code>D4</code></td><td>Order: Critical &gt; Attention &gt; Stale &gt; Unavailable &gt; No result &gt; Healthy → current → more failed → larger drop → name.</td></tr>
              <tr><td><code>D5</code></td><td>Like-for-like portfolio pp change includes only counted streams with same-scope normal baselines.</td></tr>
              <tr><td><code>D6</code></td><td>Team/project/env/stream/freshness/search scope everything; state/coverage/signal/pstatus narrow table only.</td></tr>
              <tr><td><code>D7</code></td><td>Outages show <code>—</code> on overview; panel/detail show dashed historical snapshot labeled <code>Snapshot from HH:MM</code>.</td></tr>
              <tr><td><code>D8</code></td><td>Pass rate denominator includes skipped cases to match native ReportPortal launch percentages.</td></tr>
              <tr><td><code>P1a</code></td><td>Three non-merged signals per stream: Test quality, Execution reliability, Reporting confidence.</td></tr>
              <tr><td><code>P2/P3a</code></td><td>Project status: Management action (any Critical/Attention) + Reporting follow-up (gaps only) + On track = all projects.</td></tr>
              <tr><td><code>P4/P5</code></td><td>Project quality, pass rate, and pp change aggregate counted streams only and always display stream/case coverage.</td></tr>
              <tr><td><code>P6</code></td><td>Project order: status → D4 order of most urgent stream → issue count → name (no business-criticality weights).</td></tr>
              <tr><td><code>P7a</code></td><td>Recommended action is a deterministic phrase from the primary issue naming the team (advisory, not workflow).</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      `,
    ),
  );

  // PAGE 13 — Current Design System
  slides.push(
    pageWrap(
      13,
      TOTAL,
      '12 · CURRENT DESIGN SYSTEM',
      'Extracted Tokens: Color Palette, Typography, Spacing, Radii & Z-Index Stack',
      'Directly extracted from prototype/src/styles/tokens.css, base.css, overview.css, and detail.css (manifests/design_tokens.json).',
      `
      <div class="grid-3-tokens">
        <div class="card">
          <h3>Light Theme Tokens (<code>:root</code>)</h3>
          <div class="swatch-list">${swatchGrid(designTokens.colorTokens.light.surfaceAndChrome)}</div>
          <h4 class="subh">Semantic &amp; Missing Pattern</h4>
          <div class="swatch-list">${swatchGrid({
            '--critical': designTokens.colorTokens.light.semanticStatus['--critical'],
            '--attention': designTokens.colorTokens.light.semanticStatus['--attention'],
            '--attention-glyph': designTokens.colorTokens.light.semanticStatus['--attention-glyph'],
            '--stale': designTokens.colorTokens.light.semanticStatus['--stale'],
            '--running': designTokens.colorTokens.light.semanticStatus['--running'],
            '--healthy': designTokens.colorTokens.light.semanticStatus['--healthy'],
            '--hatch': designTokens.colorTokens.light.missingDataPattern['--hatch'],
          })}</div>
        </div>
        <div class="card card--dark-preview">
          <h3>Dark Theme Tokens (<code>[data-theme='dark']</code>)</h3>
          <div class="swatch-list">${swatchGrid(designTokens.colorTokens.dark.surfaceAndChrome)}</div>
          <h4 class="subh">Dark Semantic Tokens</h4>
          <div class="swatch-list">${swatchGrid({
            '--critical': designTokens.colorTokens.dark.semanticStatus['--critical'],
            '--attention': designTokens.colorTokens.dark.semanticStatus['--attention'],
            '--stale': designTokens.colorTokens.dark.semanticStatus['--stale'],
            '--running': designTokens.colorTokens.dark.semanticStatus['--running'],
            '--healthy': designTokens.colorTokens.dark.semanticStatus['--healthy'],
            '--hatch': designTokens.colorTokens.dark.missingDataPattern['--hatch'],
          })}</div>
        </div>
        <div class="col-stack">
          <div class="card">
            <h3>Typography &amp; Scale</h3>
            <ul class="bullets">
              <li><strong>Sans:</strong> <code>Geist Variable</code> (self-hosted 5.3.0) + regional CJK fallbacks (<code>PingFang SC</code> for <code>zh-CN</code>, <code>PingFang HK</code> for <code>zh-HK</code>).</li>
              <li><strong>Mono:</strong> <code>Geist Mono Variable</code> (launch IDs, env badges, <code>kbd</code>, match codes).</li>
              <li><strong>Scale:</strong> <code>34px</code> hero rate · <code>32px</code> detail H1 · <code>28px</code> exec KPI · <code>22px</code> overview H1 · <code>19px</code> panel H2 · <code>15px</code> section H2 · <code>14px</code> body · <code>13px</code> table/btn · <code>12px</code> meta · <code>10.5–11.5px</code> uppercase headers.</li>
              <li><strong>Numerals:</strong> <code>.num</code> enforces <code>tabular-nums</code> / <code>'tnum'</code>.</li>
            </ul>
          </div>
          <div class="card">
            <h3>Layout, Radii &amp; Z-Index Layers</h3>
            <ul class="bullets">
              <li><strong>Frame:</strong> <code>--topbar-h: 56px</code> · <code>--page-max: 1480px</code> · <code>--gutter: 32px</code> (<code>16px &lt;=900px</code>) · <code>--cx-w: clamp(440px, 34vw, 560px)</code>.</li>
              <li><strong>Controls &amp; Radii:</strong> Standard height <code>34px</code>; radii <code>12px</code> / <code>8px</code> / <code>5px</code> / <code>999px</code> pill.</li>
              <li><strong>Z-Index:</strong> tooltip <code>3</code> · sticky thead <code>5</code> · toolbar <code>20</code> · topbar <code>30</code> · panel <code>35</code> · filter popover <code>40</code> · toast <code>60</code> · modal backdrop/panel <code>69/70</code> · skip-link <code>100</code>.</li>
            </ul>
          </div>
        </div>
      </div>
      `,
    ),
  );

  // PAGE 14 — Responsive Behavior
  slides.push(
    pageWrap(
      14,
      TOTAL,
      '13 · RESPONSIVE BEHAVIOR',
      'Viewport Adaptation Matrix (1920×1080 → 1440×900 → 1280×800 → 1024×768)',
      'Real-browser captures across standalone and ReportPortal embedded host contexts with measured horizontal overflow.',
      `
      <div class="grid-4-shots">
        ${imgCard('EV-RESP-01', 'Standalone 1280×800: 4-col Exec Summary stays single row (overflowX=0)', 'shot--quad')}
        ${imgCard('EV-RESP-03', 'Embedded 1280×800 (1224px iframe): <=1240px triggers 2×2 Exec Summary', 'shot--quad')}
        ${imgCard('EV-RESP-04', 'Standalone 1024×768: 2×2 Exec Summary, table container fits cleanly', 'shot--quad')}
        ${imgCard('EV-RESP-06', 'Embedded 1024×768 (968px iframe): 2×2 Exec Summary + <=1000px table rules', 'shot--quad')}
      </div>
      <table class="data-table mt-8">
        <thead><tr><th>Evidence ID</th><th>Viewport</th><th>Host Context</th><th>Inner Width</th><th>Measured overflowX</th><th>Active Layout Behavior</th></tr></thead>
        <tbody>${respRows}</tbody>
      </table>
      `,
    ),
  );

  // PAGE 15 — Internationalization
  slides.push(
    pageWrap(
      15,
      TOTAL,
      '14 · INTERNATIONALIZATION (i18n)',
      'Runtime Localization: English, 简体中文 & 繁體中文 (zh-HK)',
      'Powered by react-intl (FormatJS) without page reload; <html lang> drives regional CJK glyph stacks and label geometry.',
      `
      <div class="grid-3">
        ${imgCard('EV-I18N-01', 'English (code: en, format: en-GB, <html lang="en">, overflowX=0)', 'shot--i18n')}
        ${imgCard('EV-I18N-02', '简体中文 (code: zh-CN, <html lang="zh-CN">, PingFang SC, overflowX=0)', 'shot--i18n')}
        ${imgCard('EV-I18N-03', '繁體中文 (code: zh-TW, format/lang: zh-HK, PingFang HK, overflowX=0)', 'shot--i18n')}
      </div>
      <div class="grid-3 mt-8">
        ${imgCard('EV-I18N-05', 'ProjectPanel in zh-CN (:lang(zh) adjusts run label column 184px → 120px)', 'shot--i18n-sm')}
        ${imgCard('EV-I18N-06', 'ProjectPanel in zh-HK (HK terminology: 項目組合, 測試質素, 個百分點)', 'shot--i18n-sm')}
        ${imgCard('EV-I18N-08', 'StreamDetail in zh-HK (localized chart legend, defect labels & provenance)', 'shot--i18n-sm')}
      </div>
      `,
    ),
  );

  // PAGE 16 — Loading, Empty, Error & Permission States
  slides.push(
    pageWrap(
      16,
      TOTAL,
      '15 · LOADING, EMPTY, ERROR & PERMISSION STATES',
      'Complete Edge-State Coverage: Live Reproducible vs Simulated Local BFF',
      'Each evidence tile explicitly distinguishes live ReportPortal 26.0.7 states from compiled-BFF fault-injected states.',
      `
      <div class="edge-band">
        <div class="edge-band__label"><span class="badge badge--live">live-seeded-rp2607</span> Live Reproducible States (4)</div>
        <div class="grid-4-edge">
          ${imgCard('EV-EDGE-01', 'Signed-out /portfolio/: Sign-in card (no demo fallback)', 'shot--edge')}
          ${imgCard('EV-EDGE-02', 'Empty search query: zero-match empty state', 'shot--edge')}
          ${imgCard('EV-EDGE-03', 'No qualified run (dropcopy-recon-sit): excluded run shown', 'shot--edge')}
          ${imgCard('EV-EDGE-04', 'Stale / Overdue (margin-calc-smoke-staging, >38h overdue)', 'shot--edge')}
        </div>
      </div>
      <div class="edge-band mt-8">
        <div class="edge-band__label"><span class="badge badge--sim">simulated-local-bff</span> Simulated Local BFF Fault &amp; Scope States (6)</div>
        <div class="grid-5-edge">
          ${imgCard('EV-EDGE-05', 'Loading skeleton (.skel shimmer)', 'shot--edge')}
          ${imgCard('EV-EDGE-06', 'Authorized empty viewer scope (0 projects)', 'shot--edge')}
          ${imgCard('EV-EDGE-07', 'HTTP 503 outage on risk (others healthy)', 'shot--edge')}
          ${imgCard('EV-EDGE-08', '503 ProjectPanel: dashed snapshot & Exec Unknown', 'shot--edge')}
          ${imgCard('EV-EDGE-09', 'Global HTTP 502 error banner (.banner--unavailable)', 'shot--edge')}
        </div>
      </div>
      <p class="tiny-note mt-6"><strong>Additional Verified Edge Capture (EV-EDGE-10 · simulated-local-bff):</strong> HTTP 401 session expiry on manual Refresh immediately clears previously rendered live portfolio DOM (<code>hasExec: false</code>, <code>hasAuthCard: true</code>) and transitions to the expired-session Sign-in card.</p>
      `,
    ),
  );

  // PAGE 17 — Evidence Index & Implementation Limitations
  const unimpItems = interactionInventory.unimplementedCapabilities
    .map((u) => `<li><strong>${esc(u.name)}:</strong> ${esc(u.factualReference)}</li>`)
    .join('');
  slides.push(
    pageWrap(
      17,
      TOTAL,
      '16 · EVIDENCE INDEX, ACCESSIBILITY & IMPLEMENTATION LIMITATIONS',
      'Artifact Inventory, Verified Accessibility Telemetry & Known Scope Boundaries',
      'Neutral factual summary of package coverage and current system limitations (zero design recommendations).',
      `
      <div class="grid-2">
        <div class="col-stack">
          <div class="card">
            <h3>Captured Evidence Summary (<code>manifests/evidence_manifest.json</code>)</h3>
            <table class="data-table">
              <thead><tr><th>Category</th><th>ID Range</th><th>Count</th><th>Data Scenario</th></tr></thead>
              <tbody>
                <tr><td>Desktop (RP + Standalone + Dark)</td><td><code>EV-DESK-01..09</code></td><td>${catCounts.desktop || 0}</td><td><code>live-seeded-rp2607</code></td></tr>
                <tr><td>Responsive (1280 &amp; 1024 + Desk)</td><td><code>EV-RESP-01..06</code></td><td>${catCounts.responsive || 0}</td><td><code>live-seeded-rp2607</code></td></tr>
                <tr><td>Interactions &amp; Drill-Down</td><td><code>EV-INT-01..18</code></td><td>${catCounts.interactions || 0}</td><td><code>live-seeded-rp2607</code></td></tr>
                <tr><td>Internationalization (en/zh-CN/zh-HK)</td><td><code>EV-I18N-01..08</code></td><td>${catCounts.internationalization || 0}</td><td><code>live-seeded-rp2607</code></td></tr>
                <tr><td>Edge States (Live + Simulated)</td><td><code>EV-EDGE-01..10</code></td><td>${catCounts['edge-states'] || 0}</td><td>4 live · 6 simulated-local-bff</td></tr>
                <tr><td>Walkthrough Video &amp; Keyframes</td><td><code>PORTFOLIO_WALKTHROUGH.mp4</code></td><td>${timelineMeta ? timelineMeta.keyframes.length : '12'} KFs</td><td>Live + Sim 503 (${esc(videoDuration)})</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card">
            <h3>Measured Accessibility &amp; Keyboard Checks (Live Chrome CDP)</h3>
            <ul class="bullets">
              <li><strong>Skip Link &amp; Landmarks:</strong> <code>.skip-link</code> → <code>&lt;main id="main"&gt;</code>, single <code>&lt;header&gt;</code>, <code>&lt;nav&gt;</code>, <code>&lt;aside role="dialog"&gt;</code>, <code>&lt;footer&gt;</code>.</li>
              <li><strong>Keyboard Verified:</strong> <code>/</code> focuses search (<code>${checks.slashSearchShortcut}</code>); <code>Tab</code> activates <code>:focus-visible</code> on <code>#mrow-risk</code> (<code>${checks.mgmtFocusVisible?.matchesFocusVisible}</code>); <code>ProjectPanel</code> focuses <code>#cx-title</code> on open and <code>Esc</code> restores focus to <code>#${esc(checks.projectPanelKeyboard?.focusRestoredToId)}</code>.</li>
              <li><strong>Motion &amp; Overflow:</strong> <code>prefers-reduced-motion: reduce</code> supported; <code>overflowX = 0</code> across all <code>${evidenceManifest.totalScreenshots}</code> captures.</li>
            </ul>
          </div>
          <div class="card">
            <h3>Companion Handoff Files</h3>
            <ul class="bullets">
              <li><code>README.md</code> &amp; <code>DESIGN_CONTEXT.md</code> — package guide &amp; domain/system specification.</li>
              <li><code>VIDEO_TIMELINE.md</code> &amp; <code>PORTFOLIO_WALKTHROUGH.mp4</code> — timestamped 1080p browser recording + keyframes.</li>
              <li><code>manifests/</code> &amp; <code>VERIFICATION_REPORT.md</code> — structured manifests &amp; full quality-gate audit.</li>
            </ul>
          </div>
        </div>
        <div class="col-stack">
          <div class="card">
            <h3>Known Implementation Limitations &amp; Unimplemented Scope</h3>
            <ul class="bullets">
              ${unimpItems}
              <li><strong>Multi-launch <code>logical_key</code> in BFF:</strong> Specified in <code>05_DATA_CONTRACT_AND_LATEST_RULES.md</code>, not parsed by <code>bff/src/config.ts</code> (pilot uses single launches / <code>RP_CLIENT_JOIN</code>).</li>
              <li><strong>ReportPortal 6.x (26.1+) Org Links:</strong> <code>rpLinks.ts</code> holds a placeholder branch; <code>org</code> parameter is not fetched/passed in v0.2.0.</li>
              <li><strong>Iframe Top-Frame Navigation:</strong> ReportPortal 5.15.6 REMOTE iframe omits <code>allow-top-navigation</code>; full view and launch drill-downs open in new tabs via <code>allow-popups</code>.</li>
            </ul>
          </div>
        </div>
      </div>
      `,
    ),
  );

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Portfolio Overview — UX Design Review Handoff</title>
<style>
  @page { size: 297mm 210mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #f5f4f0; color: #1b1a17; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', 'PingFang SC', 'PingFang HK', sans-serif; font-size: 9.2pt; line-height: 1.38; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  code, pre { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 7.8pt; }
  code { background: #efeee9; border: 1px solid #e6e4dd; border-radius: 3px; padding: 0.5px 3.5px; }
  h1, h2, h3, h4, p, ul, figure { margin: 0; }
  .slide {
    width: 297mm;
    height: 210mm;
    padding: 10mm 12mm 8mm;
    background: #f5f4f0;
    display: flex;
    flex-direction: column;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
    position: relative;
  }
  .slide:last-child { page-break-after: auto; break-after: auto; }
  .slide__head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding-bottom: 6px;
    margin-bottom: 8px;
    border-bottom: 1px solid #d8d5cc;
    flex: none;
  }
  .slide__kicker { font-size: 7.5pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #6b6860; }
  .slide__title { font-size: 15.5pt; font-weight: 700; letter-spacing: -0.02em; margin-top: 1px; color: #1b1a17; }
  .slide__sub { font-size: 8.6pt; color: #47453f; margin-top: 2px; }
  .slide__num { text-align: right; flex: none; font-size: 7.8pt; color: #6b6860; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
  .slide__num strong { font-size: 11pt; color: #1b1a17; font-variant-numeric: tabular-nums; }
  .slide__body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
  .slide__foot {
    flex: none;
    display: flex;
    justify-content: space-between;
    font-size: 7.2pt;
    color: #6b6860;
    padding-top: 5px;
    margin-top: 6px;
    border-top: 1px solid #e6e4dd;
  }

  /* Cover */
  .slide--cover { background: linear-gradient(135deg, #f5f4f0 0%, #efeee9 100%); padding: 13mm 14mm; }
  .cover__grid { display: grid; grid-template-columns: 1.02fr 1.15fr; gap: 18px; height: 100%; align-items: center; }
  .cover__eyebrow { font-size: 7.8pt; font-weight: 700; letter-spacing: 0.09em; color: #c13a1f; margin-bottom: 8px; }
  .cover__h1 { font-size: 28pt; font-weight: 750; line-height: 1.06; letter-spacing: -0.03em; color: #1b1a17; margin-bottom: 10px; }
  .cover__lead { font-size: 10pt; color: #47453f; margin-bottom: 14px; line-height: 1.45; }
  .meta-table { width: 100%; border-collapse: collapse; background: #ffffff; border: 1px solid #d8d5cc; border-radius: 8px; overflow: hidden; font-size: 8.3pt; }
  .meta-table th, .meta-table td { padding: 5.5px 8px; border-bottom: 1px solid #e6e4dd; text-align: left; vertical-align: top; }
  .meta-table tr:last-child th, .meta-table tr:last-child td { border-bottom: 0; }
  .meta-table th { width: 32%; color: #6b6860; font-weight: 600; background: #fbfaf7; }
  .cover__right { display: flex; flex-direction: column; gap: 10px; }
  .cover__pills { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .cover__pills > div { background: #ffffff; border: 1px solid #d8d5cc; border-radius: 8px; padding: 7px 9px; text-align: center; }
  .cover__pills strong { display: block; font-size: 14pt; font-weight: 700; color: #1b1a17; }
  .cover__pills span { font-size: 7.4pt; color: #6b6860; }

  /* Layouts */
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; flex: 1; min-height: 0; }
  .grid-2-uneven { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 10px; flex: 1; min-height: 0; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
  .grid-3-panel { display: grid; grid-template-columns: 1fr 0.92fr 0.92fr; gap: 9px; flex: 1; min-height: 0; }
  .grid-3-tokens { display: grid; grid-template-columns: 1fr 1fr 1.05fr; gap: 10px; flex: 1; min-height: 0; }
  .grid-4-shots { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .grid-4-edge { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; }
  .grid-5-edge { display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px; }
  .col-stack { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .mt-6 { margin-top: 5px; }
  .mt-8 { margin-top: 7px; }
  .mt-10 { margin-top: 9px; }

  /* Cards & Tables */
  .card { background: #ffffff; border: 1px solid #d8d5cc; border-radius: 8px; padding: 8px 10px; }
  .card h3 { font-size: 9.2pt; font-weight: 700; color: #1b1a17; margin-bottom: 5px; }
  .subh { font-size: 7.8pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #6b6860; margin: 7px 0 4px; }
  .card--dark-preview { background: #17181a; border-color: #34363b; color: #edece7; }
  .card--dark-preview h3 { color: #edece7; }
  .card--dark-preview code { background: #26272b; border-color: #34363b; color: #edece7; }
  .card--dark-preview .subh { color: #94928a; }
  .card--dark-preview .swatch__name { color: #edece7; }
  .card--dark-preview .swatch__val { color: #94928a; }
  .card--dark-preview .swatch { border-color: #26272b; }

  .bullets { padding-left: 14px; display: grid; gap: 3.5px; font-size: 8.3pt; color: #2b2924; }
  .bullets li { list-style: disc; }
  .data-table { width: 100%; border-collapse: collapse; background: #ffffff; border: 1px solid #d8d5cc; border-radius: 6px; overflow: hidden; font-size: 7.8pt; }
  .data-table th, .data-table td { padding: 4px 6.5px; border-bottom: 1px solid #e6e4dd; text-align: left; vertical-align: top; }
  .data-table th { background: #fbfaf7; color: #47453f; font-weight: 700; font-size: 7.2pt; text-transform: uppercase; letter-spacing: 0.04em; }
  .data-table tr:last-child td { border-bottom: 0; }
  .data-table--tight th, .data-table--tight td { padding: 3px 5.5px; font-size: 7.5pt; }

  .codeblock { background: #fbfaf7; border: 1px solid #e6e4dd; border-radius: 6px; padding: 6px 8px; font-size: 7.3pt; line-height: 1.38; color: #1b1a17; white-space: pre; overflow: hidden; }

  /* Journeys */
  .journey-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .jcard { background: #ffffff; border: 1px solid #d8d5cc; border-top: 3px solid #1b1a17; border-radius: 8px; padding: 8px 9px; }
  .jcard__n { font-size: 7.2pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #c13a1f; }
  .jcard h4 { font-size: 9.2pt; font-weight: 700; margin: 2px 0 4px; }
  .jcard p { font-size: 7.8pt; color: #47453f; line-height: 1.38; }

  /* Screenshots */
  .shot { background: #ffffff; border: 1px solid #d8d5cc; border-radius: 7px; padding: 4px; display: flex; flex-direction: column; min-height: 0; }
  .shot__frame { background: #fbfaf7; border: 1px solid #e6e4dd; border-radius: 4px; overflow: hidden; display: flex; align-items: flex-start; justify-content: center; flex: 0 0 auto; min-height: 0; }
  .shot__frame img { max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; display: block; }
  .shot__cap { padding: 4px 3px 1px; font-size: 7.1pt; color: #47453f; display: flex; flex-wrap: wrap; align-items: center; gap: 3px 5px; line-height: 1.25; flex: none; }
  .ev-id { font-family: ui-monospace, monospace; font-weight: 700; font-size: 7pt; background: #1b1a17; color: #ffffff; padding: 0.5px 4px; border-radius: 3px; }
  .shot__meta { color: #6b6860; font-size: 6.8pt; }
  .shot__text { color: #1b1a17; flex-basis: 100%; font-size: 7.1pt; }
  .shot--cover .shot__frame { height: 118mm; }
  .shot--wide .shot__frame { height: 94mm; }
  .shot--tall-left .shot__frame { height: 96mm; }
  .shot--fullpage { height: auto; }
  .shot--fullpage .shot__frame { height: 136mm; }
  .shot--full3 .shot__frame { height: 138mm; }
  .shot--med .shot__frame { height: 55mm; }
  .shot--med-tall .shot__frame { height: 74mm; }
  .shot--compact .shot__frame { height: 58mm; }
  .shot--tri .shot__frame { height: 38mm; }
  .shot--quad .shot__frame { height: 64mm; }
  .shot--i18n .shot__frame { height: 57mm; }
  .shot--i18n-sm .shot__frame { height: 42mm; }
  .shot--edge .shot__frame { height: 37mm; }

  /* Badges */
  .badge { display: inline-block; font-size: 6.5pt; font-weight: 700; padding: 0.5px 4.5px; border-radius: 999px; letter-spacing: 0.02em; }
  .badge--live { background: #e7f2eb; color: #2d7850; border: 1px solid #2d7850; }
  .badge--sim { background: #fbf2e1; color: #9e5c00; border: 1px solid #d18a12; }

  /* Swatches */
  .swatch-list { display: grid; grid-template-columns: 1fr; gap: 2.5px; }
  .swatch { display: grid; grid-template-columns: 18px 92px 1fr; align-items: center; gap: 6px; font-size: 7.1pt; padding: 1.5px 0; border-bottom: 1px solid #efeee9; }
  .swatch:last-child { border-bottom: 0; }
  .swatch__chip { width: 16px; height: 12px; border-radius: 3px; border: 1px solid rgb(120 120 120 / 0.35); display: inline-block; }
  .swatch__name { font-family: ui-monospace, monospace; font-weight: 600; color: #1b1a17; }
  .swatch__val { font-family: ui-monospace, monospace; color: #6b6860; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .glyph-pill { display: inline-flex; align-items: center; gap: 3px; margin-right: 7px; font-size: 7.6pt; }
  .edge-band { display: flex; flex-direction: column; gap: 4px; }
  .edge-band__label { font-size: 8pt; font-weight: 700; color: #1b1a17; display: flex; align-items: center; gap: 6px; }
  .tiny-note { font-size: 7.4pt; color: #47453f; background: #ffffff; border: 1px solid #d8d5cc; border-radius: 5px; padding: 4px 7px; }
</style>
</head>
<body>
${slides.join('\n')}
</body>
</html>`;
}

async function main() {
  const html = buildHtml();
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname === '/' || url.pathname === '/review.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    const rel = url.pathname.replace(/^\/+/, '');
    const filePath = resolve(HANDOFF_DIR, normalize(rel));
    if (!filePath.startsWith(`${HANDOFF_DIR}/`) || !existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    const mime = extname(filePath) === '.png' ? 'image/png' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(readFileSync(filePath));
  });

  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const port = server.address().port;

  const userDataDir = mkdtempSync(join(tmpdir(), 'rp-ux-pdf-'));
  const chrome = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  try {
    const wsUrl = await new Promise((resolveUrl, rejectUrl) => {
      let buf = '';
      const timer = setTimeout(() => rejectUrl(new Error('Chrome PDF timeout')), 15000);
      chrome.stderr.on('data', (c) => {
        buf += c.toString();
        const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          clearTimeout(timer);
          resolveUrl(m[1]);
        }
      });
    });

    const cdpPort = new URL(wsUrl).port;
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res) => ws.addEventListener('open', res, { once: true }));

    let id = 0;
    const send = (method, params = {}) =>
      new Promise((resolveMsg, rejectMsg) => {
        const mid = ++id;
        const h = (ev) => {
          const m = JSON.parse(ev.data);
          if (m.id === mid) {
            ws.removeEventListener('message', h);
            if (m.error) rejectMsg(new Error(JSON.stringify(m.error)));
            else resolveMsg(m.result);
          }
        };
        ws.addEventListener('message', h);
        ws.send(JSON.stringify({ id: mid, method, params }));
      });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/review.html` });
    await wait(1200);

    // Ensure every single <img> decoded cleanly
    const imgStatus = await send('Runtime.evaluate', {
      returnByValue: true,
      awaitPromise: true,
      expression: `(async () => {
        const imgs = [...document.images];
        await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })));
        const broken = imgs.filter(img => img.naturalWidth === 0).map(img => img.src);
        return { total: imgs.length, broken };
      })()`,
    });
    const st = imgStatus.result.value;
    if (st.broken.length > 0) {
      throw new Error(`Broken images in PDF HTML: ${st.broken.join(', ')}`);
    }

    const pdfRes = await send('Page.printToPDF', {
      landscape: true,
      printBackground: true,
      preferCSSPageSize: true,
      marginTop: 0,
      marginBottom: 0,
      marginLeft: 0,
      marginRight: 0,
      scale: 1,
    });
    const pdfBuf = Buffer.from(pdfRes.data, 'base64');
    const outPath = join(HANDOFF_DIR, 'PORTFOLIO_UX_REVIEW.pdf');
    writeFileSync(outPath, pdfBuf);

    // Count pages from PDF structure (/Type /Page entries excluding /Pages)
    const pdfText = pdfBuf.toString('latin1');
    const pageMatches = pdfText.match(/\/Type\s*\/Page\b(?!s)/g) || [];
    process.stdout.write(`Built ${outPath}: ${pageMatches.length} landscape pages, ${pdfBuf.length} bytes, ${st.total} embedded images (0 broken)\n`);
    ws.close();
  } finally {
    const ex = new Promise((res) => chrome.once('exit', res));
    chrome.kill('SIGTERM');
    await Promise.race([ex, wait(3000)]);
    server.closeAllConnections?.();
    await Promise.race([new Promise((res) => server.close(res)), wait(1500)]);
    if (existsSync(userDataDir)) rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  process.stderr.write(`FATAL: ${err?.stack || err}\n`);
  process.exit(1);
});
