/**
 * ReportPortal 5.15.6 browser session adapter (same-origin).
 *
 * Verified live in 01_ENVIRONMENT_BASELINE.md (EV12): after login, service-ui stores
 * `localStorage.token` as JSON `{"type":"Bearer","value":"<JWT>"}`. Before login it holds
 * only the public UI OAuth client credential (`type: "Basic"`), which must be ignored.
 *
 * Security: never logs, copies, persists, or places the token in URLs.
 */

export interface RpSessionAdapter {
  /** Returns the current Bearer token value, or null when signed out / unavailable. */
  getBearerToken(): string | null;
  /** Same-origin ReportPortal login URL. */
  getLoginUrl(): string;
}

export class LocalStorageRpSessionAdapter implements RpSessionAdapter {
  constructor(
    private readonly storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
    private readonly loginUrl = '/ui/#login',
  ) {}

  getBearerToken(): string | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem('token');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as unknown;
      if (typeof parsed !== 'object' || parsed === null) return null;
      const rec = parsed as Record<string, unknown>;
      if (rec.type !== 'Bearer') return null;
      if (typeof rec.value !== 'string') return null;
      const value = rec.value.trim();
      return value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  getLoginUrl(): string {
    return this.loginUrl;
  }
}
