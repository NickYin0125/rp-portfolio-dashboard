/**
 * Contextual project detail (Focus & Context): the complete picture of one project beside the
 * portfolio list. Non-modal side panel on wide screens; modal sheet with a focus trap on narrow ones.
 */
import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { Execution, PortfolioSnapshot, StreamSnapshot } from '../domain/types';
import { coverageLabel, displayState, signalsOf } from '../domain/portfolio';
import { SIGNALS, type ProjectSummary } from '../domain/projects';
import { formatRate, formatTime, formatWhen } from '../domain/format';
import { launchUrl, projectLaunchesUrl } from '../data/rpLinks';
import { streamHref } from '../state/route';
import { t } from '../i18n/t';
import { evidenceFor } from './triage';
import { statusWord } from './overview';
import { Delta, ExternalLink, FreshnessMeter, Icon, RunningDot, StateGlyph, StateLabel } from './primitives';
import { SignalTag, StatusBadge } from './portfolio';

function RunLine({ e, label, now, href }: { e: Execution | null; label: string; now: Date; href: (id: number) => string }) {
  const interrupted = e ? e.status === 'INTERRUPTED' || e.status === 'STOPPED' || e.status === 'CANCELLED' : false;
  return (
    <div className="cx-run">
      <dt>{label}</dt>
      <dd>
        {e ? (
          <>
            <ExternalLink className="link mono" href={href(e.launchId)} title={t('link.openLaunch', { id: e.launchId })}>
              #{e.launchId}
            </ExternalLink>{' '}
            <span className="cx-run__status">{statusWord(e.status)}</span>{' '}
            {interrupted ? (
              <span className="rate--partial" title={t('rate.partialTitle', { rate: formatRate(e.passRate), n: e.counts.total })}>
                {t('rate.partial')}
              </span>
            ) : (
              <span className="num cx-run__rate">{formatRate(e.passRate)}</span>
            )}{' '}
            <span className="muted num">
              {e.counts.total > 0 ? t('cx.runCounts', { failed: e.counts.failed, total: e.counts.total }) : t('impact.noCases')}
            </span>{' '}
            <span className="muted">· {formatWhen(e.finishedAt, now)}</span>
          </>
        ) : (
          <span className="muted">{t('detail.noneYet')}</span>
        )}
      </dd>
    </div>
  );
}

function StreamBlock({ s, snapshot, now }: { s: StreamSnapshot; snapshot: PortfolioSnapshot; now: Date }) {
  const g = signalsOf(s);
  const href = (id: number) => launchUrl(snapshot.rpBaseUrl, snapshot.rpVersion, s.config.project, id);
  const unavailable = s.availability === 'unavailable';
  return (
    <li className={`cx-stream cx-stream--${displayState(s).toLowerCase()}${unavailable ? ' cx-stream--unavailable' : ''}`}>
      <div className="cx-stream__head">
        <StateLabel state={displayState(s)} />
        <span className="cx-stream__name">
          {s.config.name} <span className="env">{s.config.environment}</span>
        </span>
        {unavailable && s.unavailable?.lastGoodAt && (
          <span className="hist-tag cx-stream__hist">{t('detail.snapshotFrom', { time: formatTime(s.unavailable.lastGoodAt) })}</span>
        )}
        <a className="link-quiet cx-stream__detail" href={streamHref(s.config.project, s.config.id)}>
          {t('cx.streamDetail')}
        </a>
      </div>
      <dl className="cx-class">
        <div>
          <dt>{t('signal.quality.tag')}</dt>
          <dd className={`cx-q cx-q--${g.quality}`}>{t(`cx.quality.${g.quality}`)}</dd>
        </div>
        <div>
          <dt>{t('signal.execution.tag')}</dt>
          <dd className={g.execution ? 'cx-e--issue' : undefined}>{t(`cx.execution.${g.execution ?? 'none'}`)}</dd>
        </div>
        <div>
          <dt>{t('signal.reporting.tag')}</dt>
          <dd className={g.reporting === 'counted' ? undefined : 'cx-r--gap'}>{t(coverageLabel(g.reporting))}</dd>
        </div>
      </dl>
      <dl className="cx-runs">
        <RunLine e={s.latest} label={unavailable ? t('detail.lastKnownRun') : t('compare.latest')} now={now} href={href} />
        <RunLine e={s.previous} label={t('compare.previous')} now={now} href={href} />
        <div className="cx-run">
          <dt>{t('col.change')}</dt>
          <dd>
            <Delta s={s} />
          </dd>
        </div>
        <div className="cx-run">
          <dt>{t('col.freshness')}</dt>
          <dd>
            <FreshnessMeter s={s} />
          </dd>
        </div>
      </dl>
      {s.running && (
        <p className="cx-running">
          <RunningDot /> {t('running.title', { id: s.running.launchId })} · {t('running.notCounted')}
        </p>
      )}
    </li>
  );
}

export function ProjectPanel({
  p,
  snapshot,
  now,
  modal,
  onClose,
}: {
  p: ProjectSummary;
  snapshot: PortfolioSnapshot;
  now: Date;
  modal: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const evStream = p.primary?.stream ?? p.lead;
  const ev = evidenceFor(evStream, snapshot);

  // Move focus into the panel whenever it opens or shows another project.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    ref.current?.scrollTo({ top: 0 });
  }, [p.project]);

  // Modal sheet only: keep Tab inside the dialog.
  const onKeyDown = (e: KeyboardEvent) => {
    if (!modal || e.key !== 'Tab' || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),[tabindex="0"]')];
    if (!items.length) return;
    // The title (tabindex -1) is not in the list: Shift+Tab from it, or from the first control, wraps to the end.
    const idx = items.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && idx <= 0) {
      e.preventDefault();
      items[items.length - 1].focus();
    } else if (!e.shiftKey && idx === items.length - 1) {
      e.preventDefault();
      items[0].focus();
    }
  };

  return (
    <>
      {modal && <div className="cx-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside
        ref={ref}
        className={`cx${modal ? ' cx--modal' : ''}`}
        role="dialog"
        aria-modal={modal}
        aria-labelledby="cx-title"
        onKeyDown={onKeyDown}
      >
        <header className="cx__head">
          <div className="cx__titles">
            <p className="cx__eyebrow">
              {t('team.name', { team: p.team })} · {t('count.streams', { n: p.total })}
            </p>
            <h2 id="cx-title" ref={titleRef} tabIndex={-1}>
              {p.project}
            </h2>
            <StatusBadge status={p.status} severity={p.status === 'attention' ? displayState(p.lead) : null} />
          </div>
          <button type="button" className="icon-btn cx__close" onClick={onClose} aria-label={t('cx.close')} title={t('cx.close')}>
            <Icon name="close" />
          </button>
        </header>

        <div className="cx__body">
          <section className="cx-sec cx-action" aria-labelledby="cx-action">
            <h3 id="cx-action" className="cx-sec__title">
              {t('mgmt.col.action')}
            </h3>
            <p className="cx-action__text">{p.action ? t(p.action) : t('action.none')}</p>
            <p className="cx-action__team">
              {t('cx.teamLabel')}<strong>{t('team.name', { team: p.team })}</strong>
            </p>
            <div className="cx-action__links">
              <ExternalLink className={`btn btn--primary${ev.historical ? ' btn--historical' : ''}`} href={ev.href}>
                {t(ev.buttonLabel)}
              </ExternalLink>
              <a className="btn" href={streamHref(evStream.config.project, evStream.config.id)}>
                {t('cx.openFull')}
              </a>
            </div>
            <p className={`cx-action__caption${ev.historical ? ' cx-action__caption--historical' : ''}`}>{t(ev.caption)}</p>
          </section>

          <section className="cx-sec" aria-labelledby="cx-issues">
            <h3 id="cx-issues" className="cx-sec__title">
              {t('cx.issues', { n: p.issues.length })}
            </h3>
            <ul className="cx-signals">
              {SIGNALS.map((sig) => {
                const issues = p.bySignal[sig];
                return (
                  <li key={sig} className={`cx-signal${issues.length ? '' : ' is-clear'}`}>
                    <div className="cx-signal__head">
                      <SignalTag signal={sig} />
                      <span className="cx-signal__count">{issues.length ? t('cx.issueCount', { n: issues.length }) : t('cx.noIssues')}</span>
                    </div>
                    {issues.length > 0 && (
                      <ul className="cx-issues">
                        {issues.map((i) => (
                          <li key={`${i.stream.key}-${i.code}`} className={i === p.primary ? 'is-primary' : undefined}>
                            <StateGlyph state={i.severity} size={10} />
                            <span>
                              {i === p.primary && <span className="tag">{t('cx.primary')}</span>}
                              <span className="cx-issue__stream">
                                {i.stream.config.name} <span className="env">{i.stream.config.environment}</span>
                              </span>
                              <span className="cx-issue__text">{t(i.summary)}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="cx-sec" aria-labelledby="cx-streams">
            <h3 id="cx-streams" className="cx-sec__title">
              {t('cx.streams', { n: p.total })}
            </h3>
            <ul className="cx-streamlist">
              {p.ranked.map((s) => (
                <StreamBlock key={s.key} s={s} snapshot={snapshot} now={now} />
              ))}
            </ul>
          </section>
        </div>

        <footer className="cx__foot">
          <ExternalLink className="link" href={projectLaunchesUrl(snapshot.rpBaseUrl, snapshot.rpVersion, p.project)}>
            {t('link.allLaunchesOf', { project: p.project })}
          </ExternalLink>
          <span className="cx__hint" aria-hidden="true">
            {t('cx.escHint')}
          </span>
        </footer>
      </aside>
    </>
  );
}
