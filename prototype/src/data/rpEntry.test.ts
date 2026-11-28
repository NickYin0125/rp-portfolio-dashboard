import { describe, expect, it } from 'vitest';
import {
  buildFullTabUrl,
  clearPortalRedirectGuard,
  consumePortalRedirectGuard,
  getReturnProjectHint,
  isEmbeddedInRp,
  isPortalAutoLoginEntry,
  PF_LAST_PROJECT_KEY,
  prepareRpLoginReturn,
  rememberLastProject,
  RP_ANON_REDIRECT_KEY,
  sanitizeProjectSlug,
} from './rpEntry';

function memStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => Array.from(m.keys())[i] ?? null,
    removeItem: (k) => {
      m.delete(k);
    },
    setItem: (k, v) => {
      m.set(k, String(v));
    },
  };
}

describe('rpEntry — REMOTE embed & Option 2A portal login return', () => {
  it('validates project slugs strictly and rejects path traversal or injection', () => {
    expect(sanitizeProjectSlug('clearing')).toBe('clearing');
    expect(sanitizeProjectSlug('pilot_qa-1.sit')).toBe('pilot_qa-1.sit');
    expect(sanitizeProjectSlug('../evil')).toBeNull();
    expect(sanitizeProjectSlug('clearing/launches')).toBeNull();
    expect(sanitizeProjectSlug('clearing?x=1')).toBeNull();
    expect(sanitizeProjectSlug('')).toBeNull();
  });

  it('detects embedded RP iframe and portal entry query flags', () => {
    expect(isEmbeddedInRp('?embed=rp', false)).toBe(true);
    expect(isEmbeddedInRp('', true)).toBe(true);
    expect(isEmbeddedInRp('', false)).toBe(false);
    expect(isPortalAutoLoginEntry('?entry=portal')).toBe(true);
    expect(isPortalAutoLoginEntry('?entry=portal&project=clearing')).toBe(true);
    expect(isPortalAutoLoginEntry('')).toBe(false);
  });

  it('writes JSON-encoded anonymousRedirectPath for RP 5.15.6 post-login return', () => {
    const local = memStorage();
    const session = memStorage();

    // Query project takes priority
    const p1 = prepareRpLoginReturn({ search: '?entry=portal&project=clearing', local, session });
    expect(p1).toBe('/clearing/plugin/portfolio');
    expect(JSON.parse(session.getItem(RP_ANON_REDIRECT_KEY) || 'null')).toBe('/clearing/plugin/portfolio');

    // Falls back to remembered last project when query omits ?project
    rememberLastProject('settlement_qa', local);
    expect(local.getItem(PF_LAST_PROJECT_KEY)).toBe('settlement_qa');
    expect(getReturnProjectHint('?entry=portal', local)).toBe('settlement_qa');

    const session2 = memStorage();
    const p2 = prepareRpLoginReturn({ search: '?entry=portal', local, session: session2 });
    expect(p2).toBe('/settlement_qa/plugin/portfolio');
    expect(JSON.parse(session2.getItem(RP_ANON_REDIRECT_KEY) || 'null')).toBe('/settlement_qa/plugin/portfolio');
  });

  it('does not write anonymousRedirectPath when no safe project hint exists', () => {
    const local = memStorage();
    const session = memStorage();
    expect(prepareRpLoginReturn({ search: '?entry=portal&project=../bad', local, session })).toBeNull();
    expect(session.getItem(RP_ANON_REDIRECT_KEY)).toBeNull();
  });

  it('guards against rapid auto-redirect loops and resets after successful load', () => {
    const session = memStorage();
    expect(consumePortalRedirectGuard(session, 1_000)).toBe(true);
    expect(consumePortalRedirectGuard(session, 5_000)).toBe(false);
    expect(consumePortalRedirectGuard(session, 20_000)).toBe(true);
    clearPortalRedirectGuard(session);
    expect(consumePortalRedirectGuard(session, 21_000)).toBe(true);
  });

  it('builds a clean full-tab URL stripping embed and entry params while preserving hash', () => {
    expect(
      buildFullTabUrl({
        pathname: '/portfolio/',
        search: '?embed=rp&entry=portal',
        hash: '#/p/clearing/ccd-regression-sit',
      }),
    ).toBe('/portfolio/#/p/clearing/ccd-regression-sit');
  });
});
