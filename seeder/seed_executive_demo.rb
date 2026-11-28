#!/usr/bin/env ruby
# frozen_string_literal: true

# Executive multi-project QA dataset seeder for ReportPortal Portfolio Overview
# using sibling Ruby SDK 2.0.2 (synchronous REST ingestion, zero debug curl output).
#
# Safety invariants:
# - Dry run by default (prints plan with redacted credentials; performs zero writes).
# - Live writes require BOTH `--execute` AND `--allow-projects=<csv>` covering every target project.
# - Supports `--projects=<csv>` and `--streams=<csv>` subset filters for incremental execution.
# - Attaches `pf.seed_run:<marker>`, `pf.business_date`, `pf.cycle`, `pf.stream`, `pf.env`,
#   `pf.run_type`, and `pf.scope` attributes, plus ReportPortal defect classifications
#   (`pb001`, `ab001`, `si001`, `ti001`) on failed items.
# - Verifies every created Launch via GET `/api/v1/{project}/launch/uuid/{uuid}` for numeric ID,
#   status, execution totals, and defect counts.
# - Never prints, echoes, logs, or writes `RP_API_KEY` or any Bearer token.

require "json"
require "optparse"
require "securerandom"
require "time"
require "uri"

SDK_LIB = ENV.fetch("RP_SDK_LIB", "/Users/nick/Documents/crr-2.0.2/lib")
$LOAD_PATH.unshift(SDK_LIB) if File.directory?(SDK_LIB) && !$LOAD_PATH.include?(SDK_LIB)
require "reportportal_cucumber"

module ExecutiveSeeder
  ALL_PROJECTS = %w[clearing risk trading].freeze

  DEFECT_GROUP_FOR_CODE = {
    "pb001" => "product_bug",
    "ab001" => "automation_bug",
    "si001" => "system_issue",
    "ti001" => "to_investigate"
  }.freeze

  DEFECT_COMMENT_FOR_CODE = {
    "pb001" => "[PB] Confirmed product regression under active engineering fix",
    "ab001" => "[AB] Test automation selector/timing assertion drift under maintenance",
    "si001" => "[SI] Upstream test environment dependency timeout during execution",
    "ti001" => "Pending QA triage — failure reproduced on latest build"
  }.freeze

  STREAM_COMPONENTS = {
    "ccd-regression" => %w[netting-engine margin-call swift-settlement collateral-pool].freeze,
    "clearing-eod-batch" => %w[eod-cutoff rtgs-batch gl-posting regulatory-archive].freeze,
    "var-engine" => %w[historical-var monte-carlo curve-bootstrap risk-limits].freeze,
    "frtb-stress" => %w[capital-sba ima-es stress-replay regulatory-pack].freeze,
    "oms-core" => %w[order-router exec-venue allocation-engine dropcopy-sync].freeze,
    "fix-gateway" => %w[fix-session dropcopy-feed throttle-guard conformance].freeze,
    "algo-pricing" => %w[vwap-algo twap-algo smart-router quote-feed].freeze
  }.freeze

  ITEM_LAYERS = %w[api contract batch ui].freeze
  ITEM_PRIORITIES = %w[p0 p1 p2].freeze

  SCENARIO_LIBRARY = {
    "ccd-regression" => [
      "Validate T+0 continuous net settlement obligation netting across equity books",
      "Verify CCP novation confirmation emission for matched exchange trades",
      "Reconcile intraday variation margin call against member collateral pool",
      "Enforce bilateral trade compression threshold on multi-leg allocations",
      "Validate SWIFT MT548 settlement status ingestion and idempotent replay",
      "Verify clearing member default fund waterfall exposure recalculation",
      "Validate corporate action dividend entitlement adjustment on open positions",
      "Enforce ISO 20022 sese.023 settlement instruction schema constraints",
      "Verify buy-in notice generation after T+2 settlement fail grace expiry",
      "Reconcile cash sweep instruction totals with central bank RTGS ledger",
      "Validate split-settlement partial delivery allocation priority order",
      "Verify cross-currency FX haircut recalculation on collateral pledge",
      "Validate real-time clearing limit breach alert routing to risk operations",
      "Verify member sub-account omnibus vs segregated position isolation",
      "Validate late trade amendment cut-off rejection after clearing window close",
      "Verify clearing fee tier schedule billing accrual by venue segment",
      "Reconcile pending net settlement obligations against CSD snapshot feed",
      "Validate duplicate trade capture rejection via trade match reference ID",
      "Verify intraday liquidity buffer stress projection under member shortfall",
      "Validate regulatory EMIR clearing obligation trade repository export"
    ],
    "ncd-settlement" => [
      "Verify DvP Model 1 gross securities delivery against central bank cash finality",
      "Validate CSD settlement instruction matching tolerance within 25 USD band",
      "Verify failed settlement recycling into next business day settlement batch",
      "Reconcile bilateral custodian confirmation MT545 against internal ledger",
      "Validate partial settlement opt-out enforcement for restricted institutional funds",
      "Verify securities lending recall prioritization ahead of DvP cut-off",
      "Validate multi-currency cash account auto-funding sweep before batch window",
      "Verify cross-border Euroclear/Clearstream bridge settlement link handoff",
      "Reconcile unsettled trade aging bucket classification for CSDR penalties",
      "Validate T+1 accelerated settlement cycle cut-off clock enforcement",
      "Verify omnibus depot position balance roll-forward after night batch",
      "Validate cash penalty calculation accuracy under CSDR late-match rules",
      "Verify SSI standing settlement instruction version effective-date resolution",
      "Validate hold-and-release flag workflow for pre-funded treasury deliveries",
      "Verify repo opening and closing leg linked settlement pairing integrity",
      "Reconcile intraday nostro cash projection against settlement bank MT942",
      "Validate tax reclaim withholding rate lookup by beneficial owner treaty",
      "Verify corporate action mandatory split position transformation pre-settlement",
      "Validate settlement queue throttling during high-volume index rebalance",
      "Verify cancellation and replacement (cxl/rpl) instruction sequencing",
      "Reconcile end-of-day depository statement MT535 against golden position store",
      "Validate auto-collateralization pledge release upon cash receipt confirmation",
      "Verify audit trail immutability for manual settlement override approvals",
      "Validate zero-balance check on suspense clearing accounts post-finality",
      "Verify regulator daily settlement efficiency KPI extract generation"
    ],
    "clearing-eod-batch" => [
      "Execute EOD clearing cycle cut-off ledger freeze and sequence lock",
      "Aggregate clearing member net debit/credit payment obligations",
      "Generate RTGS central bank liquidity settlement batch files",
      "Reconcile clearinghouse settlement bank SWIFT MT548 confirmations",
      "Compute end-of-day variation margin settlement cash transfers",
      "Run collateral valuation mark-to-market using closing auction prices",
      "Reconcile general ledger sub-ledger postings across clearing accounts",
      "Publish clearing member EOD position and margin statements",
      "Archive immutable EOD regulatory snapshot to compliance storage",
      "Verify EOD position roll-forward into next trading business date",
      "Validate clearing fee and rebate daily accrual ledger entries",
      "Reconcile failed trade carry-forward register with operations queue",
      "Validate cross-margin offset eligibility across listed derivatives",
      "Generate default fund daily adequacy utilization summary",
      "Verify batch checkpoint restart idempotency after controlled pause",
      "Validate downstream risk warehouse position feed delivery receipt",
      "Reconcile cash clearing account balances against treasury ledger",
      "Verify exception report generation for unmatched exchange breaks",
      "Validate archival checksum integrity for EOD clearing audit bundle",
      "Verify EOD batch completion SLA notification to operations bus"
    ],
    "var-engine" => [
      "Compute 1-day 99% Historical Simulation VaR across cash equity books",
      "Validate 10-day Stressed VaR window calibration across rates portfolios",
      "Verify Monte Carlo Cholesky correlation matrix positive-definite check",
      "Validate FX spot and forward sensitivity ladder aggregation by currency",
      "Verify sovereign credit spread curve bootstrapping and interpolation",
      "Validate equity volatility surface smile interpolation across tenors",
      "Verify incremental VaR attribution across desk sub-books sums to total",
      "Validate component VaR Euler allocation identity within 1e-6 tolerance",
      "Verify missing market-data proxy fallback and staleness flagging",
      "Validate interest rate swap DV01 and convexity Taylor approximation",
      "Verify corporate bond idiosyncratic jump-to-default add-on calculation",
      "Validate options gamma-vega full revaluation vs grid pricing parity",
      "Verify multi-currency P&L vector translation to base reporting USD",
      "Validate backtesting clean vs hypothetical P&L exception counter",
      "Verify Basel traffic-light zone classification over trailing 250 days",
      "Validate tail Expected Shortfall 97.5% quantile monotonicity property",
      "Verify intraday flash VaR delta-update latency within 90s SLA",
      "Validate desk limit utilization warning and breach alert thresholds",
      "Verify historical time-series corporate action split adjustment hygiene",
      "Validate sovereign inflation-linked bond breakeven curve mapping",
      "Verify commodity futures roll-yield factor mapping for energy desk",
      "Validate structured note Monte Carlo path seed determinism",
      "Verify cross-book netting exclusion for ring-fenced legal entities",
      "Validate market risk regulatory sign-off pack CSV/Parquet export",
      "Verify risk engine restart recovery from distributed grid checkpoint"
    ],
    "frtb-stress" => [
      "Compute FRTB Standardized Approach (SBA) delta capital charge by bucket",
      "Validate FRTB SBA vega and curvature risk weight aggregation",
      "Verify FRTB Internal Models Approach Expected Shortfall liquidity horizons",
      "Validate Non-Modellable Risk Factor (NMRF) stress scenario capital add-on",
      "Verify Risk Factor Eligibility Test (RFET) real price observation counts",
      "Validate P&L Attribution Test (PLAT) Spearman correlation metric",
      "Verify PLAT Kolmogorov-Smirnov test statistic desk zone assignment",
      "Validate Default Risk Charge (DRC) jump-to-default net exposure ladder",
      "Verify Residual Risk Add-On (RRAO) exotic payoff notional classification",
      "Validate severe historical 2008 Lehman stress replay across credit desks",
      "Verify parallel +200bp rates shock and steepener curve stress pack",
      "Validate -30% equity index crash with volatility spike correlation break",
      "Verify sovereign spread widening contagion stress across EU peripherals",
      "Validate emerging market FX devaluation +40% liquidity squeeze scenario",
      "Verify commodity supply shock oil +60% basis spread stress replay",
      "Validate cross-asset correlation breakdown matrix floor enforcement",
      "Verify desk-level capital aggregation diversification benefit cap",
      "Validate banking vs trading book boundary internal risk transfer rules",
      "Verify FRTB SBA low/medium/high correlation scenario worst-case selection",
      "Validate stale price observation quarantine prior to ES computation",
      "Verify intraday stress rerun sensitivity diff against prior close",
      "Validate legal entity consolidated capital ratio impact summary",
      "Verify stress scenario parameter override audit log completeness",
      "Validate BCBS 457 regulatory reporting template XML schema compliance",
      "Verify distributed stress grid worker shard reconciliation"
    ],
    "margin-calc" => [
      "Calculate ISDA SIMM initial margin sensitivity bucket aggregation",
      "Validate intraday variation margin call threshold and MTA rounding",
      "Verify CCP SPAN margin scan risk array interpolation across strikes",
      "Validate eligible collateral haircut schedule by rating and maturity",
      "Verify wrong-way risk concentration add-on on single-name pledges",
      "Validate bilateral CSA dispute tolerance band comparison workflow",
      "Verify initial margin segregation custodian movement instruction",
      "Validate FX conversion of multi-currency collateral into agreement base",
      "Verify margin call notice generation before counterparty cut-off",
      "Validate portfolio margining cross-product offset cap enforcement",
      "Verify cleared vs uncleared trade population partitioning accuracy",
      "Validate collateral substitution eligibility and value neutrality check",
      "Verify accrued interest inclusion on sovereign bond collateral valuations",
      "Validate intraday margin spike alert for >15% exposure jump",
      "Verify counterparty credit rating downgrade CSA threshold step-down",
      "Validate zero-threshold VM call generation for regulatory UMR entities",
      "Verify SIMM product class cross-bucket correlation parameter table",
      "Validate margin statement reconciliation against clearing broker feed",
      "Verify back-dated trade amendment retroactive margin delta calculation",
      "Validate margin calculator staging health check and reference sync"
    ],
    "oms-core" => [
      "Route limit parent order through smart order router venue priority table",
      "Validate pre-trade fat-finger notional and ADV percentage risk checks",
      "Verify slice child order creation and parent cumQty aggregation",
      "Validate order cancel/replace (35=G) price-quantity amendment state machine",
      "Verify dark pool midpoint peg routing with minimum execution quantity",
      "Validate short-sell locate inventory reservation and decrement on fill",
      "Verify market-on-close auction imbalance cut-off order locking",
      "Validate restricted stock compliance list hard-block enforcement",
      "Verify cross-account block allocation average price rounding fairness",
      "Validate kill-switch mass cancel broadcast across active venues",
      "Verify unsolicited venue bust/correct handling on parent fill ledger",
      "Validate client order ID uniqueness enforcement across session failover",
      "Verify tick-size regime compliance for sub-dollar and EU MiFID tables",
      "Validate staged order care-desk accept, claim, and release workflow",
      "Verify iceberg reserve replenishment hidden quantity visibility rules",
      "Validate basket wave order throttling and cash-neutral balance guard",
      "Verify venue circuit-breaker LULD halt queueing and resume behavior",
      "Validate prime broker give-up clearing tag propagation on fills",
      "Verify multi-currency order notional conversion for credit check",
      "Validate intraday desk gross/net exposure real-time counter accuracy",
      "Verify FIX client acknowledgment latency SLA under burst order load",
      "Validate MiFID II RTS 25 microsecond timestamping on order lifecycle",
      "Verify end-of-day GTC order carry-forward and DAY order expiry sweep",
      "Validate regulatory OATS/CAT order event audit trail completeness",
      "Verify active-standby OMS engine state replication recovery"
    ],
    "fix-gateway" => [
      "Verify FIX 4.4 Logon (35=A) sequence reset and heartbeat negotiation",
      "Validate ResendRequest (35=2) gap-fill recovery with PossDupFlag=Y",
      "Verify ExecutionReport (35=8) partial fill cumQty and avgPx integrity",
      "Validate NewOrderSingle (35=D) mandatory tag and enum conformance",
      "Verify OrderCancelReject (35=9) mapping for unknown OrigClOrdID",
      "Validate TestRequest (35=1) timely Heartbeat (35=0) response check",
      "Verify FIX 5.0 SP2 ApplVerID=9 session framing and custom tag pass-through",
      "Validate Reject (35=3) session-level error code on malformed checksum",
      "Verify Logout (35=5) graceful sequence teardown and reconnect persistence",
      "Validate SequenceReset-GapFill (35=4) skipping administrative messages",
      "Verify multi-leg NewOrderMultileg (35=AB) leg ratio propagation",
      "Validate FIX dropcopy session fan-out isolation from trading session",
      "Verify TLS mutual certificate authentication on client FIX acceptor",
      "Validate inbound message rate-limiter throttling without session drop",
      "Verify SendingTime (tag 52) UTC clock skew tolerance rejection",
      "Validate ExecType=H trade bust cancellation relay to client session",
      "Verify MassQuote (35=i) and QuoteCancel (35=Z) venue conformance",
      "Validate repeating group NoPartyIDs ordering preservation on egress",
      "Verify session sequence number rollover cleanly at start-of-day",
      "Validate FIX gateway failover hot-standby sequence synchronization"
    ],
    "algo-pricing" => [
      "Validate VWAP schedule historical volume curve participation cap",
      "Verify TWAP slice randomization stays within arrival price collar",
      "Validate Implementation Shortfall urgency curve under volatility spike",
      "Verify Percentage-of-Volume (POV) real-time tape tracking accuracy",
      "Validate smart order router anti-gaming dark liquidity sweep logic",
      "Verify passive-to-aggressive crossing trigger on spread compression",
      "Validate market impact slippage model calibration against tick replay",
      "Verify auction participation allocation for opening and closing crosses",
      "Validate dynamic limit price guard preventing through-market fills",
      "Verify pairs trading spread ratio leg-imbalance auto-hedge reaction",
      "Validate order-book imbalance alpha signal skew bounds enforcement",
      "Verify liquidity-seeking peg re-pricing latency under quote flicker",
      "Validate algo pause/resume state preservation during LULD halt",
      "Verify residual odd-lot cleanup sweep before schedule end time",
      "Validate minimum fill size enforcement on mid-point dark venues",
      "Verify real-time TCA benchmark arrival price capture accuracy",
      "Validate venue toxicity score dynamic routing weight decay",
      "Verify multi-venue simultaneous IOC spray overfill protection",
      "Validate kill-switch child order cancellation within 50ms budget",
      "Verify pre-prod deterministic replay parity against production tick log"
    ],
    "dropcopy-recon" => [
      "Reconcile exchange dropcopy fills against OMS execution blotter",
      "Detect duplicate ExecID replay during FIX failover switchover",
      "Validate missing fill break escalation within 30s reconciliation SLA",
      "Verify price and quantity tolerance break flagging on partial fills",
      "Reconcile venue trade bust/amend notifications against trade store",
      "Validate clearing broker dropcopy allocation matching by account",
      "Verify multi-venue aggregate fill volume parity against market tape",
      "Validate late dropcopy arrival auto-resolution of transient breaks",
      "Verify end-of-day zero-unmatched-fill sign-off report generation",
      "Validate dropcopy parser resilience on optional custom exchange tags"
    ]
  }.freeze

  def self.error_message_for(stream_key:, scenario_title:, defect_code:, run_label:)
    case defect_code
    when "pb001"
      "AssertionError [#{run_label}] (#{stream_key}): #{scenario_title} — expected delta <= 0.0001, observed 0.0142 (product defect under investigation)"
    when "ab001"
      "AutomationError [#{run_label}] (#{stream_key}): #{scenario_title} — asynchronous response matcher timed out waiting for fixture state transition"
    when "si001"
      "EnvironmentError [#{run_label}] (#{stream_key}): #{scenario_title} — upstream SIT/Pre-Prod service returned HTTP 503 during step verification"
    else
      "TestFailure [#{run_label}] (#{stream_key}): #{scenario_title} — unexpected reconciliation mismatch pending QA triage"
    end
  end

  def self.build_catalog(now:)
    day = 86_400
    min = 60
    hr  = 3_600

    [
      # =========================================================================
      # Project: clearing (Team: Clearing) — 3 streams
      # =========================================================================
      {
        project: "clearing",
        stream_id: "ccd-regression-sit",
        stream_attr: "ccd-regression",
        env_attr: "sit",
        scope: "full",
        runs: [
          # Day -5..-2 historical multi-day runs, then 42m ago (strictly newer than existing pilot #4092)
          # as 90% (18/20) baseline, then 25m ago as 80% (16/20, -10.0 pp, Critical) + DEBUG + adhoc.
          { label: "d5", end_at: now - (5 * day) + (1 * hr), total: 20, passed: 19, defects: { "ab001" => 1 }, cycle: "CCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (1 * hr), total: 20, passed: 19, defects: { "si001" => 1 }, cycle: "CCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d3", end_at: now - (3 * day) + (1 * hr), total: 20, passed: 18, defects: { "pb001" => 1, "ab001" => 1 }, cycle: "CCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d2", end_at: now - (2 * day) + (1 * hr), total: 20, passed: 19, defects: { "pb001" => 1 }, cycle: "CCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "prev", end_at: now - (42 * min), total: 20, passed: 18, defects: { "pb001" => 1, "ab001" => 1 }, cycle: "CCD-AM", run_type: "regression", mode: "DEFAULT" },
          { label: "latest", end_at: now - (25 * min), total: 20, passed: 16, defects: { "pb001" => 2, "ti001" => 2 }, cycle: "CCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "debug", end_at: now - (15 * min), total: 20, passed: 20, defects: {}, cycle: "CCD-DEBUG", run_type: "debug", mode: "DEBUG" },
          { label: "adhoc", end_at: now - (8 * min), total: 20, passed: 20, defects: {}, cycle: "CCD-ADHOC", run_type: "adhoc", mode: "DEFAULT" }
        ]
      },
      {
        project: "clearing",
        stream_id: "ncd-settlement-uat",
        stream_attr: "ncd-settlement",
        env_attr: "uat",
        scope: "full",
        runs: [
          { label: "d6", end_at: now - (6 * day) + (2 * hr), total: 25, passed: 22, defects: { "pb001" => 2, "si001" => 1 }, cycle: "NCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d5", end_at: now - (5 * day) + (2 * hr), total: 25, passed: 23, defects: { "pb001" => 1, "ab001" => 1 }, cycle: "NCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (2 * hr), total: 25, passed: 24, defects: { "ab001" => 1 }, cycle: "NCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d3", end_at: now - (3 * day) + (2 * hr), total: 25, passed: 24, defects: { "si001" => 1 }, cycle: "NCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d2", end_at: now - (2 * day) + (2 * hr), total: 25, passed: 25, defects: {}, cycle: "NCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d1", end_at: now - (1 * day) + (2 * hr), total: 25, passed: 25, defects: {}, cycle: "NCD-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "latest", end_at: now - (2 * hr), total: 25, passed: 25, defects: {}, cycle: "NCD-EOD", run_type: "regression", mode: "DEFAULT" }
        ]
      },
      {
        project: "clearing",
        stream_id: "clearing-eod-batch-preprod",
        stream_attr: "clearing-eod-batch",
        env_attr: "preprod",
        scope: "full",
        runs: [
          { label: "d5", end_at: now - (5 * day) + (3 * hr), total: 20, passed: 19, defects: { "si001" => 1 }, cycle: "EOD-BATCH", run_type: "regression", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (3 * hr), total: 20, passed: 20, defects: {}, cycle: "EOD-BATCH", run_type: "regression", mode: "DEFAULT" },
          { label: "d2", end_at: now - (2 * day) + (3 * hr), total: 20, passed: 19, defects: { "ab001" => 1 }, cycle: "EOD-BATCH", run_type: "regression", mode: "DEFAULT" },
          { label: "d1", end_at: now - (1 * day) + (3 * hr), total: 20, passed: 20, defects: {}, cycle: "EOD-BATCH", run_type: "regression", mode: "DEFAULT" },
          { label: "interrupted", end_at: now - (45 * min), total: 8, passed: 6, defects: { "si001" => 1, "ti001" => 1 }, cycle: "EOD-BATCH", run_type: "regression", mode: "DEFAULT", interrupted: true }
        ]
      },

      # =========================================================================
      # Project: risk (Team: Market Risk) — 3 streams
      # =========================================================================
      {
        project: "risk",
        stream_id: "var-engine-regression-sit",
        stream_attr: "var-engine",
        env_attr: "sit",
        scope: "full",
        runs: [
          { label: "d6", end_at: now - (6 * day) + (1 * hr), total: 25, passed: 24, defects: { "ab001" => 1 }, cycle: "VAR-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d5", end_at: now - (5 * day) + (1 * hr), total: 25, passed: 24, defects: { "si001" => 1 }, cycle: "VAR-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (1 * hr), total: 25, passed: 23, defects: { "pb001" => 1, "ab001" => 1 }, cycle: "VAR-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d3", end_at: now - (3 * day) + (1 * hr), total: 25, passed: 23, defects: { "pb001" => 1, "si001" => 1 }, cycle: "VAR-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d2", end_at: now - (2 * day) + (1 * hr), total: 25, passed: 22, defects: { "pb001" => 1, "ab001" => 1, "si001" => 1 }, cycle: "VAR-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d1", end_at: now - (1 * day) + (1 * hr), total: 25, passed: 21, defects: { "pb001" => 2, "ab001" => 1, "ti001" => 1 }, cycle: "VAR-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "latest", end_at: now - (30 * min), total: 25, passed: 19, defects: { "pb001" => 2, "ab001" => 1, "si001" => 1, "ti001" => 2 }, cycle: "VAR-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "adhoc", end_at: now - (10 * min), total: 25, passed: 25, defects: {}, cycle: "VAR-ADHOC", run_type: "adhoc", mode: "DEFAULT" }
        ]
      },
      {
        project: "risk",
        stream_id: "frtb-stress-uat",
        stream_attr: "frtb-stress",
        env_attr: "uat",
        scope: "full",
        runs: [
          { label: "d5", end_at: now - (5 * day) + (2 * hr), total: 25, passed: 25, defects: {}, cycle: "FRTB-STRESS", run_type: "regression", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (2 * hr), total: 25, passed: 24, defects: { "ab001" => 1 }, cycle: "FRTB-STRESS", run_type: "regression", mode: "DEFAULT" },
          { label: "d3", end_at: now - (3 * day) + (2 * hr), total: 25, passed: 24, defects: { "ab001" => 1 }, cycle: "FRTB-STRESS", run_type: "regression", mode: "DEFAULT" },
          { label: "d2", end_at: now - (2 * day) + (2 * hr), total: 25, passed: 24, defects: { "si001" => 1 }, cycle: "FRTB-STRESS", run_type: "regression", mode: "DEFAULT" },
          { label: "d1", end_at: now - (1 * day) + (2 * hr), total: 25, passed: 24, defects: { "ab001" => 1 }, cycle: "FRTB-STRESS", run_type: "regression", mode: "DEFAULT" },
          { label: "latest", end_at: now - (3 * hr), total: 25, passed: 23, defects: { "ab001" => 1, "ti001" => 1 }, cycle: "FRTB-STRESS", run_type: "regression", mode: "DEFAULT" }
        ]
      },
      {
        project: "risk",
        stream_id: "margin-calc-smoke-staging",
        stream_attr: "margin-calc",
        env_attr: "staging",
        scope: "full",
        runs: [
          { label: "d6", end_at: now - (6 * day) + (3 * hr), total: 20, passed: 19, defects: { "ab001" => 1 }, cycle: "MARGIN-SMOKE", run_type: "smoke", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (3 * hr), total: 20, passed: 20, defects: {}, cycle: "MARGIN-SMOKE", run_type: "smoke", mode: "DEFAULT" },
          { label: "d3", end_at: now - (3 * day) + (3 * hr), total: 20, passed: 20, defects: {}, cycle: "MARGIN-SMOKE", run_type: "smoke", mode: "DEFAULT" },
          { label: "stale", end_at: now - (38 * hr), total: 20, passed: 20, defects: {}, cycle: "MARGIN-SMOKE", run_type: "smoke", mode: "DEFAULT" }
        ]
      },

      # =========================================================================
      # Project: trading (Team: Equities Trading) — 4 streams
      # =========================================================================
      {
        project: "trading",
        stream_id: "oms-core-regression-sit",
        stream_attr: "oms-core",
        env_attr: "sit",
        scope: "full",
        runs: [
          { label: "d6", end_at: now - (6 * day) + (1 * hr), total: 25, passed: 23, defects: { "pb001" => 1, "ab001" => 1 }, cycle: "OMS-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d5", end_at: now - (5 * day) + (1 * hr), total: 25, passed: 23, defects: { "pb001" => 1, "si001" => 1 }, cycle: "OMS-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (1 * hr), total: 25, passed: 24, defects: { "ab001" => 1 }, cycle: "OMS-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d3", end_at: now - (3 * day) + (1 * hr), total: 25, passed: 24, defects: { "ab001" => 1 }, cycle: "OMS-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d2", end_at: now - (2 * day) + (1 * hr), total: 25, passed: 24, defects: { "si001" => 1 }, cycle: "OMS-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "d1", end_at: now - (1 * day) + (1 * hr), total: 25, passed: 25, defects: {}, cycle: "OMS-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "latest", end_at: now - (1 * hr), total: 25, passed: 25, defects: {}, cycle: "OMS-EOD", run_type: "regression", mode: "DEFAULT" },
          { label: "debug", end_at: now - (20 * min), total: 25, passed: 25, defects: {}, cycle: "OMS-DEBUG", run_type: "debug", mode: "DEBUG" },
          { label: "adhoc", end_at: now - (12 * min), total: 25, passed: 25, defects: {}, cycle: "OMS-ADHOC", run_type: "adhoc", mode: "DEFAULT" }
        ]
      },
      {
        project: "trading",
        stream_id: "fix-gateway-conformance-uat",
        stream_attr: "fix-gateway",
        env_attr: "uat",
        scope: "full",
        runs: [
          { label: "d5", end_at: now - (5 * day) + (2 * hr), total: 20, passed: 19, defects: { "ab001" => 1 }, cycle: "FIX-CERT", run_type: "regression", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (2 * hr), total: 20, passed: 19, defects: { "si001" => 1 }, cycle: "FIX-CERT", run_type: "regression", mode: "DEFAULT" },
          { label: "d3", end_at: now - (3 * day) + (2 * hr), total: 20, passed: 20, defects: {}, cycle: "FIX-CERT", run_type: "regression", mode: "DEFAULT" },
          { label: "d1", end_at: now - (1 * day) + (2 * hr), total: 20, passed: 20, defects: {}, cycle: "FIX-CERT", run_type: "regression", mode: "DEFAULT" },
          { label: "latest", end_at: now - (2 * hr), total: 20, passed: 20, defects: {}, cycle: "FIX-CERT", run_type: "regression", mode: "DEFAULT" },
          { label: "running", start_at: now - (8 * min), end_at: nil, total: 12, passed: 12, defects: {}, cycle: "FIX-CERT", run_type: "regression", mode: "DEFAULT", in_progress: true }
        ]
      },
      {
        project: "trading",
        stream_id: "algo-pricing-preprod",
        stream_attr: "algo-pricing",
        env_attr: "preprod",
        scope: "full",
        runs: [
          { label: "d5", end_at: now - (5 * day) + (3 * hr), total: 20, passed: 19, defects: { "ab001" => 1 }, cycle: "ALGO-PREPROD", run_type: "regression", mode: "DEFAULT" },
          { label: "d4", end_at: now - (4 * day) + (3 * hr), total: 20, passed: 19, defects: { "ab001" => 1 }, cycle: "ALGO-PREPROD", run_type: "regression", mode: "DEFAULT" },
          { label: "d3", end_at: now - (3 * day) + (3 * hr), total: 20, passed: 19, defects: { "si001" => 1 }, cycle: "ALGO-PREPROD", run_type: "regression", mode: "DEFAULT" },
          { label: "d2", end_at: now - (2 * day) + (3 * hr), total: 20, passed: 18, defects: { "pb001" => 1, "ab001" => 1 }, cycle: "ALGO-PREPROD", run_type: "regression", mode: "DEFAULT" },
          { label: "d1", end_at: now - (1 * day) + (3 * hr), total: 20, passed: 19, defects: { "ab001" => 1 }, cycle: "ALGO-PREPROD", run_type: "regression", mode: "DEFAULT" },
          { label: "latest", end_at: now - (40 * min), total: 20, passed: 15, defects: { "pb001" => 2, "si001" => 1, "ti001" => 2 }, cycle: "ALGO-PREPROD", run_type: "regression", mode: "DEFAULT" }
        ]
      },
      {
        project: "trading",
        stream_id: "dropcopy-recon-sit",
        stream_attr: "dropcopy-recon",
        env_attr: "sit",
        scope: "full",
        runs: [
          { label: "adhoc", end_at: now - (1 * hr), total: 10, passed: 10, defects: {}, cycle: "DC-ADHOC", run_type: "adhoc", mode: "DEFAULT" }
        ]
      }
    ]
  end

  def self.build_refresh_catalog(now:, prev_offset_s: 22 * 3600, latest_offset_s: 90 * 60)
    min = 60

    [
      # --- Clearing (Healthy / On track: 3 of 3 streams counted & fresh) ---
      {
        project: "clearing",
        stream_id: "ccd-regression-sit",
        stream_attr: "ccd-regression",
        env_attr: "sit",
        scope: "full",
        enrich_metadata: true,
        runs: [
          {
            label: "refresh_prev",
            end_at: now - prev_offset_s,
            total: 20,
            passed: 18,
            fail_indices: [19, 20],
            defects: { "ab001" => 1, "si001" => 1 },
            cycle: "CCD-EOD",
            run_type: "regression",
            mode: "DEFAULT"
          },
          {
            label: "refresh_latest",
            end_at: now - latest_offset_s,
            total: 20,
            passed: 20,
            fail_indices: [],
            retry_recovered_indices: [4],
            defects: {},
            cycle: "CCD-EOD",
            run_type: "regression",
            mode: "DEFAULT"
          }
        ]
      },
      {
        project: "clearing",
        stream_id: "ncd-settlement-uat",
        stream_attr: "ncd-settlement",
        env_attr: "uat",
        scope: "full",
        # Intentionally keep metadata-poor so governed Suite Path degradation remains testable live!
        enrich_metadata: false,
        runs: [
          {
            label: "refresh_prev",
            end_at: now - prev_offset_s - (5 * min),
            total: 25,
            passed: 24,
            fail_indices: [25],
            defects: { "ab001" => 1 },
            cycle: "NCD-EOD",
            run_type: "regression",
            mode: "DEFAULT"
          },
          {
            label: "refresh_latest",
            end_at: now - latest_offset_s - (5 * min),
            total: 25,
            passed: 25,
            fail_indices: [],
            defects: {},
            cycle: "NCD-EOD",
            run_type: "regression",
            mode: "DEFAULT"
          }
        ]
      },
      {
        project: "clearing",
        stream_id: "clearing-eod-batch-preprod",
        stream_attr: "clearing-eod-batch",
        env_attr: "preprod",
        scope: "full",
        enrich_metadata: true,
        runs: [
          {
            label: "refresh_prev",
            end_at: now - prev_offset_s + (5 * min),
            total: 20,
            passed: 19,
            fail_indices: [20],
            defects: { "si001" => 1 },
            cycle: "EOD-BATCH",
            run_type: "regression",
            mode: "DEFAULT"
          },
          {
            label: "refresh_latest",
            end_at: now - latest_offset_s + (5 * min),
            total: 20,
            passed: 20,
            fail_indices: [],
            retry_recovered_indices: [7],
            defects: {},
            cycle: "EOD-BATCH",
            run_type: "regression",
            mode: "DEFAULT"
          }
        ]
      },

      # --- Market Risk (Critical deterioration + Attention drop + Overdue margin-calc left untouched) ---
      {
        project: "risk",
        stream_id: "var-engine-regression-sit",
        stream_attr: "var-engine",
        env_attr: "sit",
        scope: "full",
        enrich_metadata: true,
        runs: [
          {
            label: "refresh_prev",
            end_at: now - prev_offset_s,
            total: 25,
            passed: 24,
            fail_indices: [22],
            defects: { "pb001" => 1 },
            cycle: "VAR-EOD",
            run_type: "regression",
            mode: "DEFAULT"
          },
          {
            label: "refresh_latest",
            end_at: now - latest_offset_s,
            total: 25,
            passed: 21,
            fail_indices: [14, 17, 22, 24],
            retry_recovered_indices: [5],
            retry_exhausted_indices: [22],
            slow_indices: [9, 12],
            defects: { "pb001" => 2, "ti001" => 2 },
            cycle: "VAR-EOD",
            run_type: "regression",
            mode: "DEFAULT"
          }
        ]
      },
      {
        project: "risk",
        stream_id: "frtb-stress-uat",
        stream_attr: "frtb-stress",
        env_attr: "uat",
        scope: "full",
        enrich_metadata: true,
        runs: [
          {
            label: "refresh_prev",
            end_at: now - prev_offset_s - (5 * min),
            total: 25,
            passed: 24,
            fail_indices: [23],
            defects: { "ab001" => 1 },
            cycle: "FRTB-STRESS",
            run_type: "regression",
            mode: "DEFAULT"
          },
          {
            label: "refresh_latest",
            end_at: now - latest_offset_s - (5 * min),
            total: 25,
            passed: 23,
            fail_indices: [18, 23],
            retry_recovered_indices: [3],
            defects: { "ab001" => 1, "ti001" => 1 },
            cycle: "FRTB-STRESS",
            run_type: "regression",
            mode: "DEFAULT"
          }
        ]
      },

      # --- Equities Trading (2 Healthy + 1 Interrupted execution + dropcopy-recon kept Missing) ---
      {
        project: "trading",
        stream_id: "oms-core-regression-sit",
        stream_attr: "oms-core",
        env_attr: "sit",
        scope: "full",
        enrich_metadata: true,
        runs: [
          {
            label: "refresh_prev",
            end_at: now - prev_offset_s,
            total: 25,
            passed: 24,
            fail_indices: [24],
            defects: { "ab001" => 1 },
            cycle: "OMS-EOD",
            run_type: "regression",
            mode: "DEFAULT"
          },
          {
            label: "refresh_latest",
            end_at: now - latest_offset_s,
            total: 25,
            passed: 25,
            fail_indices: [],
            retry_recovered_indices: [6],
            defects: {},
            cycle: "OMS-EOD",
            run_type: "regression",
            mode: "DEFAULT"
          }
        ]
      },
      {
        project: "trading",
        stream_id: "algo-pricing-preprod",
        stream_attr: "algo-pricing",
        env_attr: "preprod",
        scope: "full",
        enrich_metadata: true,
        runs: [
          {
            label: "refresh_prev",
            end_at: now - prev_offset_s + (5 * min),
            total: 20,
            passed: 18,
            fail_indices: [18, 19],
            defects: { "si001" => 1, "ab001" => 1 },
            cycle: "ALGO-PREPROD",
            run_type: "regression",
            mode: "DEFAULT"
          },
          {
            label: "refresh_latest",
            end_at: now - latest_offset_s + (5 * min),
            total: 20,
            passed: 19,
            fail_indices: [18],
            retry_recovered_indices: [2],
            defects: { "si001" => 1 },
            cycle: "ALGO-PREPROD",
            run_type: "regression",
            mode: "DEFAULT"
          }
        ]
      },
      {
        project: "trading",
        stream_id: "fix-gateway-conformance-uat",
        stream_attr: "fix-gateway",
        env_attr: "uat",
        scope: "full",
        enrich_metadata: true,
        runs: [
          {
            label: "refresh_prev",
            end_at: now - prev_offset_s,
            total: 20,
            passed: 20,
            fail_indices: [],
            defects: {},
            cycle: "FIX-CERT",
            run_type: "regression",
            mode: "DEFAULT"
          },
          {
            label: "refresh_interrupted",
            end_at: now - [latest_offset_s / 2, 10 * min].max,
            total: 13,
            passed: 11,
            fail_indices: [12, 13],
            defects: { "si001" => 1, "ti001" => 1 },
            cycle: "FIX-CERT",
            run_type: "regression",
            mode: "DEFAULT",
            interrupted: true
          }
        ]
      }
    ]
  end

  def self.expand_defects(defects_hash, expected_failed)
    codes = []
    %w[pb001 ab001 si001 ti001].each do |code|
      count = defects_hash[code].to_i
      count.times { codes << code }
    end
    raise ArgumentError, "Defect count #{codes.length} != failed #{expected_failed}" unless codes.length == expected_failed

    codes
  end

  def self.build_plan(projects:, streams:, marker:, now:, mode: "full", prev_offset_s: 22 * 3600, latest_offset_s: 90 * 60)
    catalog = mode == "refresh" ? build_refresh_catalog(now: now, prev_offset_s: prev_offset_s, latest_offset_s: latest_offset_s) : build_catalog(now: now)
    selected_streams = catalog.select do |s|
      projects.include?(s[:project]) && (streams.nil? || streams.empty? || streams.include?(s[:stream_id]))
    end

    selected_streams.flat_map do |stream|
      stream[:runs].map do |run|
        failed = run[:total] - run[:passed]
        defect_list = expand_defects(run[:defects] || {}, failed)
        in_progress = !!run[:in_progress]
        interrupted = !!run[:interrupted]

        if in_progress
          start_at = run[:start_at].utc
          end_at = nil
          bdate = start_at.strftime("%Y-%m-%d")
        else
          end_at = run[:end_at].utc
          duration_s = (run[:total] * 28) + 45
          start_at = (end_at - duration_s).utc
          bdate = end_at.strftime("%Y-%m-%d")
        end

        expected_status =
          if in_progress
            "IN_PROGRESS"
          elsif interrupted
            "INTERRUPTED"
          elsif failed.positive?
            "FAILED"
          else
            "PASSED"
          end

        expected_defects = Hash.new(0)
        defect_list.each { |code| expected_defects[DEFECT_GROUP_FOR_CODE.fetch(code)] += 1 }

        attrs = [
          { "key" => "pf.stream", "value" => stream[:stream_attr] },
          { "key" => "pf.env", "value" => stream[:env_attr] },
          { "key" => "pf.run_type", "value" => run[:run_type] },
          { "key" => "pf.scope", "value" => stream[:scope] },
          { "key" => "pf.business_date", "value" => bdate },
          { "key" => "pf.cycle", "value" => run[:cycle] },
          { "key" => "pf.seed_run", "value" => marker },
          { "key" => "pf.seed_step", "value" => run[:label] }
        ]

        {
          project: stream[:project],
          stream_id: stream[:stream_id],
          stream_attr: stream[:stream_attr],
          env_attr: stream[:env_attr],
          label: run[:label],
          launch_name: "#{stream[:stream_attr]}-#{stream[:env_attr]}-#{run[:run_type]}",
          description: "Executive QA dataset (#{stream[:project]}/#{stream[:stream_id]} #{run[:label]}, cycle=#{run[:cycle]}, marker=#{marker})",
          mode: run[:mode],
          run_type: run[:run_type],
          cycle: run[:cycle],
          business_date: bdate,
          start_at: start_at,
          end_at: end_at,
          total: run[:total],
          passed: run[:passed],
          failed: failed,
          fail_indices: run[:fail_indices],
          retry_recovered_indices: run[:retry_recovered_indices] || [],
          retry_exhausted_indices: run[:retry_exhausted_indices] || [],
          slow_indices: run[:slow_indices] || [],
          enrich_metadata: !!stream[:enrich_metadata],
          defect_list: defect_list,
          expected_defects: expected_defects,
          in_progress: in_progress,
          interrupted: interrupted,
          expected_status: expected_status,
          attributes: attrs
        }
      end
    end
  end

  def self.find_existing_marker_launch(client:, config:, marker:, stream_attr:, label:)
    attr_filter = URI.encode_www_form_component("pf.seed_run:#{marker}")
    resp = client.get_json(
      path: "#{config.api_base_path}/launch?filter.has.compositeAttribute=#{attr_filter}&page.size=100"
    )
    rows = resp.body.is_a?(Hash) ? (resp.body["content"] || []) : []
    rows.find do |l|
      attrs = l["attributes"] || []
      has_stream = attrs.any? { |a| a["key"] == "pf.stream" && a["value"] == stream_attr }
      has_step   = attrs.any? { |a| a["key"] == "pf.seed_step" && a["value"] == label }
      has_stream && has_step
    end
  end

  def self.item_attributes_for(stream_attr:, idx:, enrich:)
    return nil unless enrich

    comps = STREAM_COMPONENTS[stream_attr]
    return nil unless comps && !comps.empty?

    [
      { "key" => "component", "value" => comps[idx % comps.length] },
      { "key" => "layer", "value" => ITEM_LAYERS[idx % ITEM_LAYERS.length] },
      { "key" => "priority", "value" => ITEM_PRIORITIES[idx % ITEM_PRIORITIES.length] }
    ]
  end

  def self.expected_defects_match?(verified, expected_defects)
    actual = verified.dig("statistics", "defects") || {}
    %w[product_bug automation_bug system_issue to_investigate].all? do |group|
      actual.dig(group, "total").to_i == expected_defects[group].to_i
    end
  end

  def self.poll_launch(api:, uuid:, expected_total:, expected_passed:, expected_failed:, expected_defects:,
                       expected_status:, expect_finished:, timeout_s: 20, interval_s: 0.4)
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + timeout_s
    last_body = nil
    loop do
      body = api.launch_by_uuid(uuid: uuid)
      if body.is_a?(Hash)
        last_body = body
        execs = body.dig("statistics", "executions") || {}
        counts_ok = execs["total"].to_i == expected_total &&
                    execs["passed"].to_i == expected_passed &&
                    execs["failed"].to_i == expected_failed
        finished_ok = expect_finished ? !body["endTime"].nil? : body["endTime"].nil?
        status_ok = body["status"].to_s.upcase == expected_status
        defects_ok = expected_defects_match?(body, expected_defects)
        return body if counts_ok && finished_ok && status_ok && defects_ok
      end
      break if Process.clock_gettime(Process::CLOCK_MONOTONIC) >= deadline

      sleep(interval_s)
    end
    last_body
  end

  def self.sanitize_launch_get(body)
    return nil unless body.is_a?(Hash)

    {
      "id" => body["id"],
      "uuid" => body["uuid"],
      "name" => body["name"],
      "number" => body["number"],
      "status" => body["status"],
      "mode" => body["mode"],
      "startTime" => body["startTime"],
      "endTime" => body["endTime"],
      "statistics" => body["statistics"],
      "attributes" => body["attributes"]
    }
  end

  def self.finish_item_with_issue(client:, config:, item_uuid:, launch_uuid:, end_time:, status:, defect_code:, comment:)
    body = ReportportalCucumber::Service::PayloadBuilder.build_item_finish(
      item_uuid: item_uuid,
      launch_uuid: launch_uuid,
      end_time: end_time,
      status: status
    )
    body["issue"] = {
      "issueType" => defect_code,
      "comment" => comment,
      "autoAnalyzed" => false,
      "ignoreAnalyzer" => false
    }
    client.put_json(path: "#{config.api_base_path}/item/#{item_uuid}", body: body).body
  end

  def self.seed_one(api:, client:, config:, spec:)
    launch_uuid = nil
    suite_uuid = nil
    scenarios = SCENARIO_LIBRARY.fetch(spec[:stream_attr])

    begin
      launch_uuid = api.start_launch(
        name: spec[:launch_name],
        start_time: spec[:start_at].iso8601(3),
        description: spec[:description],
        attributes: spec[:attributes],
        mode: spec[:mode],
        rerun: false,
        rerun_of: nil,
        uuid: SecureRandom.uuid
      )

      suite_start = spec[:start_at] + 2
      suite_uuid = api.start_item(
        name: "Feature: #{spec[:stream_id]} (#{spec[:cycle]})",
        start_time: suite_start.iso8601(3),
        type: "SUITE",
        launch_uuid: launch_uuid,
        has_stats: true,
        uuid: SecureRandom.uuid
      )

      step_span = spec[:in_progress] ? 25 : 26
      defect_idx = 0
      fail_set = spec[:fail_indices] ? spec[:fail_indices].each_with_object({}) { |n, h| h[n] = true } : nil
      retry_rec_set = (spec[:retry_recovered_indices] || []).each_with_object({}) { |n, h| h[n] = true }
      retry_exh_set = (spec[:retry_exhausted_indices] || []).each_with_object({}) { |n, h| h[n] = true }
      slow_set = (spec[:slow_indices] || []).each_with_object({}) { |n, h| h[n] = true }

      spec[:total].times do |idx|
        scenario_num = idx + 1
        title = scenarios[idx % scenarios.length]
        outcome = if fail_set
                    fail_set[scenario_num] ? "failed" : "passed"
                  else
                    scenario_num <= spec[:passed] ? "passed" : "failed"
                  end
        code_ref = "features/#{spec[:project]}/#{spec[:stream_attr].tr('-', '_')}.feature:#{12 + (scenario_num * 8)}"
        tc_id = ReportportalCucumber::Service::PayloadBuilder.build_test_case_id(
          explicit_id: "#{spec[:stream_id]}-tc-#{format('%02d', scenario_num)}",
          code_ref: code_ref
        )
        uniq_id = ReportportalCucumber::Service::PayloadBuilder.build_unique_id(code_ref: code_ref)
        item_attrs = item_attributes_for(stream_attr: spec[:stream_attr], idx: idx, enrich: spec[:enrich_metadata])

        base_dur = spec[:enrich_metadata] ? (4 + ((idx * 5) % 12)) : (spec[:in_progress] ? 18 : 14)
        step_dur = slow_set[scenario_num] ? (base_dur + 18) : base_dur
        item_start = suite_start + 2 + (idx * step_span)

        needs_retry = (outcome == "passed" && retry_rec_set[scenario_num]) ||
                      (outcome == "failed" && retry_exh_set[scenario_num])

        if needs_retry
          attempt1_end = item_start + [base_dur, 6].min
          attempt1_uuid = api.start_item(
            name: title,
            start_time: item_start.iso8601(3),
            type: "STEP",
            launch_uuid: launch_uuid,
            parent_uuid: suite_uuid,
            code_ref: code_ref,
            attributes: item_attrs,
            has_stats: true,
            retry: false,
            uuid: SecureRandom.uuid,
            test_case_id: tc_id,
            unique_id: uniq_id
          )
          api.finish_item(
            item_uuid: attempt1_uuid,
            launch_uuid: launch_uuid,
            end_time: attempt1_end.iso8601(3),
            status: "failed"
          )
          final_start = attempt1_end + 1
          item_end = final_start + step_dur
          item_uuid = api.start_item(
            name: title,
            start_time: final_start.iso8601(3),
            type: "STEP",
            launch_uuid: launch_uuid,
            parent_uuid: suite_uuid,
            code_ref: code_ref,
            attributes: item_attrs,
            has_stats: true,
            retry: true,
            uuid: SecureRandom.uuid,
            test_case_id: tc_id,
            unique_id: uniq_id
          )
        else
          item_end = item_start + step_dur
          item_uuid = api.start_item(
            name: title,
            start_time: item_start.iso8601(3),
            type: "STEP",
            launch_uuid: launch_uuid,
            parent_uuid: suite_uuid,
            code_ref: code_ref,
            attributes: item_attrs,
            has_stats: true,
            uuid: SecureRandom.uuid,
            test_case_id: tc_id,
            unique_id: uniq_id
          )
        end

        if outcome == "failed"
          defect_code = spec[:defect_list][defect_idx] || "ti001"
          defect_idx += 1
          err_msg = error_message_for(
            stream_key: "#{spec[:project]}/#{spec[:stream_id]}",
            scenario_title: title,
            defect_code: defect_code,
            run_label: spec[:label]
          )
          log_entry = ReportportalCucumber::Service::PayloadBuilder.build_log_entry(
            launch_uuid: launch_uuid,
            item_uuid: item_uuid,
            time: (item_end - 1).iso8601(3),
            message: err_msg,
            level: "error"
          )
          api.log_batch(entries: [log_entry], files: [])
          finish_item_with_issue(
            client: client,
            config: config,
            item_uuid: item_uuid,
            launch_uuid: launch_uuid,
            end_time: item_end.iso8601(3),
            status: "failed",
            defect_code: defect_code,
            comment: "#{DEFECT_COMMENT_FOR_CODE.fetch(defect_code)} (#{spec[:cycle]} #{spec[:business_date]})"
          )
        else
          api.finish_item(
            item_uuid: item_uuid,
            launch_uuid: launch_uuid,
            end_time: item_end.iso8601(3),
            status: "passed"
          )
        end
      end

      if spec[:in_progress]
        # Start one additional active scenario and leave suite + launch IN_PROGRESS.
        active_idx = spec[:total]
        active_title = scenarios[active_idx % scenarios.length]
        active_code_ref = "features/#{spec[:project]}/#{spec[:stream_attr].tr('-', '_')}.feature:#{12 + ((active_idx + 1) * 8)}"
        active_start = suite_start + 2 + (active_idx * step_span)
        api.start_item(
          name: active_title,
          start_time: active_start.iso8601(3),
          type: "STEP",
          launch_uuid: launch_uuid,
          parent_uuid: suite_uuid,
          code_ref: active_code_ref,
          has_stats: true,
          uuid: SecureRandom.uuid,
          test_case_id: "#{spec[:stream_id]}-tc-#{format('%02d', active_idx + 1)}",
          unique_id: ReportportalCucumber::Service::PayloadBuilder.build_unique_id(code_ref: active_code_ref)
        )
      else
        suite_end = spec[:end_at] - 2
        suite_status =
          if spec[:interrupted]
            "interrupted"
          elsif spec[:failed].positive?
            "failed"
          else
            "passed"
          end

        api.finish_item(
          item_uuid: suite_uuid,
          launch_uuid: launch_uuid,
          end_time: suite_end.iso8601(3),
          status: suite_status
        )

        api.finish_launch(
          launch_uuid: launch_uuid,
          end_time: spec[:end_at].iso8601(3),
          status: suite_status
        )
      end

      verified = poll_launch(
        api: api,
        uuid: launch_uuid,
        expected_total: spec[:total],
        expected_passed: spec[:passed],
        expected_failed: spec[:failed],
        expected_defects: spec[:expected_defects],
        expected_status: spec[:expected_status],
        expect_finished: !spec[:in_progress]
      )

      execs = verified.is_a?(Hash) ? (verified.dig("statistics", "executions") || {}) : {}
      actual_status = verified.is_a?(Hash) ? verified["status"].to_s.upcase : nil
      if verified.nil? ||
         execs["total"].to_i != spec[:total] ||
         execs["passed"].to_i != spec[:passed] ||
         execs["failed"].to_i != spec[:failed] ||
         actual_status != spec[:expected_status] ||
         !expected_defects_match?(verified, spec[:expected_defects])
        raise "Server GET verification mismatch for #{spec[:project]}/#{spec[:stream_id]}:#{spec[:label]} " \
              "(uuid=#{launch_uuid}): status=#{actual_status.inspect} (want #{spec[:expected_status]}), " \
              "executions=#{execs.inspect}, defects=#{verified&.dig('statistics', 'defects').inspect} " \
              "(want #{spec[:expected_defects].inspect})"
      end

      {
        "project" => spec[:project],
        "stream_id" => spec[:stream_id],
        "label" => spec[:label],
        "status" => "verified",
        "launch_id" => verified["id"],
        "launch_uuid" => launch_uuid,
        "launch_status" => verified["status"],
        "mode" => verified["mode"],
        "run_type" => spec[:run_type],
        "business_date" => spec[:business_date],
        "cycle" => spec[:cycle],
        "verified_get" => sanitize_launch_get(verified)
      }
    rescue StandardError => e
      {
        "project" => spec[:project],
        "stream_id" => spec[:stream_id],
        "label" => spec[:label],
        "status" => "error",
        "launch_uuid" => launch_uuid,
        "suite_uuid" => suite_uuid,
        "error" => "#{e.class}: #{e.message}"
      }
    end
  end

  def self.parse_csv(val)
    val.to_s.split(",").map(&:strip).reject(&:empty?).uniq
  end

  def self.run(argv = ARGV, env: ENV, stdout: $stdout, stderr: $stderr)
    options = {
      execute: false,
      mode: "full",
      allow_projects: [],
      projects: ALL_PROJECTS.dup,
      streams: [],
      marker: "exec-#{Time.now.utc.strftime('%Y%m%dT%H%M%SZ')}-#{SecureRandom.hex(3)}",
      now: Time.now.utc,
      prev_offset_min: 22 * 60,
      latest_offset_min: 90,
      report_path: nil
    }

    parser = OptionParser.new do |opts|
      opts.banner = "Usage: seed_executive_demo.rb [options] (dry run by default)"
      opts.on("--execute", "Perform live writes against RP_ENDPOINT") { options[:execute] = true }
      opts.on("--mode=MODE", "Dataset mode: full or refresh (default: full)") { |v| options[:mode] = v.strip.downcase }
      opts.on("--allow-projects=LIST", "Comma-separated authorized RP projects (required for --execute)") { |v| options[:allow_projects] = parse_csv(v) }
      opts.on("--projects=LIST", "Comma-separated subset of projects to seed (default: clearing,risk,trading)") { |v| options[:projects] = parse_csv(v) }
      opts.on("--streams=LIST", "Optional comma-separated subset of stream IDs to seed") { |v| options[:streams] = parse_csv(v) }
      opts.on("--marker=ID", "Explicit dataset marker (default: auto-generated UTC timestamp + hex)") { |v| options[:marker] = v.strip }
      opts.on("--now=ISO8601", "Optional UTC anchor time for deterministic historical timestamps") { |v| options[:now] = Time.parse(v).utc }
      opts.on("--prev-offset-minutes=N", Integer, "Refresh mode: minutes before --now for baseline run (default: 1320)") { |v| options[:prev_offset_min] = v }
      opts.on("--latest-offset-minutes=N", Integer, "Refresh mode: minutes before --now for latest run (default: 90)") { |v| options[:latest_offset_min] = v }
      opts.on("--report=PATH", "Write sanitized JSON summary report to PATH") { |v| options[:report_path] = v }
    end
    parser.parse!(argv)

    unless %w[full refresh].include?(options[:mode])
      stderr.puts "ERROR: Unknown --mode=#{options[:mode].inspect} (valid: full, refresh)"
      return 2
    end

    unknown_projects = options[:projects] - ALL_PROJECTS
    unless unknown_projects.empty?
      stderr.puts "ERROR: Unknown project(s): #{unknown_projects.join(', ')} (valid: #{ALL_PROJECTS.join(', ')})"
      return 2
    end

    endpoint = env["RP_ENDPOINT"]&.strip
    api_key = env["RP_API_KEY"]&.strip

    plan = build_plan(
      projects: options[:projects],
      streams: options[:streams],
      marker: options[:marker],
      now: options[:now],
      mode: options[:mode],
      prev_offset_s: options[:prev_offset_min] * 60,
      latest_offset_s: options[:latest_offset_min] * 60
    )

    if plan.empty?
      stderr.puts "ERROR: Selection matched zero launches (projects=#{options[:projects].inspect}, streams=#{options[:streams].inspect})"
      return 2
    end

    summary = {
      "mode" => options[:execute] ? "execute" : "dry-run",
      "sdk_version" => ReportportalCucumber::VERSION,
      "endpoint" => endpoint || "<unset RP_ENDPOINT>",
      "api_key" => api_key && !api_key.empty? ? "<redacted>" : "<unset RP_API_KEY>",
      "dataset_marker" => options[:marker],
      "anchor_utc" => options[:now].utc.iso8601,
      "projects_selected" => options[:projects],
      "total_launches" => plan.length,
      "total_scenarios" => plan.sum { |p| p[:total] },
      "plan" => plan.map do |p|
        {
          "project" => p[:project],
          "stream_id" => p[:stream_id],
          "label" => p[:label],
          "launch_name" => p[:launch_name],
          "mode" => p[:mode],
          "run_type" => p[:run_type],
          "cycle" => p[:cycle],
          "business_date" => p[:business_date],
          "start_at" => p[:start_at].iso8601,
          "end_at" => p[:end_at]&.iso8601,
          "expected_status" => p[:expected_status],
          "total" => p[:total],
          "passed" => p[:passed],
          "failed" => p[:failed],
          "expected_defects" => p[:expected_defects]
        }
      end
    }

    unless options[:execute]
      output = JSON.pretty_generate(summary)
      stdout.puts(output)
      if options[:report_path]
        Dir.mkdir(File.dirname(options[:report_path])) unless File.directory?(File.dirname(options[:report_path]))
        File.write(options[:report_path], "#{output}\n")
      end
      return 0
    end

    missing = []
    missing << "RP_ENDPOINT" if endpoint.nil? || endpoint.empty?
    missing << "RP_API_KEY" if api_key.nil? || api_key.empty?
    unless missing.empty?
      stderr.puts "ERROR: Missing required environment variable(s) for --execute: #{missing.join(', ')}"
      return 2
    end

    unauthorized = options[:projects] - options[:allow_projects]
    unless unauthorized.empty?
      stderr.puts "ERROR: Refusing to write to project(s) not listed in --allow-projects: #{unauthorized.join(', ')}"
      return 2
    end

    clients = {}
    apis = {}
    configs = {}
    options[:projects].each do |proj|
      cfg = ReportportalCucumber::Config.new(
        endpoint: endpoint,
        project: proj,
        api_key: api_key,
        reporting_async: false,
        debug_curl_mode: false,
        fail_on_reporting_error: true,
        retry_attempts: 2
      )
      cli = ReportportalCucumber::Http::Client.new(config: cfg)
      configs[proj] = cfg
      clients[proj] = cli
      apis[proj] = ReportportalCucumber::ReportPortal::API.new(config: cfg, client: cli)
    end

    results = []
    plan.each_with_index do |spec, idx|
      proj = spec[:project]
      existing = find_existing_marker_launch(
        client: clients.fetch(proj),
        config: configs.fetch(proj),
        marker: options[:marker],
        stream_attr: spec[:stream_attr],
        label: spec[:label]
      )
      if existing
        stderr.puts "[#{idx + 1}/#{plan.length}] Skipping existing #{proj}/#{spec[:stream_id]}:#{spec[:label]} (marker=#{options[:marker]}, launchId=#{existing['id']})"
        results << {
          "project" => proj,
          "stream_id" => spec[:stream_id],
          "label" => spec[:label],
          "status" => "skipped_existing",
          "launch_id" => existing["id"],
          "launch_uuid" => existing["uuid"],
          "launch_status" => existing["status"],
          "verified_get" => sanitize_launch_get(existing)
        }
        next
      end

      stderr.puts "[#{idx + 1}/#{plan.length}] Seeding #{proj}/#{spec[:stream_id]}:#{spec[:label]} " \
                  "(#{spec[:mode]}/#{spec[:run_type]}, #{spec[:passed]}/#{spec[:total]}, #{spec[:expected_status]})..."
      res = seed_one(api: apis.fetch(proj), client: clients.fetch(proj), config: configs.fetch(proj), spec: spec)
      results << res
      if res["status"] != "verified"
        stderr.puts "ERROR: Failed on #{proj}/#{spec[:stream_id]}:#{spec[:label]}: #{res['error']}"
        break
      end
    end

    clients.each_value(&:close)

    by_project = results.group_by { |r| r["project"] }.transform_values do |rows|
      {
        "launches_verified" => rows.count { |r| %w[verified skipped_existing].include?(r["status"]) },
        "launches_skipped_existing" => rows.count { |r| r["status"] == "skipped_existing" },
        "scenarios_total" => rows.sum { |r| r.dig("verified_get", "statistics", "executions", "total").to_i },
        "launch_ids" => rows.filter_map { |r| r["launch_id"] }
      }
    end

    report = summary.merge(
      "seed_mode" => options[:mode],
      "completed_at" => Time.now.utc.iso8601,
      "verified_count" => results.count { |r| %w[verified skipped_existing].include?(r["status"]) },
      "skipped_existing_count" => results.count { |r| r["status"] == "skipped_existing" },
      "failed_count" => results.count { |r| !%w[verified skipped_existing].include?(r["status"]) },
      "by_project" => by_project,
      "results" => results
    )
    output = JSON.pretty_generate(report)
    stdout.puts(output)
    if options[:report_path]
      Dir.mkdir(File.dirname(options[:report_path])) unless File.directory?(File.dirname(options[:report_path]))
      File.write(options[:report_path], "#{output}\n")
    end
    results.length == plan.length && results.all? { |r| %w[verified skipped_existing].include?(r["status"]) } ? 0 : 1
  end
end

exit(ExecutiveSeeder.run(ARGV)) if __FILE__ == $PROGRAM_NAME
