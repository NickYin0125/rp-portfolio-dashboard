# Localisation self-review and remaining UX limitations

Iteration 4, 2026-11-25. The resources are in `src/i18n/locales/{en,zh-CN,zh-TW}.json`: 466 message ids each, with identical key sets and placeholders, checked by `i18n.test.ts`.

## How it is built

- **Library: react-intl 6 (FormatJS).** This is the stack ReportPortal's own UI and plugin template use, so a later move into an RP plugin keeps the same message format (ICU).
- **The domain layer returns language-independent message descriptors** (`{ id, values }`) with typed values: durations, rates, percentage points, times and business dates. `t()` formats them in the active locale at render time. Statuses, signal codes and URL values never depend on the language.
- **Fallback.** Each locale is merged over English, so a missing key shows English, never a raw id. Other ICU errors are logged once.
- **Formatting locales:** `en` → en-GB (day-month order, 24-hour clock, as before); `zh-CN` → zh-CN; `zh-TW` → **zh-HK**, so dates, relative times and number conventions follow Hong Kong usage.
- **Fonts and markup.** `<html lang>` follows the choice (`en`, `zh-CN`, `zh-HK`). CJK glyphs come from regional system fonts (PingFang SC or HK, Microsoft YaHei or JhengHei, Noto Sans SC or HK), so Hong Kong character forms render correctly. Latin text and numbers stay in Geist.

## Terminology decisions

| Concept | English | 简体中文 | 繁體中文（香港） | Note |
|---|---|---|---|---|
| Portfolio | Portfolio | 项目组合 | 項目組合 | HK uses 項目, not Taiwan's 專案 |
| Reporting stream | stream | 报告流 | 報告流 | |
| Qualified run | qualified run | 有效运行 | 有效運行 | Avoids 合格, which reads as "passed" |
| Run / execution | run / execution | 运行 / 执行 | 運行 / 執行 | Kept distinct, so "execution reliability" is not confused with a run |
| Test quality | Test quality | 测试质量 | 測試質素 | 質素 is the usual HK term |
| Current (evidence) | current | 当前 | 現時 | HK usage |
| Management action | Management action | 需管理层处理 | 需管理層跟進 | 跟進 is natural in HK business writing |
| Reporting follow-up | Reporting follow-up | 报告待跟进 | 報告待跟進 | |
| Business date | Business date | 业务日期 | 營業日 | Finance usage in HK |
| Threshold | threshold | 阈值 | 門檻 | |
| Percentage points | pp | 个百分点 | 個百分點 | Spelled out in Chinese; "pp" is not idiomatic |
| Defect types | To investigate, Product bug… | 待调查、产品缺陷… | 待調查、產品缺陷… | |
| Today / Yesterday | Today / Yesterday | 今天 / 昨天 | 今日 / 昨日 | HK usage; relative times come from Intl (zh-HK: "2 小時前") |
| Days | days | 天 | 日 | |
| Quotation marks | “ ” | “ ” | 「 」 | |

Spacing follows common zh-CN and zh-HK UI practice: a space between Chinese and Latin text or numbers, and none between two Chinese characters. Placeholders that can start or end in Chinese (durations, dates, relative times) have no space on that side.

## Self-review: what is good

- Every visible string, including tooltips, ARIA labels, legends, empty states, errors, toasts, refresh and freshness messages, and the document title, comes from the resource files. No conditional strings in components.
- English plurals are correct ("1 project", "2 projects", "of 1 project needs"); Chinese uses counters (个/個, 次, 項).
- Longer strings do not break desktop layouts. Overflow probes at 1280, 1440 and 1920 px are clean in all three languages. The one truncation found, the business-date line in the stream table, now wraps.
- Source data stays verbatim: project keys, stream and team names, environments, launch ids, `pf.*` values and run types, stream descriptions and ReportPortal links.

## Remaining limitations

1. **No native-speaker review.** I wrote the Chinese translations, and no Mainland or Hong Kong finance/QA reader has checked them. Before release, have one reviewer per locale check the terminology table and the 30 or so management-facing sentences (summary, attention, actions).
2. **ReportPortal's own Chinese terms were not reconciled.** If the organisation's RP UI runs in Chinese, its words for *Launch* and the defect types should win. Here *launch* and *run* both map to 运行/運行.
3. **Mixed language in Chinese views.** Stream names, team names, descriptions and the provenance source label are English source data. This is correct by requirement, but Chinese readers will see mixed text.
4. **Eager loading.** All three locales and react-intl ship in the main bundle: 386 kB, or 116 kB gzipped, up from 255 kB. Lazy-loading the two Chinese files would take about 57 kB of raw JSON out of the initial load.
5. **Browser interaction is not covered by automated tests.** Language switching, persistence and layout were checked by hand in the browser. Choosing an option with the keyboard inside the macOS native select menu could not be driven by automation. Native `<select>` behaviour is expected to work, but it should be confirmed by hand.
6. **A project can need management action with only a reporting tag.** `superadmin_personal` is overdue, and its last known result failed. The approved health rule (unchanged) rates it Attention, so it sits under management action while its only issue is tagged *Reporting*. The issue text explains why ("last known result: 2 of 5 cases failed"). Whether the stale-plus-failed combination should count as management action is a product-owner question on P2.
7. **Execution column scope.** "No problems" means no problem among the streams the source still reports. A project with one unavailable stream and one healthy stream shows "No problems" under execution and the gap under reporting confidence. This is consistent, but it can be misread on its own.
8. **The scale data is repetitive.** The 20- and 50-project portfolios clone the eight template streams, so many rows look alike. It validates density, ordering and performance, not realistic variety. With 30 of 50 projects needing action, the list also suggests that very large departments may want grouping by team. That was not built, because it isn't measured or requested.
9. **The attention caps (8 action, 3 follow-up) are a judgement call**, not a measured threshold. The "Show all *n*" buttons keep everything reachable.
