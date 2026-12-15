# DEV-02.4.4 — Package C local QA and raster review

15.12.2026. Status: LOCAL_RUNTIME_PASS_VISUAL_REVIEWED_CI_PENDING. Not ACCEPTED. Runtime/evidence SHA 36278c9816a105ddb989a9c7ea03fca65735e8c9, PR #11. No merge.

## Runtime evidence

- Owner PowerShell log D:\app\build-control-overlay detached 36278c9. Prisma Client 7.8.0 generated; Prettier PASS; full pnpm typecheck PASS (4/4 Turbo tasks plus sequential tsc checks); Feedback browser 17/17, 0 fail/cancel/skip/todo, 29.346s. 16 matrix configurations and 17 state combinations per configuration, including SSR/hydration error monitoring, axe, bounds, live-region DOM updates, controlled close, disabled retry, caller-owned focus restoration and field association assertions.
- Package-C-Evidence-20261215-233049.zip SHA-256 9e44f6cc3170973b3f425c9e245bc8516b7038fb6ae8e2d51a2038d0070c117b matches PowerShell. Python zipfile CRC PASS, 137 files (136 exact expected PNG names, commit.txt exact SHA), all images decoded via Pillow. Source DS09 ZIPs both CRC PASS, 50/50 manifest SHA/byte length/dimensions and decode per archive verified again. 68 C + 32 D. Raw ZIPs retained outside repo, eight comparison sheets and measurement JSON generated in conversation.
- [CI #290 Push](https://github.com/akkunov/build-control/actions/runs/49602972082), [CI #291 PR](https://github.com/akkunov/build-control/actions/runs/49602990309): observed #290 success (48/48 success steps; active: none; failed: none); #291 in_progress (39/47 success steps; active: Test Drawer Bottom Sheet and Popover lifecycle and accessibility; failed: none). No claim of full CI success until both complete.

## Raster measurements

68 KY source pairs measured without scaling; 68 RU inspected independently (no RU original). Common top-left rectangle; source and candidate alpha composited on actual observed fixture canvas #F5F7FA or #0F1724. Transparent Message/Inline source backgrounds otherwise bias differences. Changed % means any RGB channel differs; MAD mean absolute RGB channel delta (0–255). Diagnostic values not full-image pixel equality. All 68 widths exact, all heights +1px; RU geometry equal KY for all 68. 0 exact dimensions and 0 exact pixel pairs. No visual clipping/overlap observed across eight sheets. Mean overlap changed % by family: Message 16.166, Toast 10.440, Alert 8.853, Inline 28.405; mean MAD 9.996, 5.692, 4.802, 18.121 respectively.

| Node | Family | Theme | Density | State | Figma | KY | RU | Overlap changed % | Overlap MAD |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: |
| 9:50178 | Feedback Message | light | desktop | Success | 448×40 | 448×41 | 448×41 | 14.559 | 10.04 |
| 9:50186 | Feedback Message | light | desktop | Info | 448×40 | 448×41 | 448×41 | 10.681 | 4.711 |
| 9:50195 | Feedback Message | light | desktop | Warning | 448×40 | 448×41 | 448×41 | 15.24 | 8.963 |
| 9:50204 | Feedback Message | light | desktop | Error | 448×40 | 448×41 | 448×41 | 13.951 | 9.074 |
| 9:50213 | Feedback Message | light | mobile | Success | 326×40 | 326×41 | 326×41 | 20.008 | 13.797 |
| 9:50221 | Feedback Message | light | mobile | Info | 326×40 | 326×41 | 326×41 | 14.678 | 6.474 |
| 9:50230 | Feedback Message | light | mobile | Warning | 326×40 | 326×41 | 326×41 | 20.943 | 12.318 |
| 9:50239 | Feedback Message | light | mobile | Error | 326×40 | 326×41 | 326×41 | 19.172 | 12.47 |
| 9:50366 | Toast | light | desktop | Success | 480×72 | 480×73 | 480×73 | 10.006 | 5.723 |
| 9:50384 | Toast | light | desktop | Info | 480×72 | 480×73 | 480×73 | 7.998 | 3.147 |
| 9:50402 | Toast | light | desktop | Warning | 480×72 | 480×73 | 480×73 | 10.359 | 5.262 |
| 9:50420 | Toast | light | desktop | Error | 480×72 | 480×73 | 480×73 | 9.667 | 5.374 |
| 9:50438 | Toast | light | desktop | Offline | 480×72 | 480×73 | 480×73 | 11.56 | 6.98 |
| 9:50464 | Toast | light | mobile | Success | 358×80 | 358×81 | 358×81 | 11.76 | 6.973 |
| 9:50482 | Toast | light | mobile | Info | 358×80 | 358×81 | 358×81 | 9.326 | 3.88 |
| 9:50500 | Toast | light | mobile | Warning | 358×88 | 358×89 | 358×89 | 10.995 | 5.682 |
| 9:50518 | Toast | light | mobile | Error | 358×88 | 358×89 | 358×89 | 10.253 | 5.763 |
| 9:50536 | Toast | light | mobile | Offline | 358×88 | 358×89 | 358×89 | 12.43 | 7.758 |
| 9:50814 | Alert | light | desktop | Success | 560×72 | 560×73 | 560×73 | 8.775 | 4.927 |
| 9:50832 | Alert | light | desktop | Info | 560×72 | 560×73 | 560×73 | 7.046 | 2.711 |
| 9:50850 | Alert | light | desktop | Warning | 560×124 | 560×125 | 560×125 | 6.66 | 3.792 |
| 9:50874 | Alert | light | desktop | Error | 560×124 | 560×125 | 560×125 | 8.124 | 4.682 |
| 9:50898 | Alert | light | mobile | Success | 358×80 | 358×81 | 358×81 | 11.76 | 6.973 |
| 9:50916 | Alert | light | mobile | Info | 358×80 | 358×81 | 358×81 | 9.319 | 3.874 |
| 9:50934 | Alert | light | mobile | Warning | 358×148 | 358×149 | 358×149 | 8.359 | 4.891 |
| 9:50958 | Alert | light | mobile | Error | 358×148 | 358×149 | 358×149 | 10.724 | 6.129 |
| 9:51188 | Inline Feedback | light | desktop | Success | 384×16 | 384×17 | 384×17 | 23.633 | 16.999 |
| 9:51194 | Inline Feedback | light | desktop | Info | 384×16 | 384×17 | 384×17 | 20.736 | 9.192 |
| 9:51201 | Inline Feedback | light | desktop | Warning | 384×16 | 384×17 | 384×17 | 28.923 | 17.842 |
| 9:51208 | Inline Feedback | light | desktop | Error | 384×16 | 384×17 | 384×17 | 30.908 | 20.531 |
| 9:51215 | Inline Feedback | light | mobile | Success | 326×16 | 326×17 | 326×17 | 27.837 | 20.023 |
| 9:51221 | Inline Feedback | light | mobile | Info | 326×16 | 326×17 | 326×17 | 24.425 | 10.828 |
| 9:51228 | Inline Feedback | light | mobile | Warning | 326×16 | 326×17 | 326×17 | 34.068 | 21.016 |
| 9:51235 | Inline Feedback | light | mobile | Error | 326×16 | 326×17 | 326×17 | 36.407 | 24.184 |
| 9:50262 | Feedback Message | dark | desktop | Success | 448×40 | 448×41 | 448×41 | 14.604 | 8.976 |
| 9:50270 | Feedback Message | dark | desktop | Info | 448×40 | 448×41 | 448×41 | 10.686 | 6.884 |
| 9:50279 | Feedback Message | dark | desktop | Warning | 448×40 | 448×41 | 448×41 | 15.223 | 9.24 |
| 9:50288 | Feedback Message | dark | desktop | Error | 448×40 | 448×41 | 448×41 | 13.996 | 9.473 |
| 9:50297 | Feedback Message | dark | mobile | Success | 326×40 | 326×41 | 326×41 | 20.069 | 12.334 |
| 9:50305 | Feedback Message | dark | mobile | Info | 326×40 | 326×41 | 326×41 | 14.686 | 9.46 |
| 9:50314 | Feedback Message | dark | mobile | Warning | 326×40 | 326×41 | 326×41 | 20.92 | 12.698 |
| 9:50323 | Feedback Message | dark | mobile | Error | 326×40 | 326×41 | 326×41 | 19.233 | 13.019 |
| 9:50595 | Toast | dark | desktop | Success | 480×72 | 480×73 | 480×73 | 10.026 | 5.092 |
| 9:50613 | Toast | dark | desktop | Info | 480×72 | 480×73 | 480×73 | 7.998 | 4.048 |
| 9:50631 | Toast | dark | desktop | Warning | 480×72 | 480×73 | 480×73 | 10.347 | 5.379 |
| 9:50649 | Toast | dark | desktop | Error | 480×72 | 480×73 | 480×73 | 9.711 | 5.281 |
| 9:50667 | Toast | dark | desktop | Offline | 480×72 | 480×73 | 480×73 | 11.551 | 7.124 |
| 9:50693 | Toast | dark | mobile | Success | 358×80 | 358×81 | 358×81 | 11.784 | 6.196 |
| 9:50711 | Toast | dark | mobile | Info | 358×80 | 358×81 | 358×81 | 9.333 | 4.869 |
| 9:50729 | Toast | dark | mobile | Warning | 358×88 | 358×89 | 358×89 | 10.983 | 5.769 |
| 9:50747 | Toast | dark | mobile | Error | 358×88 | 358×89 | 358×89 | 10.297 | 5.653 |
| 9:50768 | Toast | dark | mobile | Offline | 358×88 | 358×89 | 358×89 | 12.421 | 7.882 |
| 9:51000 | Alert | dark | desktop | Success | 560×72 | 560×73 | 560×73 | 8.792 | 4.398 |
| 9:51018 | Alert | dark | desktop | Info | 560×72 | 560×73 | 560×73 | 7.051 | 3.529 |
| 9:51036 | Alert | dark | desktop | Warning | 560×124 | 560×125 | 560×125 | 6.666 | 3.915 |
| 9:51060 | Alert | dark | desktop | Error | 560×124 | 560×125 | 560×125 | 8.148 | 4.742 |
| 9:51084 | Alert | dark | mobile | Success | 358×80 | 358×81 | 358×81 | 11.784 | 6.196 |
| 9:51102 | Alert | dark | mobile | Info | 358×80 | 358×81 | 358×81 | 9.326 | 4.862 |
| 9:51120 | Alert | dark | mobile | Warning | 358×148 | 358×149 | 358×149 | 8.367 | 5.004 |
| 9:51144 | Alert | dark | mobile | Error | 358×148 | 358×149 | 358×149 | 10.754 | 6.211 |
| 9:51254 | Inline Feedback | dark | desktop | Success | 384×16 | 384×17 | 384×17 | 23.747 | 15.521 |
| 9:51260 | Inline Feedback | dark | desktop | Info | 384×16 | 384×17 | 384×17 | 20.736 | 13.876 |
| 9:51267 | Inline Feedback | dark | desktop | Warning | 384×16 | 384×17 | 384×17 | 28.923 | 17.648 |
| 9:51274 | Inline Feedback | dark | desktop | Error | 384×16 | 384×17 | 384×17 | 31.071 | 21.517 |
| 9:51281 | Inline Feedback | dark | mobile | Success | 326×16 | 326×17 | 326×17 | 27.972 | 18.282 |
| 9:51287 | Inline Feedback | dark | mobile | Info | 326×16 | 326×17 | 326×17 | 24.425 | 16.345 |
| 9:51294 | Inline Feedback | dark | mobile | Warning | 326×16 | 326×17 | 326×17 | 34.068 | 20.788 |
| 9:51301 | Inline Feedback | dark | mobile | Error | 326×16 | 326×17 | 326×17 | 36.599 | 25.346 |

## Deviations and remaining gates

- Uniform +1px height of PNG; cause not established; no artificial fixed height compensation. Typography/antialiasing and icon/edge raster differences remain; composition and dimensions near source.
- Offline content intentionally avoids unverified queued writes/local persistence. Alert error uses shared KY retry label Кайталоо rather than source Кайра аракет; button width consequently differs. No automatic expiry of notifications; controlled close and actions maintained.
- Scope is standalone feedback and caller-owned focus, event priority and dismissal. Separate live regions update DOM on changed announcements; repeated identical event delivery and in-modal hosting NOT_RUN. Production integration must verify focus routing and announcement behavior; manual screen reader, Safari, physical mobile and AT-48 NOT_RUN. No claim of spoken delivery. Five moderate dependency advisories remain for pre-production review. Date display/input RU/KY mandatory release verification remains OPEN.
- Recommend scoped visual ACCEPTED_WITH_DEVIATIONS only after both mandatory CI and explicit owner approval. No new acceptance recorded. Next Package D: Skeleton 16, Error State regression 16, Loading reuse 8 and Empty State reuse 8. Source archives already contain 32 D references. No finance, no DEV-TOOLING-01, no Figma changes, no merge.

## Final CI and owner decision — 15.12.2026

15.12.2026 владелец условно утвердил Package C при успешном CI #291 на 36278c9; условие выполнено. Feedback Message 16, Toast 20, Alert 16, Inline Feedback 16, всего 68/68 ACCEPTED_WITH_DEVIATIONS. Evidence SHA 36278c9816a105ddb989a9c7ea03fca65735e8c9, Foundation CI #290/#291 success (48/48 successful job steps each; Feedback 17/17 and 136 PNG mandatory gates PASS; best-effort artifact upload quota failed in logs). Windows Prisma generation/Prettier/typecheck/Feedback 17/17 PASS; verified local ZIP 136 PNG, 68 KY and 68 RU, width exact 68/68, height +1px all, 0 exact geometry/pixels. Приняты документированные визуальные отклонения и безопасное controlled поведение. Повторные идентичные live announcements, modal-host integration, manual screen reader/Safari/physical mobile, date localization RU/KY и production AT-48 остаются обязательными открытыми проверками; не waived. Разрешён Package D — Skeleton 16, Error State regression 16, Loading reuse 8, Empty State reuse 8; previous evidence сохранить, merge запрещён. [QA](../reviews/DEV-02.4.4-package-c-qa.md).
Historical raster table and earlier observed CI status retained; this decision supersedes pending acceptance only, not exact visual or production PASS.
