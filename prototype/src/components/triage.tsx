/**
 * Shared drill-down helpers: which ReportPortal run a link opens, and how old the portfolio's view of it is.
 * Returns language-independent messages; the UI renders them in the active locale.
 */
import type { PortfolioSnapshot, StreamSnapshot } from '../domain/types';
import { coverageOf, coverageShort } from '../domain/portfolio';
import { bdate, msg, nested, when, type Msg } from '../domain/messages';
import { launchUrl, projectLaunchesUrl } from '../data/rpLinks';

export interface Evidence {
  historical: boolean;
  runId: number | null;
  href: string;
  buttonLabel: Msg;
  /** Compact link label, e.g. "Run #3097" / "Last known run #7511". */
  linkLabel: Msg;
  caption: Msg;
}

export function evidenceFor(s: StreamSnapshot, snapshot: PortfolioSnapshot): Evidence {
  const rp = (id: number) => launchUrl(snapshot.rpBaseUrl, snapshot.rpVersion, s.config.project, id);
  const launches = projectLaunchesUrl(snapshot.rpBaseUrl, snapshot.rpVersion, s.config.project);
  if (s.availability === 'unavailable') {
    const capturedAt = s.unavailable!.lastGoodAt;
    return s.latest
      ? {
          historical: true,
          runId: s.latest.launchId,
          href: rp(s.latest.launchId),
          buttonLabel: msg('evidence.button.lastKnown', { id: s.latest.launchId }),
          linkLabel: msg('evidence.link.lastKnown', { id: s.latest.launchId }),
          caption: msg('evidence.caption.lastKnown', { when: when(capturedAt) }),
        }
      : {
          historical: true,
          runId: null,
          href: launches,
          buttonLabel: msg('evidence.button.launches'),
          linkLabel: msg('evidence.button.launches'),
          caption: msg('evidence.caption.noSnapshot'),
        };
  }
  if (!s.latest) {
    return {
      historical: false,
      runId: null,
      href: launches,
      buttonLabel: msg('evidence.button.launches'),
      linkLabel: msg('evidence.button.launches'),
      caption: msg('evidence.caption.noRun'),
    };
  }
  const l = s.latest;
  return {
    historical: false,
    runId: l.launchId,
    href: rp(l.launchId),
    buttonLabel: msg('evidence.button.latest', { id: l.launchId }),
    linkLabel: msg('evidence.link.latest', { id: l.launchId }),
    caption: l.businessDate
      ? msg('evidence.caption.latestBd', { when: when(l.finishedAt), bd: bdate(l.businessDate) })
      : msg('evidence.caption.latest', { when: when(l.finishedAt) }),
  };
}

/** "not counted · overdue" under an excluded pass rate, or null when counted. */
export function coverageCaption(s: StreamSnapshot): Msg | null {
  const b = coverageOf(s);
  return b === 'counted' ? null : msg('coverage.notCounted', { reason: nested(coverageShort(b)) });
}
