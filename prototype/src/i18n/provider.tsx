import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { RawIntlProvider } from 'react-intl';
import { activateLocale, detectLocale, loadStoredLocale, localeInfo, makeIntl, storeLocale, type AppLocale } from './intl';

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (code: AppLocale) => void;
}

const I18nContext = createContext<I18nContextValue>({ locale: 'en', setLocale: () => {} });

/**
 * Runtime language switching without a reload. The active IntlShape is set synchronously during
 * render, so every formatting helper and t() call below this provider uses the new locale.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(() =>
    detectLocale(loadStoredLocale(), typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []),
  );
  const intl = useMemo(() => makeIntl(locale), [locale]);
  activateLocale(locale, intl);

  useEffect(() => {
    document.documentElement.lang = localeInfo(locale).htmlLang;
  }, [locale]);

  const setLocale = useCallback((code: AppLocale) => {
    storeLocale(code);
    setLocaleState(code);
  }, []);

  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return (
    <I18nContext.Provider value={value}>
      <RawIntlProvider value={intl}>{children}</RawIntlProvider>
    </I18nContext.Provider>
  );
}

export const useI18n = () => useContext(I18nContext);
