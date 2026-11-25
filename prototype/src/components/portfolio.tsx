import { Fragment, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { PortfolioSnapshot } from '../domain/types';
import {
  EXCLUSIONS,
  EXECUTION_FILTERS,
  coverageExplain,
  coverageLabel,
  coverageOf,
  coverageShort,
  displayState,
  stateLabel,
  type CoverageBucket,
  type PortfolioSummary,
  type SignalFilter,
} from '../domain/portfolio';
import {
  gapCodes,
  projectStatusDescription,
  projectStatusLabel,
  shortAction,
  type ProjectCounts,
  type ProjectStatus,
  type ProjectSummary,
  type Signal,
  type SignalCounts,
  type StreamIssue,
} from '../domain/projects';
import { nested } from '../domain/messages';
import { formatInt, formatRate, formatSignedPp } from '../domain/format';
import { launchUrl } from '../data/rpLinks';
import { navigate, streamHref, type Filters } from '../state/route';
import { t } from '../i18n/t';
import { evidenceFor } from './triage';
import { LatestRun, RateValue } from './overview';
import { Delta, ExternalLink, FreshnessMeter, Icon, RunningDot, Sparkline, StateGlyph, StateLabel } from './primitives';

const sep = () => t('list.sep');
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function StatusBadge({ status, severity }: { status: ProjectStatus; severity?: string | null }) {
  return (
    <span className={`pstatus pstatus--${status}${severity ? ` pstatus--${severity.toLowerCase()}` : ''}`} title={t(projectStatusDescription(status))}>
      <i aria-hidden="true" />
      {t(projectStatusLabel(status))}
    </span>
  );
}

/** The signal an issue belongs to. Test quality, execution and reporting are never merged into one label. */
export function SignalTag({ signal }: { signal: Signal }) {
  return (
    <span className={`kind kind--${signal}`} title={t(`signal.${signal}.desc`)}>
      {t(`signal.${signal}.tag`)}
    </span>
  );
}

// ------------------------------------------------------------------ executive summary

/** A summary target that filters the portfolio list (URL state). */
export type CrossFilter = { kind: 'pstatus'; values: ProjectStatus[] } | { kind: 'sig'; values: SignalFilter[] } | { kind: 'coverage'; values: CoverageBucket[] };

export function isCrossFilterActive(f: Filters, c: CrossFilter): boolean {
  if (c.kind === 'pstatus') return f.view === 'projects' && sameSet(f.pstatus, c.values);
  if (c.kind === 'sig') return f.view === 'streams' && sameSet(f.sig, c.values);
  return f.view === 'streams' && sameSet(f.coverage, c.values);
}

/** Text-styled button that applies a cross-filter; the visible text is a fragment, so it carries a full accessible name. */
function FilterLink({
  target,
  filters,
  onFilter,
  label,
  children,
  className = '',
}: {
  target: CrossFilter;
  filters: Filters;
  onFilter: (c: CrossFilter) => void;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const on = isCrossFilterActive(filters, target);
  return (
    <button type="button" className={`xlink${on ? ' is-on' : ''} ${className}`} aria-pressed={on} aria-label={label} title={label} onClick={() => onFilter(target)}>
      <span className="xlink__text">{children}</span>
      <Icon name="filter" size={12} className="xlink__icon" />
    </button>
  );
}

export function ExecutiveSummary({
  summary,
  counts,
  signals,
  projects,
  filters,
  onFilter,
}: {
  summary: PortfolioSummary;
  counts: ProjectCounts;
  signals: SignalCounts;
  projects: ProjectSummary[];
  filters: Filters;
  onFilter: (c: CrossFilter) => void;
}) {
  const [open, setOpen] = useState(false);
  const c = summary.coverage;
  const agg = summary.aggregate;
  const execTotal = signals.interrupted + signals.setupFailures + signals.noCases;
  const notCounted = c.total - c.counted;
  const a = counts.actionSignals;
  const blocks = [
    ...c.buckets.counted.map((s) => ({ s, b: 'counted' as CoverageBucket })),
    ...EXCLUSIONS.flatMap((b) => c.buckets[b].map((s) => ({ s, b }))),
  ];
  const execCounts = { interrupted: signals.interrupted, 'setup-failure': signals.setupFailures, 'no-cases': signals.noCases } as const;
  const execItems = EXECUTION_FILTERS.filter((code) => execCounts[code as keyof typeof execCounts] > 0);

  const breakdown: Record<string, ReactNode> = {
    'xb-health': (
      <>
        {counts.byStatus.attention > 0 && <p className="exec__bd">{t('exec.health.bd.signals', { q: a.quality, e: a.execution, r: a.reporting })}</p>}
        <p className="exec__note">{t('exec.health.bd.rule')}</p>
      </>
    ),
    'xb-quality': (
      <>
        <ul className="exec__list">
          <li>
            <StateGlyph state="Attention" size={10} /> {t('exec.quality.failed', { n: signals.failedCases })}
          </li>
          <li>
            <StateGlyph state="Healthy" size={10} /> {t('exec.quality.passed', { n: signals.allPassed })}
          </li>
          <li>
            <i className="unit unit--no-result edrop__swatch" aria-hidden="true" /> {t('exec.quality.notCounted', { n: notCounted })}
          </li>
        </ul>
        <p className="exec__note">{t('exec.quality.note')}</p>
      </>
    ),
    'xb-exec': (
      <>
        <ul className="exec__list">
          {EXECUTION_FILTERS.map((code) => {
            const n = execCounts[code as keyof typeof execCounts];
            return (
              <li key={code} className={n ? undefined : 'is-zero'}>
                <StateGlyph state={n ? (code === 'setup-failure' ? 'Attention' : 'Critical') : 'Healthy'} size={10} />
                {n ? (
                  <FilterLink target={{ kind: 'sig', values: [code] }} filters={filters} onFilter={onFilter} label={t(`exec.execution.aria.${code}`, { n })}>
                    {t(`exec.execution.${code}`, { n })}
                  </FilterLink>
                ) : (
                  t(`exec.execution.${code}`, { n })
                )}
              </li>
            );
          })}
          {signals.running > 0 && (
            <li>
              <RunningDot label={t('running.inProgress')} /> {t('exec.execution.running', { n: signals.running })}
            </li>
          )}
        </ul>
        <p className="exec__note">{t('exec.execution.note')}</p>
      </>
    ),
    'xb-reporting': (
      <>
        <ul className="exec__list exec__list--explain">
          {EXCLUSIONS.filter((b) => c.buckets[b].length).map((b) => (
            <li key={b}>
              <i className={`unit unit--${b} edrop__swatch`} aria-hidden="true" />
              <span>
                <strong className="num">{c.buckets[b].length}</strong> {t(coverageShort(b))} — {t(coverageExplain(b))}
              </span>
            </li>
          ))}
        </ul>
        <p className="exec__note">{t('exec.reporting.note')}</p>
      </>
    ),
  };
  const more = (id: string) =>
    open ? (
      <div className="exec__more" id={id}>
        {breakdown[id]}
      </div>
    ) : null;

  return (
    <section className={`exec${open ? ' is-open' : ''}`} aria-label={t('exec.aria')}>
      <div className="exec__col">
        <h2 className="exec__label">{t('exec.health.label')}</h2>
        <p className="exec__metric">
          <span className="exec__n num">{formatInt(counts.byStatus.attention)}</span>
          <span className="exec__unit">{t('exec.health.unit', { total: counts.total })}</span>
        </p>
        <p className="exec__interp">
          {counts.byStatus.attention ? (
            <FilterLink target={{ kind: 'pstatus', values: ['attention'] }} filters={filters} onFilter={onFilter} label={t('exec.health.interpAria', { n: counts.byStatus.attention })}>
              {t('exec.health.interp', { n: counts.byStatus.attention })}
            </FilterLink>
          ) : (
            t('exec.health.none')
          )}
        </p>
        <div className="exec__context">
          {(['gaps', 'ontrack'] as const)
            .filter((st) => counts.byStatus[st] > 0)
            .map((st) => (
              <FilterLink key={st} className="xlink--chip" target={{ kind: 'pstatus', values: [st] }} filters={filters} onFilter={onFilter} label={t(`exec.health.${st}Aria`, { n: counts.byStatus[st] })}>
                <i className={`pdot pdot--${st}`} aria-hidden="true" />
                {t(`exec.health.${st}`, { n: counts.byStatus[st] })}
              </FilterLink>
            ))}
        </div>
        <div className="ppips" aria-hidden="true">
          {projects.map((p) => (
            <span key={p.key} className={`ppip ppip--${p.status}`} title={`${p.project}: ${t(projectStatusLabel(p.status))}`} />
          ))}
        </div>
        {more('xb-health')}
      </div>

      <div className="exec__col">
        <h2 className="exec__label">{t('signal.quality.title')}</h2>
        <p className="exec__metric">
          <span className="exec__n num">{formatRate(agg.rate)}</span>
          <span className="exec__unit">{t('exec.quality.rate')}</span>
        </p>
        {/* The pass rate never appears without its evidence coverage. */}
        <p className="exec__coverage">{t('exec.quality.coverage', { counted: c.counted, total: c.total, cases: agg.total })}</p>
        <p className="exec__interp">
          {signals.failedCases ? (
            <FilterLink target={{ kind: 'sig', values: ['failed-cases'] }} filters={filters} onFilter={onFilter} label={t('exec.quality.failedAria', { n: signals.failedCases })}>
              {t('exec.quality.failed', { n: signals.failedCases })}
            </FilterLink>
          ) : (
            t('exec.quality.noneFailed')
          )}
        </p>
        <p className="exec__context">
          {agg.likeForLikePp !== null && (
            <>
              <span className={agg.likeForLikePp <= -0.25 ? 'tone-down' : agg.likeForLikePp >= 0.25 ? 'tone-up' : ''}>
                {agg.likeForLikePp <= -0.25 ? '▼ ' : agg.likeForLikePp >= 0.25 ? '▲ ' : ''}
                {formatSignedPp(agg.likeForLikePp, 1)}
              </span>{' '}
              {t('exec.quality.likeForLike', { n: agg.pairedStreams })}
            </>
          )}
        </p>
        {more('xb-quality')}
      </div>

      <div className="exec__col">
        <h2 className="exec__label">{t('signal.execution.title')}</h2>
        <p className="exec__metric">
          <span className="exec__n num">{formatInt(execTotal)}</span>
          <span className="exec__unit">{t('exec.execution.unit', { total: signals.withLatestRun })}</span>
        </p>
        <p className="exec__interp">
          {execTotal ? (
            <FilterLink target={{ kind: 'sig', values: EXECUTION_FILTERS }} filters={filters} onFilter={onFilter} label={t('exec.execution.interpAria', { n: execTotal })}>
              {t('exec.execution.interp', { n: execTotal })}
            </FilterLink>
          ) : (
            t('exec.execution.none')
          )}
        </p>
        <p className="exec__context">
          {execItems.map((code) => t(`exec.execution.short.${code}`, { n: execCounts[code as keyof typeof execCounts] })).join(' · ')}
          {signals.running > 0 && (
            <span className="exec__running">
              {execItems.length ? ' · ' : ''}
              <RunningDot label={t('running.inProgress')} /> {t('exec.execution.runningShort', { n: signals.running })}
            </span>
          )}
        </p>
        {more('xb-exec')}
      </div>

      <div className="exec__col">
        <h2 className="exec__label">{t('signal.reporting.title')}</h2>
        <p className="exec__metric">
          <span className="exec__n num">
            {c.counted}/{c.total}
          </span>
          <span className="exec__unit">{t('exec.reporting.unit')}</span>
        </p>
        <p className="exec__interp">
          {notCounted ? (
            <FilterLink target={{ kind: 'coverage', values: [...EXCLUSIONS] }} filters={filters} onFilter={onFilter} label={t('exec.reporting.interpAria', { n: notCounted })}>
              {t('exec.reporting.interp', { n: notCounted })}
            </FilterLink>
          ) : (
            t('exec.reporting.all')
          )}
        </p>
        <div className={`units${blocks.length > 48 ? ' units--dense' : ''}`} aria-hidden="true">
          {blocks.map(({ s, b }) => (
            <span key={s.key} className={`unit unit--${b}`} title={`${s.config.project} · ${s.config.name} ${s.config.environment}: ${t(coverageLabel(b))}`} />
          ))}
        </div>
        <div className="exec__context exec__drops" role="group" aria-label={t('exec.reporting.dropsAria')}>
          {EXCLUSIONS.filter((b) => c.buckets[b].length).map((b) => (
            <FilterLink
              key={b}
              className="xlink--chip"
              target={{ kind: 'coverage', values: [b] }}
              filters={filters}
              onFilter={onFilter}
              label={`${t(coverageExplain(b))}: ${c.buckets[b].map((s) => `${s.config.project} ${s.config.name} ${s.config.environment}`).join(sep())}`}
            >
              <i className={`unit unit--${b} edrop__swatch`} aria-hidden="true" />
              <span className="num">{c.buckets[b].length}</span> {t(coverageShort(b))}
            </FilterLink>
          ))}
        </div>
        {more('xb-reporting')}
      </div>

      <div className="exec__foot">
        <button
          type="button"
          className="link-btn exec__toggle"
          aria-expanded={open}
          aria-controls={open ? 'xb-health xb-quality xb-exec xb-reporting' : undefined}
          onClick={() => setOpen((o) => !o)}
        >
          <Icon name="chevron" size={13} className={open ? undefined : 'rot-90'} />
          {open ? t('exec.hideBreakdown') : t('exec.showBreakdown')}
        </button>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ management attention: decision rows

/** Items shown per group before "Show all": keeps the list scannable at 50 projects. */
const GROUP_CAP: Record<'attention' | 'gaps', number> = { attention: 8, gaps: 3 };

function RiskCell({ i }: { i: StreamIssue }) {
  return (
    <div className="mrisk">
      <SignalTag signal={i.signal} />
      <span className="mrisk__text">
        <span className="mrisk__title">
          <StateGlyph state={i.severity} size={10} />
          {t(i.title)}
        </span>
        <span className="mrisk__stream">
          {i.stream.config.name} <span className="env">{i.stream.config.environment}</span>
        </span>
      </span>
    </div>
  );
}

/** "+2 more issues" with the signals they belong to, so no quality or reporting warning is silently hidden. */
function MoreIssues({ others, onOpen }: { others: StreamIssue[]; onOpen: () => void }) {
  if (!others.length) return <span className="mmore mmore--none" aria-hidden="true" />;
  const kinds = [...new Set(others.map((i) => i.signal))];
  return (
    <button
      type="button"
      className="mmore"
      onClick={onOpen}
      aria-label={t('mgmt.moreAria', { n: others.length, kinds: kinds.map((k) => t(`signal.${k}.tag`)).join(sep()) })}
      title={kinds.map((k) => t(`signal.${k}.tag`)).join(sep())}
    >
      {t('mgmt.more', { n: others.length })}
      <span className="mmore__kinds" aria-hidden="true">
        {kinds.map((k) => (
          <i key={k} className={`kdot kdot--${k}`} />
        ))}
      </span>
    </button>
  );
}

function DecisionRow({
  p,
  rank,
  snapshot,
  selected,
  inTable,
  onOpen,
}: {
  p: ProjectSummary;
  rank: number;
  snapshot: PortfolioSnapshot;
  selected: boolean;
  inTable: boolean;
  onOpen: (project: string) => void;
}) {
  const primary = p.primary;
  const others = p.issues.filter((i) => i !== primary);
  const ev = evidenceFor(primary?.stream ?? p.lead, snapshot);
  const open = () => onOpen(p.project);
  const onRowClick = (e: MouseEvent) => {
    if ((e.target as Element).closest('a,button')) return;
    open();
  };
  return (
    <tr className={`mrow mrow--${p.status}${selected ? ' is-selected' : ''}`} onClick={onRowClick}>
      <td className="mrow__rank">
        <span className={`rank${rank === 1 ? ' rank--lead' : ''}`}>
          <span className="visually-hidden">{t('mgmt.rank')} </span>
          {rank}
        </span>
      </td>
      <th scope="row" className="mrow__who">
        <button type="button" id={`mrow-${p.key}`} className="mrow__project" onClick={open} aria-haspopup="dialog" aria-expanded={selected} title={t('mgmt.openAria', { project: p.project })}>
          {p.project}
        </button>
        <span className="mrow__team">
          {t('team.name', { team: p.team })}
          {!inTable && <span className="tag tag--quiet">{t('mgmt.notInTable')}</span>}
        </span>
      </th>
      <td className="mrow__risk">{primary ? <RiskCell i={primary} /> : '—'}</td>
      <td className="mrow__impact num">{primary ? t(primary.impact) : '—'}</td>
      <td className="mrow__action">{p.action ? t(shortAction(p.action)) : t('action.none')}</td>
      <td className="mrow__end">
        <MoreIssues others={others} onOpen={open} />
        <ExternalLink className="icon-link" href={ev.href} title={`${t(ev.linkLabel)} · ${t(ev.caption)}`}>
          <span className="visually-hidden">{t(ev.linkLabel)}</span>
        </ExternalLink>
        <Icon name="chevron" size={14} className="mrow__chev" />
      </td>
    </tr>
  );
}

export function ManagementAttention({
  projects,
  snapshot,
  scopeLabel,
  tableFiltered,
  inTable,
  selected,
  onOpen,
}: {
  projects: ProjectSummary[];
  snapshot: PortfolioSnapshot;
  scopeLabel: string;
  tableFiltered: boolean;
  inTable: Set<string>;
  selected: string;
  onOpen: (project: string) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const groups = (['attention', 'gaps'] as const).map((status) => ({ status, items: projects.filter((p) => p.status === status) }));
  const nAction = groups[0].items.length;
  const nFollow = groups[1].items.length;
  return (
    <section className="mgmt" aria-labelledby="mgmt-title">
      <div className="mgmt__head">
        <h2 id="mgmt-title">{t('mgmt.title')}</h2>
        <p>
          {t('mgmt.summaryShort', { action: nAction, followUp: nFollow, total: projects.length, scope: scopeLabel })}
          {tableFiltered && <strong> {t('mgmt.filtersNote')}</strong>}
        </p>
      </div>
      {nAction + nFollow === 0 ? (
        <p className="mgmt__empty">{t('mgmt.empty')}</p>
      ) : (
        <div className="mtable-wrap">
          <table className="mtable">
            <caption className="visually-hidden">{t('mgmt.caption')}</caption>
            <colgroup>
              <col className="mc-rank" />
              <col className="mc-who" />
              <col className="mc-risk" />
              <col className="mc-impact" />
              <col className="mc-action" />
              <col className="mc-end" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">
                  <span className="visually-hidden">{t('mgmt.rank')}</span>
                </th>
                <th scope="col">{t('mgmt.col.who')}</th>
                <th scope="col">{t('mgmt.col.risk')}</th>
                <th scope="col">{t('mgmt.col.impact')}</th>
                <th scope="col">{t('mgmt.col.action')}</th>
                <th scope="col">
                  <span className="visually-hidden">{t('mgmt.col.more')}</span>
                </th>
              </tr>
            </thead>
            {groups
              .filter((g) => g.items.length)
              .map((g) => {
                const all = expanded[g.status] ?? false;
                const shown = all ? g.items : g.items.slice(0, GROUP_CAP[g.status]);
                // One priority order across both groups (P6): follow-up ranks continue after every action item.
                const start = g.status === 'gaps' ? nAction : 0;
                return (
                  <tbody key={g.status} className={`mgroup mgroup--${g.status}`}>
                    <tr className="mgroup__row">
                      <th colSpan={6} scope="rowgroup">
                        <span className="mgroup__title">
                          <i className={`pdot pdot--${g.status}`} aria-hidden="true" />
                          {t(projectStatusLabel(g.status))} <span className="num">{g.items.length}</span>
                          <span className="mgroup__hint">{t(`mgmt.group.${g.status}`)}</span>
                        </span>
                      </th>
                    </tr>
                    {shown.map((p, i) => (
                      <DecisionRow key={p.key} p={p} rank={start + i + 1} snapshot={snapshot} selected={selected === p.project} inTable={inTable.has(p.key)} onOpen={onOpen} />
                    ))}
                    {g.items.length > shown.length && (
                      <tr className="mgroup__more">
                        <td colSpan={6}>
                          <button type="button" className="link-btn" onClick={() => setExpanded((e) => ({ ...e, [g.status]: true }))}>
                            {t('mgmt.showAllRemaining', { n: g.items.length - shown.length, total: g.items.length })}
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                );
              })}
          </table>
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ project portfolio table

function QualityCell({ p }: { p: ProjectSummary }) {
  if (p.quality === 'none') return <span className="pq pq--none">{t('pq.none')}</span>;
  const failed = p.bySignal.quality.filter((i) => i.code === 'failed-cases').length;
  const declined = p.bySignal.quality.filter((i) => i.code === 'declined').length;
  if (p.quality === 'all-passed')
    return declined ? (
      <span className="pq pq--failing pq--attention">
        <StateGlyph state="Attention" size={10} /> {t('pq.declined')}
      </span>
    ) : (
      <span className="pq pq--passing">
        <StateGlyph state="Healthy" size={10} /> {t('pq.allPassed')}
      </span>
    );
  return (
    <span className={`pq pq--failing pq--${(p.qualitySeverity ?? 'Attention').toLowerCase()}`}>
      <StateGlyph state={p.qualitySeverity ?? 'Attention'} size={10} /> {t('pq.failed', { n: failed })}
    </span>
  );
}

function ExecutionCell({ p }: { p: ProjectSummary }) {
  const withRun = p.streams.filter((s) => s.availability === 'ok' && s.latest).length;
  if (!withRun) return <span className="pe pe--none">{t('pe.none')}</span>;
  if (!p.executionIssues) return <span className="pe pe--ok">{t('pe.ok')}</span>;
  const codes = new Map<string, number>();
  p.bySignal.execution.forEach((i) => codes.set(i.code, (codes.get(i.code) ?? 0) + 1));
  return (
    <span className="pe pe--issue">
      {[...codes.entries()].map(([code, n]) => (
        <span key={code} className="pe__item">
          <StateGlyph state={p.bySignal.execution.find((i) => i.code === code)!.severity} size={10} />
          {t(`pe.code.${code}`, { n })}
        </span>
      ))}
    </span>
  );
}

function ConfidenceCell({ p }: { p: ProjectSummary }) {
  return (
    <span className="pc">
      <span className="pc__top">{t('pc.current', { current: p.current, total: p.total })}</span>
      <span className="pc__pips" aria-hidden="true">
        {p.ranked.map((s) => {
          const b = coverageOf(s);
          return <i key={s.key} className={`unit unit--${b}`} title={`${s.config.name} ${s.config.environment}: ${t(coverageLabel(b))}`} />;
        })}
      </span>
      {p.current < p.total && (
        <span className="pc__gaps">{gapCodes(p).map((g) => t('pc.gap', { n: g.n, label: nested(coverageShort(g.bucket)) })).join(sep())}</span>
      )}
    </span>
  );
}

export function ProjectTable({
  projects,
  snapshot,
  now,
  expanded,
  selected,
  onToggle,
  onOpen,
}: {
  projects: ProjectSummary[];
  snapshot: PortfolioSnapshot;
  now: Date;
  expanded: Set<string>;
  selected: string;
  onToggle: (project: string) => void;
  onOpen: (project: string) => void;
}) {
  if (!projects.length) {
    return (
      <div className="matrix-empty">
        <p>{t('ptable.empty')}</p>
      </div>
    );
  }
  const onKey = (e: KeyboardEvent, project: string) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen(project);
    }
  };
  return (
    <div className="matrix-wrap table-scroll-x">
      <table className="ptable">
        <caption className="visually-hidden">{t('ptable.caption')}</caption>
        <colgroup>
          <col className="pc-project" />
          <col className="pc-status" />
          <col className="pc-quality" />
          <col className="pc-exec" />
          <col className="pc-conf" />
          <col className="pc-rate" />
          <col className="pc-change" />
          <col className="pc-streams" />
          <col className="pc-open" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{t('ptable.col.project')}</th>
            <th scope="col">{t('ptable.col.status')}</th>
            <th scope="col" title={t('signal.quality.desc')}>
              {t('signal.quality.title')}
            </th>
            <th scope="col" title={t('signal.execution.desc')}>
              {t('signal.execution.short')}
            </th>
            <th scope="col" title={t('signal.reporting.desc')}>
              {t('signal.reporting.title')}
            </th>
            <th scope="col" className="ta-r" title={t('ptable.col.rateTitle')}>
              {t('col.passRate')}
            </th>
            <th scope="col" className="ta-r" title={t('ptable.col.changeTitle')}>
              {t('col.change')}
            </th>
            <th scope="col">{t('ptable.col.streams')}</th>
            <th scope="col">
              <span className="visually-hidden">{t('ptable.col.open')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => {
            const isOpen = expanded.has(p.project);
            return (
              <Fragment key={p.key}>
                <tr
                  id={`project-${p.key}`}
                  className={`prow prow--${p.status}${isOpen ? ' is-open' : ''}${selected === p.project ? ' is-selected' : ''}`}
                  tabIndex={0}
                  aria-haspopup="dialog"
                  onClick={(e) => !(e.target as Element).closest('a,button') && onOpen(p.project)}
                  onKeyDown={(e) => onKey(e, p.project)}
                  aria-label={t('ptable.rowAriaPanel', { project: p.project, team: p.team, status: nested(projectStatusLabel(p.status)) })}
                >
                  <td>
                    <div className="prow__name">
                      <button
                        type="button"
                        className="prow__toggle"
                        aria-expanded={isOpen}
                        aria-label={t(isOpen ? 'ptable.collapse' : 'ptable.expand', { project: p.project })}
                        onClick={() => onToggle(p.project)}
                      >
                        <Icon name="chevron" size={14} className={isOpen ? undefined : 'rot-90'} />
                      </button>
                      <span>
                        <span className="prow__project">{p.project}</span>
                        <span className="prow__team">{t('team.name', { team: p.team })}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={p.status} severity={p.status === 'attention' ? displayState(p.lead) : null} />
                  </td>
                  <td>
                    <QualityCell p={p} />
                  </td>
                  <td>
                    <ExecutionCell p={p} />
                  </td>
                  <td>
                    <ConfidenceCell p={p} />
                  </td>
                  <td className="ta-r">
                    <span className="rate-cell">
                      <span className={`rate num${p.passRate === null ? ' rate--muted' : ''}`}>{formatRate(p.passRate)}</span>
                      <span className="rate-cell__note">
                        {p.current ? t('ptable.rateNote', { current: p.current, total: p.total, cases: p.cases }) : t('ptable.rateNone')}
                      </span>
                    </span>
                  </td>
                  <td className="ta-r">
                    {p.changePp === null ? (
                      <span className="delta delta--none">—</span>
                    ) : (
                      <span className="rate-cell">
                        <span className={`delta delta--${p.changePp <= -2 ? 'down-strong' : p.changePp <= -0.25 ? 'down' : p.changePp >= 0.25 ? 'up' : 'flat'}`}>
                          {formatSignedPp(p.changePp, 1)}
                        </span>
                        {p.downStreams > 0 && <span className="rate-cell__note">{t('ptable.down', { n: p.downStreams })}</span>}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="prow__glyphs" role="img" aria-label={p.ranked.map((s) => `${s.config.name}: ${t(stateLabel(displayState(s)))}`).join(sep())}>
                      {p.ranked.map((s) => (
                        <StateGlyph key={s.key} state={displayState(s)} size={11} />
                      ))}
                    </span>
                  </td>
                  <td className="ta-r">
                    <Icon name="chevron" size={14} className="prow__chev" />
                  </td>
                </tr>
                {isOpen &&
                  p.ranked.map((s) => (
                    <tr
                      key={s.key}
                      className={`psub psub--${displayState(s).toLowerCase()}`}
                      tabIndex={0}
                      onClick={() => navigate(streamHref(s.config.project, s.config.id))}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), navigate(streamHref(s.config.project, s.config.id)))}
                      aria-label={t('ptable.subAria', { stream: `${s.config.name} ${s.config.environment}`, state: nested(stateLabel(displayState(s))) })}
                    >
                      <td className="psub__name">
                        <span className="psub__stream">
                          {s.config.name} <span className="env">{s.config.environment}</span>
                        </span>
                      </td>
                      <td>
                        <StateLabel state={displayState(s)} />
                      </td>
                      <td colSpan={2}>
                        <LatestRun s={s} now={now} />
                      </td>
                      <td>
                        <FreshnessMeter s={s} />
                      </td>
                      <td className="ta-r">
                        <RateValue s={s} />
                      </td>
                      <td className="ta-r">
                        <Delta s={s} />
                      </td>
                      <td>
                        <Sparkline s={s} width={84} height={22} />
                      </td>
                      <td className="ta-r">
                        {s.latest && (
                          <ExternalLink
                            className="icon-link"
                            href={launchUrl(snapshot.rpBaseUrl, snapshot.rpVersion, s.config.project, s.latest.launchId)}
                            title={t('link.openRun', { id: s.latest.launchId })}
                          >
                            <span className="visually-hidden">{t('link.openRunShort', { id: s.latest.launchId })}</span>
                          </ExternalLink>
                        )}
                      </td>
                    </tr>
                  ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
