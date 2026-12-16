# DEV-02.4.6 — FAST-TRACK-01 Package E: Backdrop and consolidated audit

**Принято 16.12.2026 с документированными отклонениями.** Итог приведён в конце отчёта.

15.12.2026. Package D accepted by owner after CI #296/#297 success on 5889843. Package E authorized, eight NEW Backdrop reference IDs and consolidated DEV-02.4 audit. No merge or DEV-02.5 release authorization implied.

## Source and approved runtime

DS07 LIGHT_02(2) SHA-256 49258e6fbcf83cc0edea4cd636ce9d5ad201bb041c138a9f4045599b9956d08d and DARK_02(2) e49590424de80f41fa9a4a21223a6fa5b77e8d582cf297524aaa11483f36be28 exact REV-01. CRC PASS, all 24/24 manifest PNG byte length/hash/dimensions and decode each, SHA256SUMS 25/25 each. Eight Backdrop PNG uniform RGBA. Figma source File Key null, PNG-only. Light source red channel 14, not 15, after alpha quantization. Dark source alpha 255. Owner-approved REV-01/DEV-02.4.1 contract dimmed primitive #0F1724 56% in both themes, transparent alpha 0. Existing OverlaySurface native ::backdrop CSS complies; do not change runtime or create redundant component. Transparent still blocks underlying modal input. Native nested dimmed layers retain established composition.

## Isolated native diagnostic

Chromium 144.0.7559.96, minimal actual native dialog and CSS mirroring existing semantic scrim rule, transparent canvas and content suppressed only for capture. Eight viewport/theme/scrim captures compared directly to original PNG bytes after RGBA decoding, no scaling. All dimensions exact, 6/8 exact pixel arrays, 2/8 intentional Dark Dimmed alpha deviations. This is NOT a full React run.

| ID | Theme | Density | State | Size | Source RGBA | Isolated Chromium RGBA | Comparison |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 8:27062 | light | desktop | Dimmed | 1440×960 | 14,23,36,143 | 14,23,36,143 | Exact RGBA |
| 8:27063 | light | desktop | Transparent | 1440×960 | 0,0,0,0 | 0,0,0,0 | Exact RGBA |
| 8:27064 | light | mobile | Dimmed | 390×844 | 14,23,36,143 | 14,23,36,143 | Exact RGBA |
| 8:27065 | light | mobile | Transparent | 390×844 | 0,0,0,0 | 0,0,0,0 | Exact RGBA |
| 8:27070 | dark | desktop | Dimmed | 1440×960 | 15,23,36,255 | 14,23,36,143 | Intentional alpha deviation |
| 8:27071 | dark | desktop | Transparent | 1440×960 | 0,0,0,0 | 0,0,0,0 | Exact RGBA |
| 8:27072 | dark | mobile | Dimmed | 390×844 | 15,23,36,255 | 14,23,36,143 | Intentional alpha deviation |
| 8:27073 | dark | mobile | Transparent | 390×844 | 0,0,0,0 | 0,0,0,0 | Exact RGBA |

## Target gate

Extend existing pnpm test:overlay:react, preserve every previous assertion. 16 new matrix subtests (RU/KY × Light/Dark × 1440×960 and 390×844 × dimmed/transparent), 17 Node test count including parent; expected full React suite 46 tests. Actual normal viewport screenshots 16, plus 8 KY-only isolated native layer PNG at exact source sizes (language-independent scrim). Check all isolated pixel arrays uniform, exact alpha143/0, dimmed RGB ±1 quantization tolerance from primitive, transparent zero RGBA. Composite on white probe, no underlying pointerdown, outside close, focus restore, lock cleanup and no console/hydration errors. Temporary screenshot-only CSS removes other paint/outline without changing ::backdrop; normal screenshot first. Mandatory CI count 8 raw + 16 runtime; best-effort upload separate. Local command: BC_BACKDROP_ARTIFACTS=<new directory> pnpm test:overlay:react. Full React candidate execution and raw PNG comparison pending; do not call isolated diagnostic a final runtime PASS.

Consolidated scope and final acceptance: [audit](../reviews/DEV-02.4-consolidated-audit.md). 188/196 new accepted, 32/32 regression/reuse accepted, Backdrop 8 pending final CI/evidence and owner decision. DEV-02.4 parent remains TODO until gate; DEV-02.5 separate release gate. Mandatory production date RU/KY, repeated identical live announcements and modal hosting integration, manual screen reader/Safari/physical mobile, AT-48, dependency advisory review remain open. Finance and DEV-TOOLING-01 PAUSED, Figma read-only, no new dependencies, no merge.

## 16.12.2026 — owner Evidence receipt and CI recovery

Windows Evidence ZIP on 10b646bbdaf81e97c7592b8ade855cf7090fc500 verified 24/24 PNG plus commit.txt; 8 raw KY full RGBA comparisons (6 exact, 2 intended Dark Dimmed alpha 255→143), 16 normal RU/KY captures and white-probe pixels verified. Local full test transcript not supplied; current Windows Node 26.13.1 != required 24.24.0, pnpm 12.28.0. Foundation CI #300/#301 failed Check formatting (same single assertion wrap); subsequent gates NOT_RUN. Exact formatter correction only; corrected candidate CI and owner acceptance pending. [Detailed visual QA](../reviews/DEV-02.4.6-package-e-qa.md). No runtime changes or new approval.

## Итоговая приёмка 16.12.2026

16.12.2026. Владелец принял Package E (8/8) с документированными отклонениями и DEV-02.4 целиком. Принято 228/228 вариантов (196 новых, 16 регрессионных, 16 переиспользованных). У двух Dark Dimmed сохранено затемнение 56% вместо непрозрачного экспорта Figma. Остальные 6 совпадают по RGBA. На коммите `3f2ce98277cb0d504777ef805f243c77fb6c24f4` проверки Foundation CI [#302](https://github.com/akkunov/build-control/actions/runs/49714507904) и [#303](https://github.com/akkunov/build-control/actions/runs/49714512622) завершились успешно. В каждом запуске прошли 53/53 шага, 46/46 тестов Overlay React и проверка 8 raw и 16 runtime PNG. Квота GitHub не позволила загрузить артефакты. Архив владельца относится к 10b646b, последующая правка теста изменила только форматирование. Полный локальный прогон не подтверждён. PR №11 остаётся открытым. Разрешена подготовка DEV-02.5. Слияние и выпуск не разрешены.

Открытые проверки перед production сохраняются. Предыдущие записи отражают ход проверки.
