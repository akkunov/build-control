# DEV-02.4.5 — Package D local QA and raster review

15.12.2026. Status: LOCAL_RUNTIME_PASS_VISUAL_REVIEWED_CI_PENDING. Not ACCEPTED. Runtime/evidence SHA 58898439f72c4f82a737406fbaaec7db6c05291a, draft PR #11. No merge.

## Runtime and archive evidence

- Owner PowerShell transcript, D:\app\build-control-overlay, detached 5889843. Prisma Client 7.8.0 generated; Prettier and full typecheck PASS (4/4 Turbo tasks, sequential tsc commands completed). System States 17/17 PASS, zero fail/cancel/skip/todo, 27.030s; 16 configurations and 192 state combinations. Source geometry, semantic colors, noninteractive aria-hidden shapes, keyboard actions, axe and hydration error monitoring. Prisma RC update notice is informational; no dependency upgrade.
- Package-D-Evidence-20261215-234653.zip SHA-256 203b07fcc07319e380bd8be2164fb0fbf105f09e1120bdf24e88275bdfd14c94 matches transcript. Python zipfile CRC PASS, 97 entries (96 exact expected PNG names and commit.txt exact SHA), all PNG decoded. DS09 LIGHT/DARK both CRC PASS, exact prior SHA-256; manifest all 50/50 PNG SHA/bytes/dimensions/decode and SHA256SUMS verified each. Raw ZIPs retained outside repo, eight comparison/reuse sheets and JSON generated in conversation.
- [CI #296 Push](https://github.com/akkunov/build-control/actions/runs/49606339383), [CI #297 PR](https://github.com/akkunov/build-control/actions/runs/49606356410): #296 in_progress (42/50 successful steps; active: Test Feedback variants and controlled announcements; failed: none); #297 in_progress (36/50 successful steps; active: Test Confirmation and Alert Dialog lifecycle and accessibility; failed: none). Full CI remains mandatory; no owner gate before both success.

## Visual measurements

Direct 32 DS09 KY pairs (16 Skeleton, 16 Error) measured common top-left RGB overlap with no scaling, alpha composited on #F5F7FA or #0F1724. Changed % any RGB channel differs, MAD mean absolute channel delta (0–255). 0/32 full-image identical. For reuse 16 source PNG read directly from historical acceptance/reference directory via GitHub, visually inspected and compared to current candidates, dimensions from validated source map/measurements. Historical reuse PNG pixel-diff not computed in this session; '-' in metric columns means NOT_RUN, not zero. Loading-refinement latest historical geometry exact; preserved historical Empty State baseline measurements separately. Current 48/48 KY widths exact, all heights +1px; 0/48 exact PNG geometry. RU same as KY for 42/48; four Loading Inline widths 117 vs 139, two mobile Network heights 211 vs 231. No visible clipping/overlap across eight reviewed sheets. No exact visual parity claim.

| Node | Family | Theme | Density | State | Figma | KY | RU | Overlap changed % | Overlap MAD |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: |
| 9:51654 | Skeleton | light | desktop | Card | 480×118 | 480×119 | 480×119 | 4.559 | .772 |
| 9:51658 | Skeleton | light | desktop | List | 480×182 | 480×183 | 480×183 | 4.825 | .713 |
| 9:51675 | Skeleton | light | desktop | Table | 480×182 | 480×183 | 480×183 | 5.271 | .756 |
| 9:51695 | Skeleton | light | desktop | Form | 480×250 | 480×251 | 480×251 | 4.227 | .623 |
| 9:51702 | Skeleton | light | mobile | Card | 358×118 | 358×119 | 358×119 | 5.246 | .846 |
| 9:51706 | Skeleton | light | mobile | List | 358×182 | 358×183 | 358×183 | 5.355 | .762 |
| 9:51723 | Skeleton | light | mobile | Table | 358×182 | 358×183 | 358×183 | 5.953 | .820 |
| 9:51743 | Skeleton | light | mobile | Form | 358×274 | 358×275 | 358×275 | 4.051 | .584 |
| 9:51757 | Skeleton | dark | desktop | Card | 480×118 | 480×119 | 480×119 | 4.559 | 1.253 |
| 9:51761 | Skeleton | dark | desktop | List | 480×182 | 480×183 | 480×183 | 4.825 | 1.031 |
| 9:51778 | Skeleton | dark | desktop | Table | 480×182 | 480×183 | 480×183 | 5.271 | 1.075 |
| 9:51798 | Skeleton | dark | desktop | Form | 480×250 | 480×251 | 480×251 | 4.227 | .857 |
| 9:51805 | Skeleton | dark | mobile | Card | 358×118 | 358×119 | 358×119 | 5.246 | 1.329 |
| 9:51809 | Skeleton | dark | mobile | List | 358×182 | 358×183 | 358×183 | 5.355 | 1.081 |
| 9:51826 | Skeleton | dark | mobile | Table | 358×182 | 358×183 | 358×183 | 5.953 | 1.140 |
| 9:51846 | Skeleton | dark | mobile | Form | 358×274 | 358×275 | 358×275 | 4.051 | .798 |
| 9:52976 | Error State | light | desktop | Network | 480×202 | 480×203 | 480×203 | 6.709 | 3.867 |
| 9:52994 | Error State | light | desktop | Server | 480×202 | 480×203 | 480×203 | 6.100 | 3.446 |
| 9:53008 | Error State | light | desktop | Not found | 480×202 | 480×203 | 480×203 | 5.353 | 2.909 |
| 9:53021 | Error State | light | desktop | Forbidden | 480×202 | 480×203 | 480×203 | 5.599 | 3.265 |
| 9:53034 | Error State | light | mobile | Network | 358×230 | 358×231 | 358×211 | 7.467 | 4.420 |
| 9:53052 | Error State | light | mobile | Server | 358×210 | 358×211 | 358×211 | 7.402 | 4.352 |
| 9:53066 | Error State | light | mobile | Not found | 358×210 | 358×211 | 358×211 | 6.435 | 3.660 |
| 9:53079 | Error State | light | mobile | Forbidden | 358×210 | 358×211 | 358×211 | 6.756 | 4.119 |
| 9:53116 | Error State | dark | desktop | Network | 480×202 | 480×203 | 480×203 | 6.749 | 4.277 |
| 9:53134 | Error State | dark | desktop | Server | 480×202 | 480×203 | 480×203 | 6.126 | 3.713 |
| 9:53148 | Error State | dark | desktop | Not found | 480×202 | 480×203 | 480×203 | 5.381 | 3.228 |
| 9:53161 | Error State | dark | desktop | Forbidden | 480×202 | 480×203 | 480×203 | 5.639 | 3.583 |
| 9:53174 | Error State | dark | mobile | Network | 358×230 | 358×231 | 358×211 | 7.507 | 4.789 |
| 9:53192 | Error State | dark | mobile | Server | 358×210 | 358×211 | 358×211 | 7.435 | 4.601 |
| 9:53206 | Error State | dark | mobile | Not found | 358×210 | 358×211 | 358×211 | 6.476 | 3.977 |
| 9:53219 | Error State | dark | mobile | Forbidden | 358×210 | 358×211 | 358×211 | 6.808 | 4.434 |
| 9:51556 | Loading | light | desktop | Inline | 139×36 | 139×37 | 117×37 | - | - |
| 9:51561 | Loading | light | desktop | Page | 480×146 | 480×147 | 480×147 | - | - |
| 9:51573 | Loading | light | mobile | Inline | 139×36 | 139×37 | 117×37 | - | - |
| 9:51578 | Loading | light | mobile | Page | 358×146 | 358×147 | 358×147 | - | - |
| 9:51607 | Loading | dark | desktop | Inline | 139×36 | 139×37 | 117×37 | - | - |
| 9:51612 | Loading | dark | desktop | Page | 480×146 | 480×147 | 480×147 | - | - |
| 9:51624 | Loading | dark | mobile | Inline | 139×36 | 139×37 | 117×37 | - | - |
| 9:51629 | Loading | dark | mobile | Page | 358×146 | 358×147 | 358×147 | - | - |
| 9:51862 | Empty State | light | desktop | No data | 480×202 | 480×203 | 480×203 | - | - |
| 9:51879 | Empty State | light | desktop | No results | 480×202 | 480×203 | 480×203 | - | - |
| 9:51906 | Empty State | light | mobile | No data | 358×210 | 358×211 | 358×211 | - | - |
| 9:51923 | Empty State | light | mobile | No results | 358×210 | 358×211 | 358×211 | - | - |
| 9:51973 | Empty State | dark | desktop | No data | 480×202 | 480×203 | 480×203 | - | - |
| 9:51990 | Empty State | dark | desktop | No results | 480×202 | 480×203 | 480×203 | - | - |
| 9:52017 | Empty State | dark | mobile | No data | 358×210 | 358×211 | 358×211 | - | - |
| 9:52034 | Empty State | dark | mobile | No results | 358×210 | 358×211 | 358×211 | - | - |

## Deviations and gates

- Uniform +1px screenshot height. Skeleton browser height assertions exact to source; cause of raster discrepancy unproven. Minor corner/border/antialiasing differences; Skeleton static and noninteractive. No fixed-height compensation.
- Error State uses existing EmptyState, source-specific icons and safe retry/back callbacks. RU mobile Network one line shorter; inline Loading RU intrinsically narrower. Reused Empty/Loading rendered source-grounded copy and correct 40/48 action sizing; no change to accepted components. No new production business actions.
- Manual screen reader/Safari/physical mobile, repeated identical announcements and modal hosting integration, production date RU/KY display/input, AT-48 and five moderate dependency advisory review remain mandatory open production gates. PNG-only source limitations remain. Finance and DEV-TOOLING-01 PAUSED.
- Recommend scoped acceptance with documented deviations only after both full CI and explicit owner decision. No Package E authorization yet; 8 Backdrop source PNG already in DS07_02 archives. No merge.

## Final CI and owner decision — 15.12.2026

15.12.2026 владелец условно утвердил Package D при успешных CI #296/#297 на 5889843; условие выполнено. Skeleton 16 NEW, Error State 16 regression, Loading 8 + Empty State 8 reuse, всего 48/48 ACCEPTED_WITH_DEVIATIONS. Evidence SHA 58898439f72c4f82a737406fbaaec7db6c05291a, оба Foundation CI success (51/51 steps each; System States 17/17, mandatory 96 PNG PASS; best-effort artifact upload quota failed), Windows Prisma/Prettier/typecheck/System States 17/17 PASS, verified 96 PNG, 32 direct source pairs + 16 historical reference visual/geometry checks, 48 RU; 48/48 KY exact width, all heights +1px, reused pixel diff NOT_RUN. Приняты документированные отклонения и переиспользование без изменения принятых компонентов. Обязательные production-проверки остаются OPEN. Разрешены Package E — Backdrop 8 и consolidated DEV-02.4 audit, FAST-TRACK-01; merge запрещён. [QA](../reviews/DEV-02.4.5-package-d-qa.md).
Historical measurements and prior CI snapshot preserved. No production or exact pixel PASS implied.
