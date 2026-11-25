import { Fragment, useEffect, useState, type KeyboardEvent } from 'react';
import type { PortfolioSnapshot, StreamSnapshot } from '../domain/types';
import { compareStreams, displayState, headlineReason, isUsableForAggregate, stateLabel, triageCompare, worstState } from '../domain/portfolio';
import { coverageCaption } from './triage';
import { formatAgo, formatAgeShort, formatBusinessDate, formatDurationMinutes, formatFull, formatInt, formatRate, formatTime, formatWhen } from '../domain/format';
import { LOCALES, isAppLocale } from '../i18n/intl';
import { useI18n } from '../i18n/provider';
import { t } from '../i18n/t';
import { launchUrl, projectLaunchesUrl } from '../data/rpLinks';
import { navigate, streamHref, type Filters, type GroupBy } from '../state/route';
import { Delta, ExternalLink, FreshnessMeter, Icon, RunningDot, Sparkline, StateGlyph, StateLabel } from './primitives';

// ------------------------------------------------------------------ top bar

export function TopBar({
  snapshot,
  refreshing,
  onRefresh,
  theme,
  onToggleTheme,
  now,
}: {
  snapshot: PortfolioSnapshot | null;
  refreshing: boolean;
  onRefresh: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  now: Date;
}) {
  const v = snapshot?.viewer;
  const initials = v?.displayName.split(' ').map((p) => p[0]).join('') ?? '';
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <a className="brand" href="#/" aria-label={t('topbar.home')}>
          <svg className="brand__mark" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <rect x="0.5" y="0.5" width="21" height="21" rx="6" className="brand__tile" />
            <rect x="5" y="12" width="2.6" height="5" rx="1" className="brand__bar" />
            <rect x="9.7" y="8" width="2.6" height="9" rx="1" className="brand__bar" />
            <rect x="14.4" y="5" width="2.6" height="12" rx="1" className="brand__bar brand__bar--signal" />
          </svg>
          <span className="brand__name">{t('topbar.brand')}</span>
          <span className="brand__sep" aria-hidden="true">/</span>
          <span className="brand__host">ReportPortal</span>
        </a>
        <div className="topbar__right">
          {snapshot?.dataSource === 'demo' && (
            <span className="demo-badge" title={t('topbar.demoTitle')}>
              {t('topbar.demo')}
            </span>
          )}
          {snapshot && (
            <span className="snapshot-meta" title={t('topbar.snapshotTitle', { when: formatFull(snapshot.collectedAt), version: snapshot.rpVersion })}>
              <span className="snapshot-meta__dot" aria-hidden="true" />
              {t('topbar.snapshot')} <span className="num">{formatTime(snapshot.collectedAt)}</span>
              <span className="snapshot-meta__age">· {formatAgo(snapshot.collectedAt, now)}</span>
            </span>
          )}
          <LanguageSelect />
          <button
            type="button"
            className="icon-btn"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={refreshing ? t('topbar.refreshing') : t('topbar.refresh')}
            title={t('topbar.refresh')}
          >
            <Icon name="refresh" className={refreshing ? 'spin' : undefined} />
          </button>
          <button type="button" className="icon-btn" onClick={onToggleTheme} aria-label={theme === 'dark' ? t('topbar.themeToLight') : t('topbar.themeToDark')} title={t('topbar.theme')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {v && (
            <span className="avatar" title={t('topbar.viewer', { name: v.displayName, login: v.login })}>
              {initials}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

/**
 * Language selector: a native <select> (keyboard, screen reader and touch behaviour for free),
 * labelled with each language's own name so a reader can always find theirs.
 */
export function LanguageSelect() {
  const { locale, setLocale } = useI18n();
  return (
    <label className="lang" title={t('lang.label')}>
      <Icon name="globe" size={15} />
      <span className="visually-hidden">{t('lang.label')}</span>
      <select value={locale} onChange={(e) => isAppLocale(e.target.value) && setLocale(e.target.value)}>
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code} lang={l.htmlLang}>
            {l.label}
          </option>
        ))}
      </select>
      <Icon name="chevron" size={12} className="lang__chev" />
    </label>
  );
}

// ------------------------------------------------------------------ latest-run cell

/** Native ReportPortal launch status, rendered in the active language; the value itself is never translated. */
export const statusWord = (status: string) => t(`status.${status}`);

export function LatestRun({ s, now, showRunning = true }: { s: StreamSnapshot; now: Date; showRunning?: boolean }) {
  if (s.availability === 'unavailable') {
    const u = s.unavailable!;
    return (
      <div className="latest latest--unavailable">
        <div className="latest__main">
          <span className="hatch-pill">{t('latest.sourceUnavailable')}</span>
          <span className="latest__detail">HTTP {u.httpStatus} · {formatDurationMinutes((now.getTime() - u.since.getTime()) / 60000)}</span>
        </div>
        <div className="latest__meta">
          {s.latest
            ? t('latest.lastGood', { status: statusWord(s.latest.status), rate: formatRate(s.latest.passRate), ago: formatAgo(u.lastGoodAt, now) })
            : t('latest.noEarlierSnapshot')}
        </div>
      </div>
    );
  }
  if (!s.latest) {
    return (
      <div className="latest latest--missing">
        <div className="latest__main">
          <span className="hatch-pill">{t('latest.noQualified')}</span>
        </div>
        <div className="latest__meta">
          {s.excluded.length
            ? t('latest.excluded', { n: s.excluded.length, types: [...new Set(s.excluded.map((e) => e.runType ?? 'DEBUG'))].join(t('list.sep')) })
            : t('latest.noMatching')}
        </div>
      </div>
    );
  }
  const l = s.latest;
  const c = l.counts;
  const interrupted = l.status === 'INTERRUPTED' || l.status === 'STOPPED' || l.status === 'CANCELLED';
  const failedNoCases = l.status === 'FAILED' && c.failed === 0;
  return (
    <div className="latest">
      <div className="latest__main">
        <span className={`status-word status-word--${interrupted ? 'interrupted' : l.status === 'FAILED' ? (failedNoCases ? 'warn' : 'failed') : 'passed'}`}>
          {statusWord(l.status)}
        </span>
        <span className="latest__detail num">
          {interrupted
            ? t('latest.casesRan', { n: c.total })
            : failedNoCases
              ? t('latest.setupFailure')
              : c.failed
                ? t('latest.failedOf', { failed: c.failed, total: c.total })
                : c.skipped
                  ? t('latest.casesSkipped', { n: c.total, skipped: c.skipped })
                  : t('latest.cases', { n: c.total })}
        </span>
      </div>
      <div className="latest__meta">
        <span title={formatFull(l.finishedAt)}>{formatWhen(l.finishedAt, now)}</span>
        {l.businessDate && (
          <>
            {' '}
            <span title={t('latest.bdTitle')}>· {t('latest.bd', { date: formatBusinessDate(l.businessDate) })}</span>
          </>
        )}{' '}
        <span className="mono">· #{l.launchId}</span>
      </div>
      {showRunning && s.running && (
        <div className="latest__running">
          <RunningDot />
          {t('latest.running', { age: formatAgeShort((now.getTime() - s.running.startedAt.getTime()) / 60000) })} ·{' '}
          <span className="num">
            {formatInt(s.running.executed)}
            {s.running.expected ? ` / ~${formatInt(s.running.expected)}` : ''}
          </span>
        </div>
      )}
    </div>
  );
}

/** Pass rate is only shown for complete runs; partial and missing results never look like a score. */
export function RateValue({ s }: { s: StreamSnapshot }) {
  const l = s.latest;
  const caption = coverageCaption(s);
  let value;
  if (s.availability !== 'ok' || !l) value = <span className="rate rate--muted">—</span>;
  else if (l.status === 'INTERRUPTED' || l.status === 'STOPPED' || l.status === 'CANCELLED')
    value = (
      <span className="rate rate--partial" title={t('rate.partialTitle', { rate: formatRate(l.passRate), n: l.counts.total })}>
        {t('rate.partial')}
      </span>
    );
  else value = <span className={`rate num${caption ? ' rate--excluded' : ''}`}>{formatRate(l.passRate)}</span>;
  return (
    <span className="rate-cell">
      {value}
      {caption && <span className="rate-cell__note">{t(caption)}</span>}
    </span>
  );
}

// ------------------------------------------------------------------ matrix

interface Group {
  key: string;
  title: string;
  subtitle: string;
  project?: string;
  items: StreamSnapshot[];
}

function buildGroups(streams: StreamSnapshot[], group: GroupBy, sort: Filters['sort']): Group[] {
  const cmp = compareStreams(sort);
  if (group === 'none') return [{ key: 'all', title: '', subtitle: '', items: [...streams].sort(cmp) }];
  const map = new Map<string, StreamSnapshot[]>();
  for (const s of streams) {
    const k = group === 'project' ? s.config.project : s.config.team;
    map.set(k, [...(map.get(k) ?? []), s]);
  }
  const groups: Group[] = [...map.entries()].map(([k, items]) => ({
    key: k,
    title: k,
    subtitle:
      group === 'project'
        ? `${t('team.name', { team: items[0].config.team })} · ${t('count.streams', { n: items.length })}`
        : `${t('count.projects', { n: new Set(items.map((i) => i.config.project)).size })} · ${t('count.streams', { n: items.length })}`,
    project: group === 'project' ? k : undefined,
    items: [...items].sort(cmp),
  }));
  // Groups follow the chosen sort via their best-ranked stream; "Name" keeps them alphabetical.
  return groups.sort((a, b) =>
    sort === 'name'
      ? a.title.localeCompare(b.title)
      : sort === 'priority'
        ? triageCompare(a.items[0], b.items[0]) || a.title.localeCompare(b.title)
        : cmp(a.items[0], b.items[0]) || a.title.localeCompare(b.title),
  );
}

function groupRate(items: StreamSnapshot[]): number | null {
  const u = items.filter(isUsableForAggregate);
  const t = u.reduce((n, s) => n + s.latest!.counts.total, 0);
  return t ? u.reduce((n, s) => n + s.latest!.counts.passed, 0) / t : null;
}

function openStream(s: StreamSnapshot) {
  navigate(streamHref(s.config.project, s.config.id));
}

function onRowKey(e: KeyboardEvent, s: StreamSnapshot) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    openStream(s);
  }
}

export function PortfolioMatrix({
  streams,
  group,
  sort,
  now,
  snapshot,
  compact,
  onClearFilters,
}: {
  streams: StreamSnapshot[];
  group: GroupBy;
  sort: Filters['sort'];
  now: Date;
  snapshot: PortfolioSnapshot;
  compact: boolean;
  onClearFilters: () => void;
}) {
  const groups = buildGroups(streams, group, sort);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  useEffect(() => setCollapsed(new Set()), [group]);
  const toggle = (k: string) =>
    setCollapsed((c) => {
      const n = new Set(c);
      n.has(k) ? n.delete(k) : n.add(k);
      return n;
    });

  if (streams.length === 0) {
    return (
      <div className="matrix-empty">
        <p>{t('matrix.empty')}</p>
        <button type="button" className="btn" onClick={onClearFilters}>
          {t('filter.clearFilters')}
        </button>
      </div>
    );
  }

  const link = (s: StreamSnapshot) =>
    s.latest ? launchUrl(snapshot.rpBaseUrl, snapshot.rpVersion, s.config.project, s.latest.launchId) : projectLaunchesUrl(snapshot.rpBaseUrl, snapshot.rpVersion, s.config.project);

  if (compact) {
    return (
      <div className="cards">
        {groups.map((g) => (
          <section key={g.key} className="cards__group">
            {g.title && (
              <header className="cards__group-head">
                <StateGlyph state={worstState(g.items)} />
                <h3>{g.title}</h3>
                <span>{g.subtitle}</span>
              </header>
            )}
            <ul>
              {g.items.map((s) => (
                <li key={s.key}>
                  <div
                    className={`scard scard--${displayState(s).toLowerCase()}`}
                    role="link"
                    tabIndex={0}
                    onClick={() => openStream(s)}
                    onKeyDown={(e) => onRowKey(e, s)}
                    aria-label={`${s.config.project} ${s.config.name} ${s.config.environment}: ${t(stateLabel(displayState(s)))}`}
                  >
                    <div className="scard__top">
                      <StateLabel state={displayState(s)} />
                      <span className="scard__rate">
                        <RateValue s={s} />
                      </span>
                    </div>
                    <div className="scard__name">
                      {group !== 'project' && <span className="scard__project">{s.config.project}</span>}
                      {s.config.name} <span className="env">{s.config.environment}</span>
                    </div>
                    <LatestRun s={s} now={now} />
                    <div className="scard__foot">
                      <Delta s={s} />
                      <Sparkline s={s} width={84} height={22} />
                      <FreshnessMeter s={s} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="matrix-wrap">
      <table className="matrix">
        <caption className="visually-hidden">{t('matrix.caption')}</caption>
        <colgroup>
          <col className="c-state" />
          <col className="c-stream" />
          <col className="c-latest" />
          <col className="c-rate" />
          <col className="c-delta" />
          <col className="c-spark" />
          <col className="c-fresh" />
          <col className="c-link" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{t('col.state')}</th>
            <th scope="col">{t('col.stream')}</th>
            <th scope="col" title={t('col.latestTitle')}>{t('col.latest')}</th>
            <th scope="col" className="ta-r">{t('col.passRate')}</th>
            <th scope="col" className="ta-r" title={t('col.changeTitle')}>{t('col.change')}</th>
            <th scope="col">{t('col.last12')}</th>
            <th scope="col">{t('col.freshness')}</th>
            <th scope="col"><span className="visually-hidden">{t('link.openInRp')}</span></th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            const isCollapsed = collapsed.has(g.key);
            const ws = worstState(g.items);
            return (
              <Fragment key={g.key}>
                {g.title && (
                  <tr className="grow">
                    <th colSpan={8} scope="rowgroup">
                      <div className="grow__inner">
                        <button type="button" className="grow__toggle" aria-expanded={!isCollapsed} onClick={() => toggle(g.key)}>
                          <Icon name="chevron" size={14} className={isCollapsed ? 'rot-90' : undefined} />
                          <span className="grow__title">{g.title}</span>
                        </button>
                        <span className="grow__sub">{g.subtitle}</span>
                        <span className="grow__dots" role="img" aria-label={t('matrix.states', { list: g.items.map((i) => t(stateLabel(displayState(i)))).join(t('list.sep')) })}>
                          {g.items.map((i) => (
                            <StateGlyph key={i.key} state={displayState(i)} size={9} />
                          ))}
                        </span>
                        <span className="grow__spacer" />
                        {ws !== 'Healthy' && <span className={`grow__worst tone-${ws.toLowerCase()}`}>{t(stateLabel(ws))}</span>}
                        <span
                          className={`grow__rate num${groupRate(g.items) === null ? ' is-empty' : ''}`}
                          title={t('matrix.groupRateTitle')}
                        >
                          {formatRate(groupRate(g.items))}
                        </span>
                        {g.project && (
                          <ExternalLink
                            className="grow__link"
                            href={projectLaunchesUrl(snapshot.rpBaseUrl, snapshot.rpVersion, g.project)}
                            title={t('link.allLaunchesOf', { project: g.project })}
                          >
                            <span className="visually-hidden">{t('link.launches')}</span>
                          </ExternalLink>
                        )}
                      </div>
                    </th>
                  </tr>
                )}
                {!isCollapsed &&
                  g.items.map((s) => (
                    <tr
                      key={s.key}
                      className={`srow srow--${displayState(s).toLowerCase()}`}
                      tabIndex={0}
                      onClick={() => openStream(s)}
                      onKeyDown={(e) => onRowKey(e, s)}
                      aria-label={`${s.config.project} ${s.config.name} ${s.config.environment}: ${t(stateLabel(displayState(s)))}. ${t(headlineReason(s))}`}
                    >
                      <td className="srow__state">
                        <StateLabel state={displayState(s)} />
                      </td>
                      <td className="srow__stream">
                        {group !== 'project' && <span className="srow__project">{s.config.project}</span>}
                        <span className="srow__name">
                          {s.config.name} <span className="env">{s.config.environment}</span>
                        </span>
                        <span className="srow__reason" title={t(headlineReason(s))}>
                          {t(headlineReason(s))}
                        </span>
                      </td>
                      <td>
                        <LatestRun s={s} now={now} />
                      </td>
                      <td className="ta-r">
                        <RateValue s={s} />
                      </td>
                      <td className="ta-r">
                        <Delta s={s} />
                      </td>
                      <td>
                        <Sparkline s={s} />
                      </td>
                      <td>
                        <FreshnessMeter s={s} />
                      </td>
                      <td className="srow__link">
                        <ExternalLink
                          className="icon-link"
                          href={link(s)}
                          title={s.latest ? t('link.openLaunch', { id: s.latest.launchId }) : t('link.openProjectLaunches', { project: s.config.project })}
                        >
                          <span className="visually-hidden">{t('link.openInRp')}</span>
                        </ExternalLink>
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
