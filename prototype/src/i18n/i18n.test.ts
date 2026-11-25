/**
 * UX-07 localisation: resource parity, message syntax, fallback, detection, persistence,
 * locale-aware formatting, and that domain results stay language-independent.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { DemoPortfolioApi } from '../data/api';
import { summarizeProjects } from '../domain/projects';
import { headlineReason, whyFirst, triageCompare } from '../domain/portfolio';
import { evidenceFor } from '../components/triage';
import type { PortfolioSnapshot } from '../domain/types';
import {
  LOCALES,
  MESSAGES,
  STORAGE_KEY,
  activateLocale,
  detectLocale,
  loadStoredLocale,
  makeIntl,
  matchBrowserLanguage,
  missingKeys,
  storeLocale,
  type AppLocale,
} from './intl';
import {
  formatAgo,
  formatBusinessDate,
  formatDurationMinutes,
  formatInt,
  formatRate,
  formatSignedPp,
  formatWhen,
} from './format';
import { t } from './t';

const CODES: AppLocale[] = ['en', 'zh-CN', 'zh-TW'];

/** Top-level argument names of an ICU message (plural branch text is ignored). */
function argNames(els: MessageFormatElement[], out = new Set<string>()): Set<string> {
  for (const el of els) {
    if (el.type === TYPE.literal || el.type === TYPE.pound) continue;
    if ('value' in el && typeof el.value === 'string') out.add(el.value);
    if ('options' in el) for (const o of Object.values(el.options)) argNames(o.value, out);
  }
  return out;
}

afterEach(() => activateLocale('en'));

describe('translation resources', () => {
  it('all three locales define exactly the same message ids', () => {
    const en = Object.keys(MESSAGES.en).sort();
    expect(en.length).toBeGreaterThan(400);
    for (const c of CODES) {
      expect(missingKeys(c)).toEqual([]);
      expect(Object.keys(MESSAGES[c]).sort()).toEqual(en);
    }
  });

  it('every message parses as ICU and uses the same placeholders as English', () => {
    for (const c of CODES) {
      for (const [id, text] of Object.entries(MESSAGES[c])) {
        let ast: MessageFormatElement[] = [];
        expect(() => (ast = parse(text)), `${c} ${id}`).not.toThrow();
        expect([...argNames(ast)].sort(), `${c} ${id}`).toEqual([...argNames(parse(MESSAGES.en[id]))].sort());
      }
    }
  });

  it('Traditional Chinese uses Hong Kong terms, not Simplified characters or Taiwan-only terms', () => {
    const all = Object.values(MESSAGES['zh-TW']).join('\n');
    expect(all).not.toMatch(/[们个这来说时间项报运过态应设录据规级发质]/);
    expect(all).toMatch(/項目/);
    expect(all).not.toMatch(/專案|資料|軟體/);
    expect(MESSAGES['zh-TW']['signal.quality.title']).toBe('測試質素');
    expect(MESSAGES['zh-TW']['run.businessDate']).toBe('營業日');
  });

  it('Simplified Chinese contains no Traditional-only characters', () => {
    const all = Object.values(MESSAGES['zh-CN']).join('\n');
    expect(all).not.toMatch(/[們個這來說時間項報運過態應設錄據規級發質]/);
  });

  it('a missing translation falls back to English, never to a raw message id', () => {
    const messages = { en: { greet: 'Hello {name}', only: 'English only' }, 'zh-CN': { greet: '你好 {name}' }, 'zh-TW': {} };
    const intl = makeIntl('zh-CN', messages);
    expect(intl.formatMessage({ id: 'greet' }, { name: 'Mei' })).toBe('你好 Mei');
    expect(intl.formatMessage({ id: 'only' })).toBe('English only');
    expect(missingKeys('zh-TW', messages)).toEqual(['greet', 'only']);
    expect(makeIntl('zh-TW', messages).formatMessage({ id: 'greet' }, { name: 'Mei' })).toBe('Hello Mei');
  });

  it('offers each language by its own name', () => {
    expect(LOCALES.map((l) => [l.code, l.label, l.format])).toEqual([
      ['en', 'English', 'en-GB'],
      ['zh-CN', '简体中文', 'zh-CN'],
      ['zh-TW', '繁體中文', 'zh-HK'],
    ]);
  });
});

describe('language detection and persistence', () => {
  it('maps browser languages, with Hong Kong, Taiwan and Macau to Traditional Chinese', () => {
    expect(matchBrowserLanguage('zh-HK')).toBe('zh-TW');
    expect(matchBrowserLanguage('zh-TW')).toBe('zh-TW');
    expect(matchBrowserLanguage('zh-Hant-HK')).toBe('zh-TW');
    expect(matchBrowserLanguage('zh-MO')).toBe('zh-TW');
    expect(matchBrowserLanguage('zh')).toBe('zh-CN');
    expect(matchBrowserLanguage('zh-Hans-CN')).toBe('zh-CN');
    expect(matchBrowserLanguage('en-US')).toBe('en');
    expect(matchBrowserLanguage('fr-FR')).toBeNull();
  });

  it('an explicit choice wins; the browser language is only the initial preference; English is the fallback', () => {
    expect(detectLocale('zh-TW', ['en-GB'])).toBe('zh-TW');
    expect(detectLocale(null, ['fr-FR', 'zh-HK', 'en'])).toBe('zh-TW');
    expect(detectLocale(null, ['de-DE', 'fr-FR'])).toBe('en');
    expect(detectLocale('klingon', ['zh-CN'])).toBe('zh-CN');
    expect(detectLocale(null, [])).toBe('en');
  });

  it('persists the choice in localStorage and survives storage being unavailable', () => {
    const store = new Map<string, string>();
    const g = globalThis as { localStorage?: unknown };
    const saved = g.localStorage;
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    try {
      storeLocale('zh-CN');
      expect(store.get(STORAGE_KEY)).toBe('zh-CN');
      expect(loadStoredLocale()).toBe('zh-CN');
      expect(detectLocale(loadStoredLocale(), ['en-GB'])).toBe('zh-CN');
      g.localStorage = {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
      };
      expect(() => storeLocale('en')).not.toThrow();
      expect(loadStoredLocale()).toBeNull();
    } finally {
      g.localStorage = saved;
    }
  });
});

describe('locale-aware formatting', () => {
  const now = new Date(2026, 10, 25, 20, 0);
  const at = (h: number, m = 0, dayOffset = 0) => new Date(2026, 10, 25 + dayOffset, h, m);
  const cases: Record<AppLocale, Record<string, string>> = {
    en: { rate: '97.6%', int: '3,538', ago: '2 hours ago', mins: '35 minutes ago', today: 'Today 18:00', yesterday: 'Yesterday 02:10', days: '9 days', pp: '−9.4 pp', bd: '24 Nov' },
    'zh-CN': { rate: '97.6%', int: '3,538', ago: '2小时前', mins: '35分钟前', today: '今天 18:00', yesterday: '昨天 02:10', days: '9 天', pp: '−9.4 个百分点', bd: '11月24日' },
    'zh-TW': { rate: '97.6%', int: '3,538', ago: '2 小時前', mins: '35 分鐘前', today: '今日 18:00', yesterday: '昨日 02:10', days: '9 日', pp: '−9.4 個百分點', bd: '11月24日' },
  };
  for (const c of CODES) {
    it(`formats numbers, rates, dates and relative times in ${c}`, () => {
      activateLocale(c);
      const e = cases[c];
      expect(formatRate(0.9763)).toBe(e.rate);
      expect(formatInt(3538)).toBe(e.int);
      expect(formatAgo(at(18), now)).toBe(e.ago);
      expect(formatAgo(at(19, 25), now)).toBe(e.mins);
      expect(formatWhen(at(18), now)).toBe(e.today);
      expect(formatWhen(at(2, 10, -1), now)).toBe(e.yesterday);
      expect(formatDurationMinutes(9 * 1440)).toBe(e.days);
      expect(formatSignedPp(-9.4, 1)).toBe(e.pp);
      expect(formatBusinessDate('2026-11-24')).toBe(e.bd);
    });
  }

  it('never rounds an imperfect pass rate up to 100%', () => {
    for (const c of CODES) {
      activateLocale(c);
      expect(formatRate(0.99996)).toBe('99.9%');
    }
  });

  it('uses English plural forms and Chinese counters', () => {
    activateLocale('en');
    expect(t('count.projects', { n: 1 })).toBe('1 project');
    expect(t('count.projects', { n: 50 })).toBe('50 projects');
    expect(t('exec.health.interp', { n: 1 })).toBe('needs management action');
    expect(t('exec.health.interp', { n: 5 })).toBe('need management action');
    expect(t('exec.health.unit', { total: 1 })).toBe('of 1 project');
    activateLocale('zh-CN');
    expect(t('count.projects', { n: 1 })).toBe('1 个项目');
    activateLocale('zh-TW');
    expect(t('count.projects', { n: 1234 })).toBe('1,234 個項目');
  });
});

describe('domain results are language-independent', () => {
  let snap: PortfolioSnapshot;
  beforeAll(async () => {
    snap = await new DemoPortfolioApi(new Date(), 8).getPortfolio();
  });

  it('statuses, codes and message ids do not depend on the active language', () => {
    const shape = () =>
      summarizeProjects(snap.streams).map((p) => ({ p: p.project, s: p.status, a: p.action?.id, i: p.issues.map((x) => `${x.signal}:${x.code}:${x.summary.id}`) }));
    activateLocale('en');
    const en = shape();
    for (const c of CODES) {
      activateLocale(c);
      expect(shape()).toEqual(en);
    }
  });

  it('renders every domain message in every language without raw ids, and keeps source identifiers verbatim', () => {
    const ranked = [...snap.streams].sort(triageCompare);
    for (const c of CODES) {
      activateLocale(c);
      for (const p of summarizeProjects(snap.streams)) {
        const texts = [
          ...p.issues.map((i) => t(i.summary)),
          p.action ? t(p.action) : '',
          ...p.streams.flatMap((s) => [t(headlineReason(s)), ...s.health.reasons.map((r) => t(r.msg)), t(evidenceFor(s, snap).caption), ...whyFirst(s, ranked).map((m) => t(m))]),
        ];
        for (const text of texts) expect(text, `${c}: ${text}`).not.toMatch(/\b(issue|reason|action|evidence|why|state|coverage)\.[a-zA-Z]/);
      }
    }
    activateLocale('zh-CN');
    const risk = summarizeProjects(snap.streams).find((p) => p.project === 'risk-engine')!;
    expect(t(risk.action!)).toBe('请 Risk 团队排查 Daily regression SIT 中 52 个未调查的失败');
    activateLocale('zh-TW');
    expect(t(risk.action!)).toBe('請 Risk 團隊處理 Daily regression SIT 中 52 個未調查的失敗');
  });
});
