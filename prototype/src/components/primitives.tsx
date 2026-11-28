import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { FreshnessState, StreamSnapshot } from '../domain/types';
import { stateDescription, stateLabel, type DisplayState } from '../domain/portfolio';
import { formatAgeShort, formatPpNumber, formatRate } from '../domain/format';
import { dur } from '../domain/messages';
import { t } from '../i18n/t';
import { isCompletedQualified, isIncompleteExecution } from './triage';

// ------------------------------------------------------------------ icons

type IconName =
  | 'external'
  | 'refresh'
  | 'sun'
  | 'moon'
  | 'search'
  | 'chevron'
  | 'close'
  | 'back'
  | 'filter'
  | 'check'
  | 'info'
  | 'globe'
  | 'clock'
  | 'scope';

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  const p = { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, className };
  switch (name) {
    case 'external':
      return <svg {...p}><path d="M5.5 10.5 11.5 4.5M6 4.5h5.5V10" /></svg>;
    case 'refresh':
      return <svg {...p}><path d="M13 8a5 5 0 1 1-1.6-3.7" /><path d="M13 2.5V5h-2.5" /></svg>;
    case 'sun':
      return <svg {...p}><circle cx="8" cy="8" r="2.75" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" /></svg>;
    case 'moon':
      return <svg {...p}><path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5Z" /></svg>;
    case 'search':
      return <svg {...p}><circle cx="7" cy="7" r="4.25" /><path d="m10.25 10.25 3.25 3.25" /></svg>;
    case 'chevron':
      return <svg {...p}><path d="m4.5 6 3.5 3.5L11.5 6" /></svg>;
    case 'close':
      return <svg {...p}><path d="m4.5 4.5 7 7M11.5 4.5l-7 7" /></svg>;
    case 'back':
      return <svg {...p}><path d="M9.5 3.5 5 8l4.5 4.5" /></svg>;
    case 'filter':
      return <svg {...p}><path d="M2.5 4h11M4.5 8h7M6.5 12h3" /></svg>;
    case 'check':
      return <svg {...p}><path d="m3.5 8.5 3 3 6-7" /></svg>;
    case 'info':
      return <svg {...p}><circle cx="8" cy="8" r="6" /><path d="M8 7.25v3.5M8 5.1v.01" /></svg>;
    case 'globe':
      return <svg {...p}><circle cx="8" cy="8" r="6" /><path d="M2 8h12M8 2c1.7 1.7 2.5 3.7 2.5 6S9.7 12.3 8 14M8 2C6.3 3.7 5.5 5.7 5.5 8s.8 4.3 2.5 6" /></svg>;
    case 'clock':
      return <svg {...p}><circle cx="8" cy="8" r="5.5" /><path d="M8 4.8V8l2.2 1.3" /></svg>;
    case 'scope':
      return <svg {...p}><path d="M2.5 3h11v3.4h-11zm0 6.6h4.6V13H2.5zm7.3 0h3.7V13H9.8z" /></svg>;
  }
}

// ------------------------------------------------------------------ state glyph

/** Shape + colour + word: state never relies on colour alone. */
export function StateGlyph({ state, size = 12, running = false }: { state: DisplayState; size?: number; running?: boolean }) {
  const cls = `glyph glyph--${state.toLowerCase()}`;
  const s = size;
  let shape: ReactNode;
  switch (state) {
    case 'Critical':
      shape = <path d={`M${s / 2} 0.75 L${s - 0.75} ${s / 2} L${s / 2} ${s - 0.75} L0.75 ${s / 2} Z`} fill="currentColor" />;
      break;
    case 'Attention':
      shape = <path d={`M${s / 2} 1 L${s - 0.5} ${s - 1.25} L0.5 ${s - 1.25} Z`} fill="currentColor" />;
      break;
    case 'Stale':
      shape = (
        <>
          <circle cx={s / 2} cy={s / 2} r={s / 2 - 1} fill="none" stroke="currentColor" strokeWidth={1.5} />
          <path d={`M${s / 2} ${s * 0.28} V${s / 2} L${s * 0.68} ${s * 0.62}`} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" />
        </>
      );
      break;
    case 'NoResult':
      shape = <circle cx={s / 2} cy={s / 2} r={s / 2 - 1} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="2.2 1.8" />;
      break;
    case 'Unavailable':
      // A slashed circle: the source exists but is not answering.
      shape = (
        <>
          <circle cx={s / 2} cy={s / 2} r={s / 2 - 1} fill="none" stroke="currentColor" strokeWidth={1.5} />
          <path d={`M${s * 0.24} ${s * 0.76} L${s * 0.76} ${s * 0.24}`} stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
        </>
      );
      break;
    default:
      shape = <circle cx={s / 2} cy={s / 2} r={s * 0.3} fill="currentColor" />;
  }
  return (
    <svg className={cls + (running ? ' glyph--with-running' : '')} width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true">
      {shape}
    </svg>
  );
}

export function StateLabel({ state, compact = false }: { state: DisplayState; compact?: boolean }) {
  return (
    <span className={`state-label state-label--${state.toLowerCase()}`} title={t(stateDescription(state))}>
      <StateGlyph state={state} />
      <span className={compact ? 'visually-hidden-sm' : undefined}>{t(stateLabel(state))}</span>
    </span>
  );
}

export function RunningDot({ label }: { label?: string }) {
  return (
    <span className="running-dot" role="img" aria-label={label ?? t('running.inProgress')}>
      <span className="running-dot__core" />
    </span>
  );
}

// ------------------------------------------------------------------ delta

export function deltaTone(pp: number | null, dropPp = 2): 'down-strong' | 'down' | 'flat' | 'up' | 'none' {
  if (pp === null) return 'none';
  if (pp <= -dropPp) return 'down-strong';
  if (pp <= -0.25) return 'down';
  if (pp >= 0.25) return 'up';
  return 'flat';
}

export function Delta({ s, size = 'md', showLastGood = false }: { s: StreamSnapshot; size?: 'md' | 'lg'; showLastGood?: boolean }) {
  // The overview never shows last-good numbers as current; the detail page shows them inside a desaturated panel.
  if (s.availability === 'unavailable' && !showLastGood) return <span className="delta delta--none">—</span>;
  if (s.changePp === null) {
    const why = s.latest && s.previous === null ? t('delta.noBaseline') : s.latest ? t('delta.noTrend') : '—';
    const reason = s.health.reasons.find((r) => r.msg.id === 'reason.noBaseline' || r.msg.id === 'reason.noTrend');
    return (
      <span className="delta delta--none" title={reason ? t(reason.msg) : undefined}>
        {why}
      </span>
    );
  }
  const tone = deltaTone(s.changePp, s.config.attentionDropPp);
  const arrow = tone === 'up' ? '▲' : tone === 'down' || tone === 'down-strong' ? '▼' : '';
  const low = s.changeConfidence === 'low';
  const title = low
    ? t('delta.approxTitle', { from: s.previous?.counts.total ?? 0, to: s.latest?.counts.total ?? 0 })
    : t('delta.vsPrevious', { id: s.previous?.launchId ?? '' });
  return (
    <span className={`delta delta--${tone} delta--${size}${low ? ' delta--low' : ''}`} title={title}>
      {arrow && <span className="delta__arrow" aria-hidden="true">{arrow}</span>}
      <span className="num">{low ? '≈' : ''}{formatPpNumber(s.changePp, size === 'lg' ? 2 : 1)}</span>
      <span className="delta__unit">{t('unit.pp')}</span>
    </span>
  );
}

// ------------------------------------------------------------------ sparkline

export function Sparkline({ s, width = 92, height = 26 }: { s: StreamSnapshot; width?: number; height?: number }) {
  const runs = s.history.slice(0, 12).reverse();
  if (runs.length < 2) {
    return (
      <svg width={width} height={height} className="spark spark--empty" role="img" aria-label={t('spark.notEnough')}>
        <line x1={2} x2={width - 2} y1={height / 2} y2={height / 2} className="spark__none" />
      </svg>
    );
  }
  const threshold = s.config.criticalPassRate;
  // One shared scale (85-100 %) for every row so sparklines are comparable down the matrix.
  const lo = SPARK_FLOOR;
  const pad = 3;
  const x = (i: number) => pad + (i * (width - pad * 2)) / (runs.length - 1);
  const y = (v: number) => pad + (1 - (Math.max(v, lo) - lo) / (1 - lo)) * (height - pad * 2);
  // DI-03: connect only completed qualified runs (PASSED/FAILED with total > 0) in the trend polyline.
  const completedIdx = runs
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => isCompletedQualified(r));
  const d = completedIdx
    .map(({ r, i }, idx) => `${idx ? 'L' : 'M'}${x(i).toFixed(1)},${y(r.passRate!).toFixed(1)}`)
    .join(' ');
  const muted = s.availability === 'unavailable' || s.freshness.state === 'stale';
  const label = t('spark.label', {
    n: runs.length,
    rates: runs.map((r) => (isIncompleteExecution(r) ? t('rate.partial') : formatRate(r.passRate))).join(t('list.sep')),
  });
  return (
    <svg width={width} height={height} className={`spark${muted ? ' spark--muted' : ''}`} role="img" aria-label={label}>
      <title>{label}</title>
      {threshold > lo && <line x1={pad} x2={width - pad} y1={y(threshold)} y2={y(threshold)} className="spark__threshold" />}
      {d && <path d={d} className="spark__line" />}
      {runs.map((r, i) => {
        const last = i === runs.length - 1;
        const incomplete = isIncompleteExecution(r);
        const bad = r.status === 'FAILED' || incomplete;
        if (!bad && !last) return null;
        if (incomplete) {
          const cy = r.passRate !== null ? y(r.passRate) : height - pad - 1;
          return (
            <circle
              key={r.launchId}
              cx={x(i)}
              cy={cy}
              r={last ? 2.8 : 2.1}
              className="spark__pt spark__pt--interrupted"
            />
          );
        }
        const rateVal = r.passRate ?? 0;
        const cls = bad ? (r.counts.failed ? 'spark__pt spark__pt--fail' : 'spark__pt spark__pt--warn') : 'spark__pt spark__pt--last';
        if (rateVal < lo) {
          const cx = x(i);
          const by = height - pad + 0.5;
          return <path key={r.launchId} d={`M${cx - 3},${by - 3.5} L${cx + 3},${by - 3.5} L${cx},${by + 1} Z`} className="spark__clamped" />;
        }
        return <circle key={r.launchId} cx={x(i)} cy={y(rateVal)} r={last ? 2.6 : 1.9} className={cls + (last && bad ? ' spark__pt--last-bad' : '')} />;
      })}
    </svg>
  );
}

/** Shared sparkline floor; values below are pinned to the bottom edge and flagged. */
export const SPARK_FLOOR = 0.85;

// ------------------------------------------------------------------ freshness


export function FreshnessMeter({ s }: { s: StreamSnapshot }) {
  const f = s.freshness;
  if (s.availability === 'unavailable') {
    return (
      <span className="fresh fresh--unavailable" title={t('fresh.unavailableTitle')}>
        <span className="fresh__label">{t('fresh.unavailable')}</span>
        <span className="fresh__track fresh__track--hatched" />
      </span>
    );
  }
  if (f.state === 'missing' || f.ageMinutes === null) {
    return (
      <span className="fresh fresh--missing" title={t('fresh.expectedTitle', { cadence: dur(f.expectedWithinMinutes) })}>
        <span className="fresh__label">{t('fresh.missing')}</span>
        <span className="fresh__track fresh__track--hatched" />
      </span>
    );
  }
  const cap = 2; // show up to 2× cadence on the track
  const ratio = Math.min(f.ageMinutes / f.expectedWithinMinutes, cap);
  const graceRatio = Math.min((f.expectedWithinMinutes + f.graceMinutes) / f.expectedWithinMinutes, cap);
  return (
    <span
      className={`fresh fresh--${f.state}`}
      title={t('fresh.title', { age: dur(f.ageMinutes), cadence: dur(f.expectedWithinMinutes), grace: dur(f.graceMinutes) })}
    >
      <span className="fresh__label">
        {t(`fresh.${f.state as FreshnessState}`)} <span className="fresh__age num">{formatAgeShort(f.ageMinutes)}</span>
      </span>
      <span className="fresh__track" aria-hidden="true">
        <span className="fresh__fill" style={{ width: `${(ratio / cap) * 100}%` }} />
        <span className="fresh__tick" style={{ left: `${(1 / cap) * 100}%` }} />
        <span className="fresh__tick fresh__tick--grace" style={{ left: `${(graceRatio / cap) * 100}%` }} />
      </span>
    </span>
  );
}

// ------------------------------------------------------------------ filter menu

export interface Option {
  value: string;
  label: string;
  count: number;
  hint?: string;
}

export function FilterMenu({
  label,
  options,
  selected,
  onChange,
  variant = 'default',
  align = 'right',
}: {
  label: string;
  options: Option[];
  selected: string[];
  onChange: (v: string[]) => void;
  variant?: 'default' | 'scope';
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const toggle = (v: string) => onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  return (
    <div className={`fmenu${variant === 'scope' ? ' fmenu--scope' : ''}`} ref={ref}>
      <button
        ref={btnRef}
        type="button"
        className={`fmenu__btn${selected.length ? ' is-active' : ''}${open ? ' is-open' : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        aria-label={t('filter.menuAria', { label })}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{label}</span>
        {selected.length > 0 && <span className="fmenu__count-badge num">· {selected.length}</span>}
        <Icon name="chevron" size={variant === 'scope' ? 12 : 14} />
      </button>
      {open && (
        <div className={`fmenu__pop fmenu__pop--${align}`} id={id} role="group" aria-label={t('filter.menuAria', { label })}>
          {options.map((o) => (
            <label key={o.value} className={`fmenu__opt${o.count === 0 && !selected.includes(o.value) ? ' is-empty' : ''}`}>
              <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} />
              <span className="fmenu__check" aria-hidden="true"><Icon name="check" size={12} /></span>
              <span className="fmenu__text">
                {o.label}
                {o.hint && <span className="fmenu__hint">{o.hint}</span>}
              </span>
              <span className="fmenu__count num">{o.count}</span>
            </label>
          ))}
          <div className="fmenu__foot">
            <button type="button" className="link-btn" disabled={!selected.length} onClick={() => onChange([])}>
              {t('filter.clear')}
            </button>
            <button type="button" className="link-btn" onClick={() => setOpen(false)}>
              {t('filter.done')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'is-on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ExternalLink({ href, children, className, title }: { href: string; children: ReactNode; className?: string; title?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} title={title} onClick={(e) => e.stopPropagation()}>
      {children}
      <Icon name="external" size={13} className="ext-icon" />
      <span className="visually-hidden"> {t('link.opensRp')}</span>
    </a>
  );
}
