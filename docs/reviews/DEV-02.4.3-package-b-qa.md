# DEV-02.4.3 — Package B local QA and raster review

15.12.2026. Status: READY_FOR_OWNER_REVIEW_WITH_DEVIATIONS. Not ACCEPTED. Tested candidate SHA 1c50cc3b1b8034f1202ebd2b271d5323c9ddee74, PR #11. Owner authorized Package B only; no merge.

## Runtime evidence

- Owner Windows PowerShell transcript: D:\app\build-control-overlay, detached 1c50cc3. Prettier PASS. Local full typecheck failed in API TS2307 missing ../generated/prisma/client.js and TS7006 implicit any tx; generate Prisma via existing pnpm db:generate then re-run typecheck. This is an observed setup gap, not proof of a component defect. CI generates Prisma before typecheck; both Check types steps already passed at observation.
- Native modal 7/7 (~5.19s), React foundation 29/29 (~22.34s), Advanced 19/19 (~40.90s), 55 tests total including parent test counts, zero failure/cancel/skip/todo in each. 16 matrix configurations, 160 state combinations, two dedicated Popover collision/anchor-removal and nested lifecycle tests.
- Uploaded Package-B-Evidence-20261215-230013.zip SHA-256 3d27a6fa99ceaf29fb6dc5a981545c8fddecd8584d42d297c5c2b40e9f32f895 exactly matches transcript. Python zipfile CRC PASS, 81 files, 80 expected named PNG decoded via Pillow, commit.txt exact full SHA. Source ZIPs LIGHT/DARK_02(2) previously verified SHA-256 in preflight; current CRC and 40 asset hashes/dimensions rechecked. Raw archives retained outside GitHub, not overwritten. Six comparison PNG sheets and package-b-measurements.json generated in conversation.
- [Push CI #282](https://github.com/akkunov/build-control/actions/runs/49595969748), [PR CI #283](https://github.com/akkunov/build-control/actions/runs/49595988983). Actual observed result: #282 success (45/45 success steps; active: none; failed: none); #283 success (45/45 success steps; active: none; failed: none). Mandatory full CI and owner gate must both be satisfied before Package C.

## Raster measurements

40 source KY pairs, RU candidates separately reviewed (no RU source). Source/candidate alpha composite on white or #0F1724 for diagnostic common top-left overlap only; no scaling. Changed % any channel differs, MAD mean absolute RGB channel delta (0–255). Not pixel equality. 30/40 exact PNG width, 10 Popover +1px; 24 heights -2px, 12 -1px, 4 -6px. 36/40 height within 2px, 26/40 exact width and height within 2px; 0 exact geometry and 0 exact pixels. DOM width assertions in owner test passed; cause of raster width rounding not established. No visible text clipping or element overlap in six comparison sheets reviewed.

| Node | Family | Theme | Density | State | Figma | KY | RU | Overlap changed % | Overlap MAD |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: |
| 8:23264 | drawer | light | desktop | details | 464x319 | 464x313 | 464x313 | 10.540 | 8.919 |
| 8:23301 | drawer | light | desktop | edit | 464x399 | 464x397 | 464x397 | 7.746 | 6.318 |
| 8:23339 | drawer | light | desktop | loading | 464x243 | 464x241 | 464x241 | 14.168 | 6.770 |
| 8:23365 | drawer | light | desktop | error | 464x243 | 464x241 | 464x241 | 10.447 | 7.738 |
| 8:23392 | drawer | light | mobile | details | 358x387 | 358x381 | 358x381 | 13.744 | 12.836 |
| 8:23429 | drawer | light | mobile | edit | 358x471 | 358x469 | 358x469 | 8.919 | 7.543 |
| 8:23467 | drawer | light | mobile | loading | 358x311 | 358x309 | 358x309 | 24.456 | 8.965 |
| 8:23493 | drawer | light | mobile | error | 358x311 | 358x309 | 358x309 | 10.870 | 8.284 |
| 8:23882 | sheet | light | desktop | actions | 420x250 | 420x248 | 420x248 | 4.066 | 3.333 |
| 8:23925 | sheet | light | desktop | details | 420x274 | 420x272 | 420x272 | 9.210 | 7.225 |
| 8:23951 | sheet | light | desktop | form | 420x302 | 420x300 | 420x300 | 9.075 | 8.654 |
| 8:24005 | sheet | light | mobile | actions | 358x294 | 358x292 | 358x292 | 4.322 | 3.643 |
| 8:24048 | sheet | light | mobile | details | 358x294 | 358x292 | 358x292 | 10.595 | 8.502 |
| 8:24074 | sheet | light | mobile | form | 358x390 | 358x388 | 358x388 | 9.095 | 9.037 |
| 8:24450 | popover | light | desktop | info | 320x118 | 321x117 | 321x117 | 12.209 | 3.016 |
| 8:24456 | popover | light | desktop | actions | 320x166 | 321x165 | 321x165 | 5.848 | 2.587 |
| 8:24480 | popover | light | desktop | filter | 320x194 | 321x193 | 320x193 | 8.042 | 4.801 |
| 8:24499 | popover | light | mobile | info | 358x126 | 359x125 | 359x125 | 11.553 | 2.999 |
| 8:24505 | popover | light | mobile | actions | 358x190 | 359x189 | 359x189 | 4.930 | 2.160 |
| 8:24529 | popover | light | mobile | filter | 358x210 | 358x209 | 358x209 | 7.174 | 4.439 |
| 8:23584 | drawer | dark | desktop | details | 464x319 | 464x313 | 464x313 | 10.578 | 9.154 |
| 8:23621 | drawer | dark | desktop | edit | 464x399 | 464x397 | 464x397 | 7.777 | 6.628 |
| 8:23659 | drawer | dark | desktop | loading | 464x243 | 464x241 | 464x241 | 14.223 | 6.817 |
| 8:23685 | drawer | dark | desktop | error | 464x243 | 464x241 | 464x241 | 10.492 | 7.571 |
| 8:23712 | drawer | dark | mobile | details | 358x387 | 358x381 | 358x381 | 13.782 | 12.349 |
| 8:23749 | drawer | dark | mobile | edit | 358x471 | 358x469 | 358x469 | 8.952 | 7.720 |
| 8:23787 | drawer | dark | mobile | loading | 358x311 | 358x309 | 358x309 | 24.511 | 8.885 |
| 8:23813 | drawer | dark | mobile | error | 358x311 | 358x309 | 358x309 | 10.914 | 8.064 |
| 8:24165 | sheet | dark | desktop | actions | 420x250 | 420x248 | 420x248 | 3.968 | 3.263 |
| 8:24208 | sheet | dark | desktop | details | 420x274 | 420x272 | 420x272 | 9.148 | 7.169 |
| 8:24234 | sheet | dark | desktop | form | 420x302 | 420x300 | 420x300 | 9.006 | 8.963 |
| 8:24288 | sheet | dark | mobile | actions | 358x294 | 358x292 | 358x292 | 4.227 | 3.526 |
| 8:24331 | sheet | dark | mobile | details | 358x294 | 358x292 | 358x292 | 10.529 | 8.326 |
| 8:24357 | sheet | dark | mobile | form | 358x390 | 358x388 | 358x388 | 9.031 | 9.164 |
| 8:24557 | popover | dark | desktop | info | 320x118 | 321x117 | 321x117 | 12.091 | 4.541 |
| 8:24563 | popover | dark | desktop | actions | 320x166 | 321x165 | 321x165 | 5.754 | 3.057 |
| 8:24587 | popover | dark | desktop | filter | 320x194 | 321x193 | 320x193 | 7.947 | 5.427 |
| 8:24606 | popover | dark | mobile | info | 358x126 | 359x125 | 359x125 | 11.464 | 4.375 |
| 8:24612 | popover | dark | mobile | actions | 358x190 | 359x189 | 359x189 | 4.864 | 2.573 |
| 8:24636 | popover | dark | mobile | filter | 358x210 | 358x209 | 358x209 | 7.098 | 4.967 |

## Deviations and follow-up

- Drawer Details -6px on all four KY combinations, other Drawer -2px. Neutral status Badge and 100 m² demo replace amber/financial text; pending guards retained, Error Retry replaces Save. Native comment resize affordance, source/React font rasterization and border/corner differences retained. No artificial fixed height compensation.
- Bottom Sheet all -2px. Details and Form financial examples replaced with work volume and planned date; required numeric Input and native date field used in fixture. Date currently displays 11/30/2026 in all RU/KY supplied screenshots rather than 30.11.2026. Not a released DatePicker; localized production date rendering must be verified before release, not waived by visual deviation acceptance.
- Popover -1px height; ten KY raster widths +1px despite DOM width regression pass. Filter initial focus outline and required marker are deliberate accessible/fixture semantics, not source equality. No separate focus trap, no modal lock.
- PNG-only references, no native Figma descendant validation; physical mobile, Safari, manual screen reader, production AT-48 NOT_RUN. Five moderate dependency advisories remain prior to production. No actual financial effects. No code change in this documentation checkpoint.
- Recommend scoped ACCEPTED_WITH_DEVIATIONS only after both CI and explicit owner approval; no new owner acceptance recorded. Next Package C — Feedback Message 16, Toast 20, Alert 16, Inline Feedback 16, after gate. DEV-TOOLING-01 and finance PAUSED, Figma read-only, no merge.

## Owner decision — 15.12.2026

15.12.2026 владелец явно утвердил Package B — Drawer 16, Bottom Sheet 12, Popover 12, всего 40/40 ACCEPTED_WITH_DEVIATIONS. Evidence SHA 1c50cc3b1b8034f1202ebd2b271d5323c9ddee74, CI #282/#283 success 45/45 steps each, Windows 55/55 browser tests, 80 PNG, 40 KY comparisons + 40 RU reviews, 30/40 exact PNG widths, 36/40 heights within 2px, 0 exact geometry/pixels. Локальный полный typecheck оставался FAIL до генерации Prisma Client; CI typecheck PASS. Приняты документированные отклонения, но обязательная проверка локализации производственного поля даты RU/KY остаётся открытой до production (native MM/DD/YYYY в fixture не является приёмкой DatePicker). Разрешён Package C — Feedback Message 16, Toast 20, Alert 16, Inline Feedback 16, FAST-TRACK-01. Предыдущие evidence сохранять, merge запрещён. [QA](../reviews/DEV-02.4.3-package-b-qa.md).
Historical report and measurements preserved. This is not exact visual PASS or production acceptance.
