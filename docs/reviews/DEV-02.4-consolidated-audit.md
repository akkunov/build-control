# DEV-02.4 — consolidated audit checkpoint

**Принято 16.12.2026 с документированными отклонениями.** Итог приведён в конце отчёта.

15.12.2026. Historical status: PACKAGE_E_CI_EVIDENCE_PENDING. Baseline 234c26015ca1a4533281196046a29f84fcf09f8d. This audit reconciles the previously accepted scope and identifies the remaining gate; it is not final acceptance or a production PASS.

## Scope reconciliation (historical source map unchanged)

468 unique mapped variants, classifications verified: 196 ACTIVE_PROPOSED/NEW, 16 REGRESSION_REQUIRED, 16 REUSE_EXISTING, 4 EXCLUDED_FINANCE, 236 DEFERRED. Total in scope 228. No double-counting of reused states or nested Menu Item references. 188/196 NEW accepted, 32/32 regression/reuse accepted, 220/228 total accepted. Eight Backdrop remaining final gate; runtime already exists.

| Slice | NEW | Regression | Reuse | Accepted evidence / status |
| --- | ---: | ---: | ---: | --- |
| Header/Footer | 24 | 0 | 0 | c6b189b CI #226/#227; accepted with deviations |
| A | 40 | 0 | 0 | 11f95a2 CI #270/#271; 80 verified local PNG; accepted |
| B | 40 | 0 | 0 | 1c50cc3 CI #282/#283; 80 verified local PNG; accepted |
| C | 68 | 0 | 0 | 36278c9 CI #290/#291; 136 verified local PNG; accepted |
| D | 16 | 16 | 16 | 5889843 CI #296/#297; 96 verified local PNG; accepted |
| E | 8 | 0 | 0 | Native scrim foundation previously accepted; 8 original PNG and isolated diagnostic verified; final React CI/captures pending |
| Total | 196 | 16 | 16 | 220 accepted, 8 pending |

## Architecture and evidence boundaries

- Native modal foundation accepted at 65d6c4b #178/#179; document-scoped stack, focus, scroll lock, outside/escape, native top layer and descendant host. Popover nonmodal, no second lock, synchronous parent cleanup. Existing shared chrome/controls and token/i18n contracts reused. No new dependencies, finance, source Figma writes or public exports in Package E.
- Source images: six REV-01 ZIPs 212 unique active reference IDs, 16 historical reuse reference IDs; total 228. Source File Key absent, original source map reference flags historical, native Figma validation not claimed. Raw ZIPs preserved outside repo. All prior QA reports and owner approvals preserved. Upload quota failures explicitly retained; local ZIPs used as evidence for A–D.
- Prior visual deviations accepted by owner, not pixel-perfect claims. D reuse pixel diff NOT_RUN (visual/geometry review done). E isolated Chromium 6 exact RGBA, 2 Dark Dimmed deviations per prior explicit decision; new React capture gate NOT_RUN at publication.
- Current exact candidate full project formatter/lint/types/build/browser/CI pending; do not mark final DEV-02.4 ACCEPTED or open DEV-02.5 release until full gate and explicit owner decision. DEV-02.5 should expose reviewed public contracts and Storybook regression baselines; no release or merge authorized in this checkpoint.

## Outstanding production verification (not waived)

RU/KY localized production date display/input; repeated identical live announcement behavior and modal hosting; manual screen reader, Safari/other browsers and physical mobile; AT-48 NOT_RUN_APP; five moderate dependency advisories review; actual application integration and release validation. These are preserved as production gates, not asserted PASS by component QA. DEV-TOOLING-01 and finance PAUSED. No merge.

## 16.12.2026 — Package E actual runtime evidence checkpoint

Windows Evidence ZIP on 10b646bbdaf81e97c7592b8ade855cf7090fc500 verified 24/24 PNG plus commit.txt; 8 raw KY full RGBA comparisons (6 exact, 2 intended Dark Dimmed alpha 255→143), 16 normal RU/KY captures and white-probe pixels verified. Local full test transcript not supplied; current Windows Node 26.13.1 != required 24.24.0, pnpm 12.28.0. Foundation CI #300/#301 failed Check formatting (same single assertion wrap); subsequent gates NOT_RUN. Exact formatter correction only; corrected candidate CI and owner acceptance pending. [Package E raster QA and CI recovery](DEV-02.4.6-package-e-qa.md). The 220/228 accepted scope and production gates are unchanged.

## Итоговая приёмка 16.12.2026

16.12.2026. Владелец принял Package E (8/8) с документированными отклонениями и DEV-02.4 целиком. Принято 228/228 вариантов (196 новых, 16 регрессионных, 16 переиспользованных). У двух Dark Dimmed сохранено затемнение 56% вместо непрозрачного экспорта Figma. Остальные 6 совпадают по RGBA. На коммите `3f2ce98277cb0d504777ef805f243c77fb6c24f4` проверки Foundation CI [#302](https://github.com/akkunov/build-control/actions/runs/49714507904) и [#303](https://github.com/akkunov/build-control/actions/runs/49714512622) завершились успешно. В каждом запуске прошли 53/53 шага, 46/46 тестов Overlay React и проверка 8 raw и 16 runtime PNG. Квота GitHub не позволила загрузить артефакты. Архив владельца относится к 10b646b, последующая правка теста изменила только форматирование. Полный локальный прогон не подтверждён. PR №11 остаётся открытым. Разрешена подготовка DEV-02.5. Слияние и выпуск не разрешены.

Открытые проверки перед production сохраняются. Предыдущие записи отражают ход проверки.
