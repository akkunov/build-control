# DEV-02.4.6 — Package E visual QA and CI recovery

**Принято 16.12.2026 с документированными отклонениями.** Итог приведён в конце отчёта.

16.12.2026. Historical status: VISUAL_EVIDENCE_VERIFIED_CI_PENDING_OWNER_ACCEPTANCE.

## Provenance

- Evidence: Package-E-Evidence-20261216-095625.zip, SHA-256 `5bec607917e4b7aa37710d7123a86f9108852b735064ac700028784ec230b0b5`, preserved in owner's Library (`libfile_0680ba5873648191a0089288f5264373`).
- ZIP integrity CRC PASS, 25/25 entries: 8 raw KY PNG, 16 normal runtime PNG, commit.txt; commit.txt matches `10b646bbdaf81e97c7592b8ade855cf7090fc500`. All PNG decoded unscaled.
- Original DS07 LIGHT_02(2) and DARK_02(2) ZIP SHA-256 independently reverified against specification. Original Backdrop PNG compared directly as decoded RGBA arrays.
- Owner terminal reports detached HEAD at the evidence SHA; only listed untracked files; pnpm 12.28.0, Node 26.13.1 (required 24.24.0). No local full test transcript or recorded execution Node version supplied. Local complete test execution NOT_VERIFIED; evidence contents independently audited. Do not delete untracked evidence/configs or infer a test PASS from captures.

## Raw exact-size comparison

| ID | Theme / device / state | Source RGBA | Captured RGBA | Result |
| --- | --- | --- | --- | --- |
| 8:27062 | Light desktop dimmed | 14,23,36,143 | 14,23,36,143 | Exact |
| 8:27063 | Light desktop transparent | 0,0,0,0 | 0,0,0,0 | Exact |
| 8:27064 | Light mobile dimmed | 14,23,36,143 | 14,23,36,143 | Exact |
| 8:27065 | Light mobile transparent | 0,0,0,0 | 0,0,0,0 | Exact |
| 8:27070 | Dark desktop dimmed | 15,23,36,255 | 14,23,36,143 | Intentional contract deviation |
| 8:27071 | Dark desktop transparent | 0,0,0,0 | 0,0,0,0 | Exact |
| 8:27072 | Dark mobile dimmed | 15,23,36,255 | 14,23,36,143 | Intentional contract deviation |
| 8:27073 | Dark mobile transparent | 0,0,0,0 | 0,0,0,0 | Exact |

All 8 raw images uniform, 8/8 source dimensions exact (desktop 1440×960, mobile 390×844). 6/8 exact RGBA arrays; 2/8 Dark Dimmed deviate intentionally from opaque Figma export to preserve prior approved native scrim #0F1724 at 56% alpha in both themes. No change to component styling or runtime.

## Normal runtime captures

16/16 configuration screenshots (RU/KY × Light/Dark × desktop/mobile × dimmed/transparent), all expected viewport sizes, all reviewed visually as the isolated React test fixture (not final application). At (2,2) white probe: 8 dimmed captures RGB 120,125,132 and 8 transparent captures RGB 255,255,255; all alpha 255. Matches regression gate tolerance ±2 RGB. Foreground dialog remains visible with backdrop distinction in both themes. Full pointer, focus, overflow, console/hydration and broader regression tests require successful CI, not established by PNG alone.

## CI recovery

- [Foundation CI #300](https://github.com/akkunov/build-control/actions/runs/49609253606) and [#301](https://github.com/akkunov/build-control/actions/runs/49609266764): FAIL at Check formatting; later steps NOT_RUN. Both job logs report same single Prettier hunk in scripts/overlay-react-browser.mjs at the data-hits assertion. Exact line-wrap correction applied in successor commit; no behavior changes, no reduced tests.
- Verify both push and PR CI of corrected branch HEAD; expected React suite 46 tests, 24 mandatory E PNG, other prior gates preserved. No claim of corrected CI PASS until observed.
- 220/228 accepted by owner, including 188/196 NEW + 32/32 regression/reuse. Remaining 8 require both CI and owner acceptance of documented deviations; parent DEV-02.4 not accepted, DEV-02.5 remains gated.
- Production verification unchanged: manual screen reader/Safari/physical mobile, RU/KY date input/display, repeated live announcements and modal integration, AT-48 NOT_RUN_APP, review five moderate advisories. Finance and DEV-TOOLING-01 PAUSED, no merge or source Figma mutation.

## Итоговая приёмка 16.12.2026

16.12.2026. Владелец принял Package E (8/8) с документированными отклонениями и DEV-02.4 целиком. Принято 228/228 вариантов (196 новых, 16 регрессионных, 16 переиспользованных). У двух Dark Dimmed сохранено затемнение 56% вместо непрозрачного экспорта Figma. Остальные 6 совпадают по RGBA. На коммите `3f2ce98277cb0d504777ef805f243c77fb6c24f4` проверки Foundation CI [#302](https://github.com/akkunov/build-control/actions/runs/49714507904) и [#303](https://github.com/akkunov/build-control/actions/runs/49714512622) завершились успешно. В каждом запуске прошли 53/53 шага, 46/46 тестов Overlay React и проверка 8 raw и 16 runtime PNG. Квота GitHub не позволила загрузить артефакты. Архив владельца относится к 10b646b, последующая правка теста изменила только форматирование. Полный локальный прогон не подтверждён. PR №11 остаётся открытым. Разрешена подготовка DEV-02.5. Слияние и выпуск не разрешены.

Открытые проверки перед production сохраняются. Предыдущие записи отражают ход проверки.
