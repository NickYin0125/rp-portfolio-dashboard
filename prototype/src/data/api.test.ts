import { describe, expect, it } from 'vitest';
import { DemoPortfolioApi, HttpPortfolioApi, PortfolioApiError, PortfolioAuthError, shouldClearSnapshotOnError } from './api';
import { LocalStorageRpSessionAdapter, type RpSessionAdapter } from './rpSession';
import { serializeSnapshot } from '../domain/dto';

function staticSession(token: string | null): RpSessionAdapter {
  return { getBearerToken: () => token, getLoginUrl: () => '/ui/#login' };
}

describe('LocalStorageRpSessionAdapter', () => {
  it('reads Bearer tokens and ignores pre-login Basic credentials or malformed values', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null };
    const adapter = new LocalStorageRpSessionAdapter(storage);

    expect(adapter.getBearerToken()).toBeNull();
    map.set('token', JSON.stringify({ type: 'Basic', value: 'dWk6dWltYW4=' }));
    expect(adapter.getBearerToken()).toBeNull();
    map.set('token', '{bad json');
    expect(adapter.getBearerToken()).toBeNull();
    map.set('token', JSON.stringify({ type: 'Bearer', value: '  ' }));
    expect(adapter.getBearerToken()).toBeNull();
    map.set('token', JSON.stringify({ type: 'Bearer', value: 'jwt-value-123' }));
    expect(adapter.getBearerToken()).toBe('jwt-value-123');
  });
});

describe('HttpPortfolioApi', () => {
  it('fails closed with PortfolioAuthError when signed out (never falls back to demo)', async () => {
    const api = new HttpPortfolioApi({ session: staticSession(null) });
    await expect(api.getPortfolio()).rejects.toMatchObject({ name: 'PortfolioAuthError', reason: 'missing_session' });
  });

  it('throws PortfolioAuthError on HTTP 401 and forwards Bearer header with ?refresh=1 when requested', async () => {
    const seen: { url: string; auth: string | null }[] = [];
    const api = new HttpPortfolioApi({
      session: staticSession('tok-abc'),
      fetchImpl: async (input, init) => {
        const headers = new Headers(init?.headers);
        seen.push({ url: String(input), auth: headers.get('Authorization') });
        return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
      },
    });
    await expect(api.getPortfolio({ refresh: true })).rejects.toBeInstanceOf(PortfolioAuthError);
    expect(seen).toEqual([{ url: '/portfolio/api/overview?refresh=1', auth: 'Bearer tok-abc' }]);
  });

  it('hydrates a valid portfolio.v1 DTO response cleanly', async () => {
    const demo = await new DemoPortfolioApi(new Date('2026-11-25T14:00:00Z'), 8).getPortfolio();
    const liveDto = serializeSnapshot({ ...demo, dataSource: 'live' });
    const api = new HttpPortfolioApi({
      session: staticSession('tok-ok'),
      fetchImpl: async () => new Response(JSON.stringify(liveDto), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    });
    const hydrated = await api.getPortfolio();
    expect(hydrated.dataSource).toBe('live');
    expect(hydrated.collectedAt).toBeInstanceOf(Date);
    expect(hydrated.streams).toHaveLength(demo.streams.length);
  });

  it('rejects invalid JSON or malformed DTOs with PortfolioApiError', async () => {
    const badJsonApi = new HttpPortfolioApi({
      session: staticSession('tok-ok'),
      fetchImpl: async () => new Response('not-json', { status: 200 }),
    });
    await expect(badJsonApi.getPortfolio()).rejects.toMatchObject({ name: 'PortfolioApiError', code: 'invalid_json' });

    const badDtoApi = new HttpPortfolioApi({
      session: staticSession('tok-ok'),
      fetchImpl: async () => new Response(JSON.stringify({ version: 'wrong' }), { status: 200 }),
    });
    await expect(badDtoApi.getPortfolio()).rejects.toBeInstanceOf(PortfolioApiError);
  });

  it('throws PortfolioApiError(httpStatus=403) on HTTP 403 and flags snapshot clearing (DI-01)', async () => {
    const api = new HttpPortfolioApi({
      session: staticSession('tok-revoked'),
      fetchImpl: async () => new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 }),
    });
    let caught: unknown;
    try {
      await api.getPortfolio({ refresh: true });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(PortfolioApiError);
    expect(caught).toMatchObject({ code: 'http', httpStatus: 403, message: 'HTTP 403' });
    expect(shouldClearSnapshotOnError(caught)).toBe(true);
    expect(shouldClearSnapshotOnError(new PortfolioAuthError('unauthorized', '/ui/#login'))).toBe(true);
    expect(shouldClearSnapshotOnError(new PortfolioApiError('http', 'HTTP 502', 502))).toBe(false);
    expect(shouldClearSnapshotOnError(new PortfolioApiError('timeout', 'timed out'))).toBe(false);
  });

  it('times out cleanly with PortfolioApiError(timeout)', async () => {
    const slowApi = new HttpPortfolioApi({
      session: staticSession('tok-ok'),
      timeoutMs: 30,
      fetchImpl: (_input, init) =>
        new Promise((_res, rej) => {
          init?.signal?.addEventListener('abort', () => rej(new DOMException('Aborted', 'AbortError')));
        }),
    });
    await expect(slowApi.getPortfolio()).rejects.toMatchObject({ name: 'PortfolioApiError', code: 'timeout' });
  });
});
