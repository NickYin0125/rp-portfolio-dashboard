import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DemoPortfolioApi, type PortfolioApi } from './data/api';
import type { PortfolioSnapshot } from './domain/types';
import { filtersFromParams, useHashRoute, useTheme } from './state/route';
import { TopBar } from './components/overview';
import { OverviewView } from './views/OverviewView';
import { StreamView } from './views/StreamView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useI18n } from './i18n/provider';
import { t } from './i18n/t';

export function App({ api: injected }: { api?: PortfolioApi }) {
  const api = useMemo(() => injected ?? new DemoPortfolioApi(), [injected]);
  const route = useHashRoute();
  const { locale } = useI18n();
  const [theme, toggleTheme] = useTheme();
  const [snapshot, setSnapshot] = useState<PortfolioSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  /** Toasts are stored as message ids so they re-render in a newly chosen language. */
  const [toast, setToast] = useState<{ id: string; values: Record<string, string | number> } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const lastOverview = useRef('#/');

  if (route.view === 'overview') lastOverview.current = window.location.hash || '#/';

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const s = await api.getPortfolio();
      setSnapshot(s);
      setNow(new Date());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  // Relative times ("2 h ago") stay honest without refetching.
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const retry = useCallback(
    async (project: string) => {
      setRetrying(true);
      const r = await api.retryProject(project);
      await load();
      setRetrying(false);
      setToast(r.ok ? { id: 'toast.reachable', values: { project } } : { id: 'toast.stillUnavailable', values: { project, status: r.httpStatus ?? '' } });
    },
    [api, load],
  );

  const filters = useMemo(() => filtersFromParams(route.params), [route]);
  const title = route.view === 'stream' && snapshot ? t('doc.titleStream', { project: route.project }) : t('doc.title');
  useEffect(() => {
    document.title = title;
  }, [title, locale]);

  return (
    <>
      <a href="#main" className="skip-link" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        {t('nav.skip')}
      </a>
      <TopBar snapshot={snapshot} refreshing={refreshing} onRefresh={load} theme={theme} onToggleTheme={toggleTheme} now={now} />
      {error && (
        <div className="page">
          <div className="banner banner--unavailable" role="alert">
            <div className="banner__text">
              <strong>{t('error.service')}</strong> {error}
            </div>
            <button type="button" className="btn" onClick={load}>
              {t('error.retry')}
            </button>
          </div>
        </div>
      )}
      {!snapshot && !error && <Skeleton />}
      <ErrorBoundary resetKey={window.location.hash}>
      {snapshot && route.view === 'overview' && <OverviewView snapshot={snapshot} filters={filters} now={now} />}
      {snapshot && route.view === 'stream' && (
        <StreamView
          snapshot={snapshot}
          project={route.project}
          streamId={route.stream}
          params={route.params}
          now={now}
          backHref={lastOverview.current}
          onRetry={retry}
          retrying={retrying}
        />
      )}
      </ErrorBoundary>
      <footer className="footer">
        <span>{t('footer.prototype', { version: snapshot?.rpVersion ?? '5.15.6' })}</span>
        <span>{t('footer.rules')}</span>
      </footer>
      <div className="toast-region" aria-live="polite">
        {toast && <div className="toast">{t(toast.id, toast.values)}</div>}
      </div>
    </>
  );
}

function Skeleton() {
  return (
    <main className="page" aria-busy="true" aria-label={t('loading')}>
      <div className="skel skel--title" />
      <div className="skel skel--line" />
      <div className="skel skel--strip" />
      <div className="skel-grid">
        <div>
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skel skel--row" />
          ))}
        </div>
        <div className="skel skel--rail" />
      </div>
    </main>
  );
}
