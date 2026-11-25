/**
 * Locale registry, detection, persistence and the active IntlShape (react-intl / FormatJS,
 * the same stack ReportPortal's own UI uses). Translations live in ./locales/*.json.
 */
import { createIntl, createIntlCache, type IntlShape } from 'react-intl';
import en from './locales/en.json';
import zhCN from './locales/zh-CN.json';
import zhTW from './locales/zh-TW.json';

export type AppLocale = 'en' | 'zh-CN' | 'zh-TW';

export interface LocaleInfo {
  code: AppLocale;
  /** Endonym shown in the language selector. */
  label: string;
  /** BCP 47 locale used for dates and numbers. Traditional Chinese follows Hong Kong conventions. */
  format: string;
  /** Value for <html lang>, which also selects the right CJK glyphs. */
  htmlLang: string;
}

export const LOCALES: LocaleInfo[] = [
  { code: 'en', label: 'English', format: 'en-GB', htmlLang: 'en' },
  { code: 'zh-CN', label: '简体中文', format: 'zh-CN', htmlLang: 'zh-CN' },
  { code: 'zh-TW', label: '繁體中文', format: 'zh-HK', htmlLang: 'zh-HK' },
];

export const DEFAULT_LOCALE: AppLocale = 'en';
export const STORAGE_KEY = 'portfolio.locale';

export const MESSAGES: Record<AppLocale, Record<string, string>> = { en, 'zh-CN': zhCN, 'zh-TW': zhTW };

export const isAppLocale = (v: unknown): v is AppLocale => v === 'en' || v === 'zh-CN' || v === 'zh-TW';

/** Map a browser language tag to a supported locale; unsupported languages fall back to English. */
export function matchBrowserLanguage(tag: string): AppLocale | null {
  const t = tag.toLowerCase();
  if (t === 'zh-tw' || t === 'zh-hk' || t === 'zh-mo' || t.startsWith('zh-hant')) return 'zh-TW';
  if (t === 'zh' || t === 'zh-cn' || t === 'zh-sg' || t.startsWith('zh-hans')) return 'zh-CN';
  if (t.startsWith('zh-')) return 'zh-CN';
  if (t === 'en' || t.startsWith('en-')) return 'en';
  return null;
}

/** Explicit choice first; browser language only as the initial preference; English otherwise. */
export function detectLocale(stored: string | null, browserLanguages: readonly string[]): AppLocale {
  if (isAppLocale(stored)) return stored;
  for (const tag of browserLanguages) {
    const m = matchBrowserLanguage(tag);
    if (m) return m;
  }
  return DEFAULT_LOCALE;
}

export function loadStoredLocale(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeLocale(code: AppLocale): void {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* storage unavailable: the choice lasts for this page only */
  }
}

export function localeInfo(code: AppLocale): LocaleInfo {
  return LOCALES.find((l) => l.code === code) ?? LOCALES[0];
}

/** Keys present in English but missing in `code` (they fall back to English at runtime). */
export function missingKeys(code: AppLocale, messages = MESSAGES): string[] {
  return Object.keys(messages.en).filter((k) => !(k in messages[code]));
}

const cache = createIntlCache();
const reported = new Set<string>();

export function makeIntl(code: AppLocale, messages = MESSAGES): IntlShape {
  const info = localeInfo(code);
  return createIntl(
    {
      locale: info.format,
      defaultLocale: 'en-GB',
      // English underneath: a key missing in a translation falls back to English, never to a raw id.
      messages: { ...messages.en, ...messages[code] },
      onError: (err) => {
        if (err.code === 'MISSING_TRANSLATION') return; // expected for fallback, handled above
        const key = err.message.slice(0, 120);
        if (!reported.has(key)) {
          reported.add(key);
          // eslint-disable-next-line no-console
          console.warn('[i18n]', err.message);
        }
      },
    },
    cache,
  );
}

let current: IntlShape = makeIntl(DEFAULT_LOCALE);
let currentCode: AppLocale = DEFAULT_LOCALE;

export const getIntl = (): IntlShape => current;
export const getLocale = (): AppLocale => currentCode;

/** Set the active locale for formatting helpers (the provider calls this before rendering children). */
export function activateLocale(code: AppLocale, intl?: IntlShape): IntlShape {
  currentCode = code;
  current = intl ?? makeIntl(code);
  return current;
}
