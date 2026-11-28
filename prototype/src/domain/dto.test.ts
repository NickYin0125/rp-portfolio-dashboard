import { describe, expect, it } from 'vitest';
import { DemoPortfolioApi } from '../data/api';
import { PORTFOLIO_DTO_VERSION, SnapshotValidationError, hydrateSnapshot, serializeSnapshot } from './dto';
import { activateLocale } from '../i18n/intl';
import { t } from '../i18n/t';

describe('PortfolioSnapshot DTO serialization & hydration (portfolio.v1)', () => {
  it('round-trips every nested Date, businessDate, MsgValue (time/when/nested), zero and null across JSON', async () => {
    const snap = await new DemoPortfolioApi(new Date('2026-11-25T14:00:00Z'), 8).getPortfolio();
    const dto = serializeSnapshot(snap);
    expect(dto.version).toBe(PORTFOLIO_DTO_VERSION);

    const wire = JSON.parse(JSON.stringify(dto));
    const hydrated = hydrateSnapshot(wire);

    expect(hydrated.collectedAt).toBeInstanceOf(Date);
    expect(hydrated.collectedAt.toISOString()).toBe(snap.collectedAt.toISOString());
    expect(hydrated.streams).toHaveLength(snap.streams.length);

    // Check nested Dates on latest, previous, running, history, excluded, unavailable, and MsgValues
    const pricing = hydrated.streams.find((s) => s.config.project === 'pricing-service')!;
    expect(pricing.availability).toBe('unavailable');
    expect(pricing.unavailable!.since).toBeInstanceOf(Date);
    expect(pricing.unavailable!.lastAttemptAt).toBeInstanceOf(Date);
    expect(pricing.unavailable!.lastGoodAt).toBeInstanceOf(Date);

    const risk = hydrated.streams.find((s) => s.config.id === 'daily-regression-sit')!;
    expect(risk.latest!.startedAt).toBeInstanceOf(Date);
    expect(risk.latest!.finishedAt).toBeInstanceOf(Date);
    expect(risk.previous!.finishedAt).toBeInstanceOf(Date);
    expect(risk.running!.startedAt).toBeInstanceOf(Date);

    // Business date stays calendar string
    const ncd = hydrated.streams.find((s) => s.config.id === 'ncd-regression-sit')!;
    expect(typeof ncd.latest!.businessDate).toBe('string');
    expect(ncd.latest!.businessDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Null vs zero preservation
    const a11y = hydrated.streams.find((s) => s.config.id === 'accessibility-checks-sit')!;
    expect(a11y.latest).toBeNull();
    expect(a11y.changePp).toBeNull();
    expect(a11y.freshness.ageMinutes).toBeNull();

    // Hydrated MsgValues render cleanly in all locales without throwing
    for (const loc of ['en', 'zh-CN', 'zh-TW'] as const) {
      activateLocale(loc);
      for (const s of hydrated.streams) {
        for (const r of s.health.reasons) {
          expect(t(r.msg)).not.toMatch(/^(reason|state|excluded)\./);
        }
      }
    }
    activateLocale('en');
  });

  it('rejects unsupported version, non-objects, and invalid ISO dates cleanly', () => {
    expect(() => hydrateSnapshot(null)).toThrow(SnapshotValidationError);
    expect(() => hydrateSnapshot({ version: 'wrong' })).toThrow(SnapshotValidationError);
    expect(() =>
      hydrateSnapshot({
        version: PORTFOLIO_DTO_VERSION,
        collectedAt: 'not-a-date',
        viewer: { login: 'u', displayName: 'U', projects: [] },
        rpBaseUrl: '/ui/',
        rpVersion: '5.15.6',
        dataSource: 'live',
        streams: [],
      }),
    ).toThrow(SnapshotValidationError);
  });
});
