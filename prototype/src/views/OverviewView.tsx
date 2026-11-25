import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FreshnessState, PortfolioSnapshot, StreamSnapshot } from '../domain/types';
import {
  DISPLAY_STATES,
  applyFilters,
  coverageShort,
  stateDescription,
  stateLabel,
  summarize,
  type CoverageBucket,
  type DisplayState,
} from '../domain/portfolio';
import {
  compareProjects,
  countProjects,
  projectStatusDescription,
  projectStatusLabel,
  signalCounts,
  summarizeProjects,
  type ProjectSort,
  type ProjectStatus,
} from '../domain/projects';
import { formatWhen } from '../domain/format';
import { t } from '../i18n/t';
import { activeFilterCount, EMPTY_FILTERS, filtersToHash, navigate, useMediaQuery, type Filters } from '../state/route';
import { PortfolioMatrix } from '../components/overview';
import { ExecutiveSummary, ManagementAttention, ProjectTable, isCrossFilterActive, type CrossFilter } from '../components/portfolio';
import { ProjectPanel } from '../components/ProjectPanel';
import { FilterMenu, Icon, Segmented, StateGlyph, type Option } from '../components/primitives';

const CHIP_PREFIX = { team: 'filter.team', project: 'filter.project', env: 'filter.env', stream: 'filter.stream', freshness: 'filter.freshness' } as const;
const freshnessLabel = (f: string) => t(`filter.freshness.${f as FreshnessState}`);
const PROJECT_SORTS: ProjectSort[] = ['priority', 'name', 'passrate', 'change', 'coverage'];
const STREAM_SORTS: Filters['sort'][] = ['priority', 'change', 'passrate', 'age', 'name'];
const PROJECT_STATUSES: ProjectStatus[] = ['attention', 'gaps', 'ontrack'];
/** Filters that narrow only the table; the summary and attention list always show the whole scope (D6). */
const TABLE_ONLY: (keyof Filters)[] = ['health', 'coverage', 'sig', 'pstatus'];

function optionsFor(all: StreamSnapshot[], scoped: StreamSnapshot[], key: (s: StreamSnapshot) => string, label?: (v: string) => string): Option[] {
  const values = [...new Set(all.map(key))].sort();
  return values.map((v) => ({ value: v, label: label ? label(v) : v, count: scoped.filter((s) => key(s) === v).length }));
}

export function OverviewView({ snapshot, filters, now }: { snapshot: PortfolioSnapshot; filters: Filters; now: Date }) {
  const all = snapshot.streams;
  const compact = useMediaQuery('(max-width: 900px)');
  const toolbarRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const expanded = useMemo(() => new Set(filters.open), [filters.open]);

  useLayoutEffect(() => {
    const el = toolbarRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--toolbar-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact, filters.view]);

  const set = (patch: Partial<Filters>) => navigate(filtersToHash({ ...filters, ...patch }), true);
  const clearAll = () =>
    navigate(
      filtersToHash({ ...EMPTY_FILTERS, group: filters.group, sort: filters.sort, view: filters.view, psort: filters.psort, open: filters.open, panel: filters.panel }),
      true,
    );
  const scrollToTable = () =>
    window.setTimeout(() => {
      tableRef.current?.scrollIntoView({ block: 'start' });
      tableRef.current?.focus({ preventScroll: true });
    }, 30);

  const scope = useMemo(() => applyFilters(all, filters, TABLE_ONLY), [all, filters]);
  const summary = useMemo(() => summarize(scope), [scope]);
  const projects = useMemo(() => summarizeProjects(scope, now), [scope, now]);
  const counts = useMemo(() => countProjects(projects), [projects]);
  const signals = useMemo(() => signalCounts(scope), [scope]);
  const visibleStreams = useMemo(() => applyFilters(all, filters), [all, filters]);
  const visibleProjects = useMemo(() => {
    const list = filters.pstatus.length ? projects.filter((p) => filters.pstatus.includes(p.status)) : projects;
    return filters.psort === 'priority' ? list : [...list].sort(compareProjects(filters.psort));
  }, [projects, filters.pstatus, filters.psort]);
  const inTable = useMemo(
    () => new Set(filters.view === 'projects' ? visibleProjects.map((p) => p.project) : visibleStreams.map((s) => s.config.project)),
    [filters.view, visibleProjects, visibleStreams],
  );

  const toggleHealth = (s: DisplayState) =>
    set({ health: filters.health.includes(s) ? filters.health.filter((x) => x !== s) : [...filters.health, s] });
  const togglePstatus = (s: ProjectStatus) =>
    set({ pstatus: filters.pstatus.includes(s) ? filters.pstatus.filter((x) => x !== s) : [...filters.pstatus, s] });
  const showExclusion = (b: CoverageBucket) => {
    const on = filters.coverage.includes(b);
    set({ coverage: on ? filters.coverage.filter((x) => x !== b) : [...filters.coverage, b], view: 'streams', pstatus: [] });
    if (!on) scrollToTable();
  };
  const toggleProject = (project: string) =>
    set({ open: filters.open.includes(project) ? filters.open.filter((x) => x !== project) : [...filters.open, project] });

  /** Summary metrics filter the list that holds what they count: projects for project counts, streams for stream counts. */
  const crossFilter = (c: CrossFilter) => {
    const on = isCrossFilterActive(filters, c);
    const cleared = { health: [], coverage: [], sig: [], pstatus: [] };
    if (c.kind === 'pstatus') set({ ...cleared, view: 'projects', pstatus: on ? [] : c.values });
    else if (c.kind === 'sig') set({ ...cleared, view: 'streams', sig: on ? [] : c.values });
    else set({ ...cleared, view: 'streams', coverage: on ? [] : c.values });
    if (!on) scrollToTable();
  };

  // ---- contextual detail panel (URL `panel`): pushed beside the portfolio at >=1400px, non-modal overlay 1100–1399px, modal sheet <1100px
  const wide = useMediaQuery('(min-width: 1100px)');
  const push = useMediaQuery('(min-width: 1400px)');
  const panelProject = filters.panel ? projects.find((p) => p.project === filters.panel) ?? null : null;
  const returnFocus = useRef<HTMLElement | null>(null);
  const openPanel = (project: string) => {
    // Remember the control that opened (or switched) the panel, so closing returns focus there.
    const active = document.activeElement;
    if (active instanceof HTMLElement && !active.closest('.cx')) returnFocus.current = active;
    if (filters.panel === project) closePanel();
    else set({ panel: project });
  };
  const closePanel = () => {
    const project = filters.panel;
    set({ panel: '' });
    window.setTimeout(() => {
      const back = returnFocus.current;
      const usable = back && document.contains(back) && back.matches('button, a[href], tr[tabindex], [tabindex="0"]');
      const target = usable ? back : (document.getElementById(`mrow-${project}`) ?? document.getElementById(`project-${project}`));
      target?.focus();
      returnFocus.current = null;
    }, 0);
  };
  const closePanelRef = useRef(closePanel);
  closePanelRef.current = closePanel;
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('cx-open', !!panelProject);
    html.classList.toggle('cx-push', !!panelProject && push);
    html.classList.toggle('cx-modal', !!panelProject && !wide);
    return () => html.classList.remove('cx-open', 'cx-push', 'cx-modal');
  }, [panelProject, push, wide]);
  useEffect(() => {
    if (!panelProject) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const el = e.target instanceof Element ? e.target : null;
      // Escape first closes an open filter menu, and is left to text fields outside the panel.
      if (el?.closest('.fmenu') || (el && !el.closest('.cx') && /input|textarea|select/i.test(el.tagName))) return;
      e.preventDefault();
      closePanelRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [panelProject]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (e.key === '/' && !/input|textarea|select/i.test(t?.tagName ?? '')) {
        e.preventDefault();
        if (compact) setSheetOpen(true);
        window.setTimeout(() => (document.querySelector('.search input') as HTMLInputElement | null)?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compact]);

  const sep = t('list.sep');
  const scopeParts = [
    filters.team.length ? t('team.name', { team: filters.team.join(sep) }) : null,
    filters.project.length ? (filters.project.length === 1 ? filters.project[0] : t('count.projects', { n: filters.project.length })) : null,
    filters.env.length ? filters.env.join(sep) : null,
    filters.stream.length ? filters.stream.join(sep) : null,
    filters.freshness.length ? filters.freshness.map(freshnessLabel).join(sep) : null,
    filters.q ? t('filter.query', { q: filters.q }) : null,
  ].filter(Boolean) as string[];
  const scopeLabel = scopeParts.length ? t('scope.filtered', { parts: scopeParts.join(' · ') }) : t('scope.portfolio');
  const tableOnlyActive = filters.health.length + filters.coverage.length + filters.sig.length + filters.pstatus.length > 0;
  const nActive = activeFilterCount(filters);
  const department = snapshot.viewer.department;

  const menus = (
    <>
      <FilterMenu label={t('filter.team')} options={optionsFor(all, applyFilters(all, filters, ['team', ...TABLE_ONLY]), (s) => s.config.team)} selected={filters.team} onChange={(v) => set({ team: v })} />
      <FilterMenu label={t('filter.project')} options={optionsFor(all, applyFilters(all, filters, ['project', ...TABLE_ONLY]), (s) => s.config.project)} selected={filters.project} onChange={(v) => set({ project: v })} />
      <FilterMenu label={t('filter.env')} options={optionsFor(all, applyFilters(all, filters, ['env', ...TABLE_ONLY]), (s) => s.config.environment)} selected={filters.env} onChange={(v) => set({ env: v })} />
      <FilterMenu label={t('filter.stream')} options={optionsFor(all, applyFilters(all, filters, ['stream', ...TABLE_ONLY]), (s) => s.config.name)} selected={filters.stream} onChange={(v) => set({ stream: v })} />
      <FilterMenu
        label={t('filter.freshness')}
        options={optionsFor(all, applyFilters(all, filters, ['freshness', ...TABLE_ONLY]), (s) => (s.availability === 'unavailable' ? 'missing' : s.freshness.state), freshnessLabel)}
        selected={filters.freshness}
        onChange={(v) => set({ freshness: v as FreshnessState[] })}
      />
    </>
  );

  const search = (
    <label className="search">
      <Icon name="search" size={15} />
      <span className="visually-hidden">{t('search.label')}</span>
      <input type="search" placeholder={t('search.placeholder')} value={filters.q} onChange={(e) => set({ q: e.target.value })} />
      {!filters.q && !compact && <kbd aria-hidden="true">/</kbd>}
    </label>
  );

  const stateChips = (
    <div className="state-chips" role="group" aria-label={t('chips.stateAria')}>
      <span className="state-chips__label">{t('col.state')}</span>
      {DISPLAY_STATES.map((s) => (
        <button
          key={s}
          type="button"
          className={`hchip hchip--${s.toLowerCase()}${filters.health.includes(s) ? ' is-on' : ''}`}
          aria-pressed={filters.health.includes(s)}
          disabled={summary.byState[s] === 0 && !filters.health.includes(s)}
          onClick={() => toggleHealth(s)}
          title={t(stateDescription(s))}
        >
          <StateGlyph state={s} />
          <span>{t(stateLabel(s))}</span>
          <span className="hchip__n num">{summary.byState[s]}</span>
        </button>
      ))}
    </div>
  );

  const statusChips = (
    <div className="state-chips" role="group" aria-label={t('chips.statusAria')}>
      <span className="state-chips__label">{t('ptable.col.status')}</span>
      {PROJECT_STATUSES.map((s) => (
        <button
          key={s}
          type="button"
          className={`hchip pchip pchip--${s}${filters.pstatus.includes(s) ? ' is-on' : ''}`}
          aria-pressed={filters.pstatus.includes(s)}
          disabled={counts.byStatus[s] === 0 && !filters.pstatus.includes(s)}
          onClick={() => togglePstatus(s)}
          title={t(projectStatusDescription(s))}
        >
          <i className={`pdot pdot--${s}`} aria-hidden="true" />
          <span>{t(projectStatusLabel(s))}</span>
          <span className="hchip__n num">{counts.byStatus[s]}</span>
        </button>
      ))}
    </div>
  );

  const activeChips = nActive > 0 && (
    <div className="toolbar__active">
      {filters.pstatus.map((h) => (
        <button key={h} type="button" className="chip" onClick={() => togglePstatus(h)}>
          {t('chip.status', { value: t(projectStatusLabel(h)) })} <Icon name="close" size={12} />
        </button>
      ))}
      {filters.health.map((h) => (
        <button key={h} type="button" className="chip" onClick={() => toggleHealth(h)}>
          {t('chip.state', { value: t(stateLabel(h)) })} <Icon name="close" size={12} />
        </button>
      ))}
      {filters.sig.map((v) => (
        <button key={`sig:${v}`} type="button" className="chip" onClick={() => set({ sig: filters.sig.filter((x) => x !== v) })}>
          {t('chip.signal', { value: t(`sigfilter.${v}`) })} <Icon name="close" size={12} />
        </button>
      ))}
      {filters.coverage.map((c) => (
        <button key={c} type="button" className="chip" onClick={() => showExclusion(c)}>
          {t('chip.notCounted', { value: t(coverageShort(c)) })} <Icon name="close" size={12} />
        </button>
      ))}
      {(['team', 'project', 'env', 'stream', 'freshness'] as const).flatMap((k) =>
        filters[k].map((v) => (
          <button key={`${k}:${v}`} type="button" className="chip" onClick={() => set({ [k]: filters[k].filter((x) => x !== v) } as Partial<Filters>)}>
            {t('chip.generic', { prefix: t(CHIP_PREFIX[k]), value: k === 'freshness' ? freshnessLabel(v) : v })} <Icon name="close" size={12} />
          </button>
        )),
      )}
      {filters.q && (
        <button type="button" className="chip" onClick={() => set({ q: '' })}>
          {t('filter.query', { q: filters.q })} <Icon name="close" size={12} />
        </button>
      )}
      <button type="button" className="link-btn" onClick={clearAll}>
        {t('filter.clearAll')}
      </button>
    </div>
  );

  const viewSwitch = (
    <Segmented
      label={t('view.aria')}
      value={filters.view}
      // Each view has its own table-only filters; switching clears the other view's so none stay hidden.
      onChange={(v) => set(v === 'streams' ? { view: v, pstatus: [] } : { view: v, health: [], coverage: [], sig: [] })}
      options={[
        { value: 'projects', label: t('view.projects', { n: projects.length }) },
        { value: 'streams', label: t('view.streams', { n: scope.length }) },
      ]}
    />
  );

  const resultLine =
    filters.view === 'projects'
      ? visibleProjects.length === projects.length
        ? t('count.projects', { n: projects.length })
        : t('result.projectsOf', { shown: visibleProjects.length, total: projects.length })
      : visibleStreams.length === scope.length
        ? t('count.streams', { n: scope.length })
        : t('result.streamsOf', { shown: visibleStreams.length, total: scope.length });

  return (
    <main className="page page--overview" id="main" tabIndex={-1}>
      <header className="ovhead">
        <div className="ovhead__text">
          <p className="ovhead__dept">
            {department ?? t('ovhead.portfolio')}
            {department && <span className="ovhead__demo">{t('ovhead.demoScope')}</span>}
            {!!snapshot.scaleTestProjects && <span className="ovhead__demo">{t('ovhead.scaleTest', { n: snapshot.scaleTestProjects })}</span>}
          </p>
          <h1>{t('ovhead.title')}</h1>
          <p>
            <strong>{t('count.projects', { n: counts.total })}</strong> · {t('count.teams', { n: counts.teams })} ·{' '}
            {t('count.reportingStreams', { n: summary.total })}
            {scopeParts.length ? ` · ${t('ovhead.in', { parts: scopeParts.join(' · ') })}` : ''} · {t('ovhead.snapshot', { when: formatWhen(snapshot.collectedAt, now) })}
          </p>
        </div>
        {compact && (
          <button
            type="button"
            className={`btn ovhead__filters${nActive ? ' is-active' : ''}`}
            aria-expanded={sheetOpen}
            aria-controls="filter-sheet"
            onClick={() => setSheetOpen((v) => !v)}
          >
            <Icon name="filter" size={15} /> {t('filter.filters')}
            {nActive ? ` · ${nActive}` : ''}
          </button>
        )}
      </header>

      {compact && sheetOpen && (
        <section className="sheet" id="filter-sheet" aria-label={t('filter.filters')}>
          {search}
          <div className="sheet__menus">{menus}</div>
          {filters.view === 'projects' ? statusChips : stateChips}
          {activeChips}
          <div className="sheet__foot">
            <button type="button" className="link-btn" onClick={clearAll} disabled={!nActive}>
              {t('filter.clearAll')}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setSheetOpen(false);
                scrollToTable();
              }}
            >
              {filters.view === 'projects' ? t('sheet.showProjects', { n: visibleProjects.length }) : t('sheet.showStreams', { n: visibleStreams.length })}
            </button>
          </div>
        </section>
      )}

      <ExecutiveSummary summary={summary} counts={counts} signals={signals} projects={projects} filters={filters} onFilter={crossFilter} />

      <ManagementAttention
        projects={projects}
        snapshot={snapshot}
        scopeLabel={scopeLabel}
        tableFiltered={tableOnlyActive}
        inTable={inTable}
        selected={filters.panel}
        onOpen={openPanel}
      />

      <section className="streams" aria-labelledby="portfolio-title" ref={tableRef} tabIndex={-1} id="portfolio">
        <div className="toolbar" ref={toolbarRef}>
          <div className="toolbar__titlebar">
            <h2 id="portfolio-title">{t('toolbar.title')}</h2>
            {viewSwitch}
            <span className="toolbar__result num" aria-live="polite">
              {resultLine}
            </span>
            {compact && (
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setSheetOpen(true);
                  window.scrollTo({ top: 0 });
                }}
              >
                <Icon name="filter" size={15} /> {t('filter.filters')}
                {nActive ? ` · ${nActive}` : ''}
              </button>
            )}
          </div>
          {!compact && (
            <>
              <div className="toolbar__row">
                {search}
                <div className="toolbar__menus">{menus}</div>
              </div>
              {filters.view === 'projects' ? statusChips : stateChips}
              {activeChips}
            </>
          )}
          {filters.view === 'streams' ? (
            <div className="toolbar__viewbar">
              <Segmented
                label={t('group.aria')}
                value={filters.group}
                onChange={(g) => set({ group: g })}
                options={[
                  { value: 'project', label: t('group.project') },
                  { value: 'team', label: t('group.team') },
                  { value: 'none', label: t('group.none') },
                ]}
              />
              <label className="select">
                <span className="visually-hidden">{t('sort.label')}</span>
                <select value={filters.sort} onChange={(e) => set({ sort: e.target.value as Filters['sort'] })}>
                  {STREAM_SORTS.map((v) => (
                    <option key={v} value={v}>
                      {t('sort.option', { label: t(`sort.stream.${v}`) })}
                    </option>
                  ))}
                </select>
                <Icon name="chevron" size={14} />
              </label>
            </div>
          ) : (
            <div className="toolbar__viewbar">
              <label className="select">
                <span className="visually-hidden">{t('sort.label')}</span>
                <select value={filters.psort} onChange={(e) => set({ psort: e.target.value as ProjectSort })}>
                  {PROJECT_SORTS.map((v) => (
                    <option key={v} value={v}>
                      {t('sort.option', { label: t(`sort.project.${v}`) })}
                    </option>
                  ))}
                </select>
                <Icon name="chevron" size={14} />
              </label>
            </div>
          )}
        </div>
        {filters.view === 'projects' ? (
          <ProjectTable projects={visibleProjects} snapshot={snapshot} now={now} expanded={expanded} selected={filters.panel} onToggle={toggleProject} onOpen={openPanel} />
        ) : (
          <PortfolioMatrix streams={visibleStreams} group={filters.group} sort={filters.sort} now={now} snapshot={snapshot} compact={compact} onClearFilters={clearAll} />
        )}
        <p className="legend-note">
          {filters.view === 'projects' ? (
            <>
              <strong>{t('signal.quality.title')}</strong> {t('legend.projects.quality')} <strong>{t('signal.execution.title')}</strong>{' '}
              {t('legend.projects.execution')} <strong>{t('signal.reporting.title')}</strong> {t('legend.projects.reporting')} {t('legend.projects.rollup')}
            </>
          ) : (
            <>
              <strong>{t('col.freshness')}</strong> {t('legend.streams.freshness')} <strong>{t('col.change')}</strong> {t('legend.streams.change')}{' '}
              <span className="delta delta--low">≈</span> {t('legend.streams.approx')} {t('legend.streams.hatched')}
            </>
          )}
        </p>
      </section>
      {panelProject && <ProjectPanel p={panelProject} snapshot={snapshot} now={now} modal={!wide} onClose={closePanel} />}
    </main>
  );
}
