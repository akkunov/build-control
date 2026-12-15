# DEV-02.4.2 — Package A final QA

15.12.2026. Status: READY_FOR_OWNER_REVIEW_WITH_DEVIATIONS. Not ACCEPTED.
Runtime and candidate SHA 11f95a2a659da5d12f761530cbfc1a7937b55458. PR #11 open. Docs-only 15d4a0652e7eb1abea1c69bf8c0973d8168befc7 compared: only PROJECT-STATE, registry and source audit changed.

## Functional evidence

- GitHub push [#270](https://github.com/akkunov/build-control/actions/runs/49581647853) and PR [#271](https://github.com/akkunov/build-control/actions/runs/49581661687) success; Dialog 17/17 and Decision 17/17 each, zero failures/skips. Screenshot counts 32+48; artifact quota prevented upload. Docs-only push [#272](https://github.com/akkunov/build-control/actions/runs/49583955087) and PR [#273](https://github.com/akkunov/build-control/actions/runs/49583968126) success.
- Owner Windows PowerShell log: isolated worktree D:\app\build-control-overlay detached 11f95a2, pnpm 12.28.0, frozen install success, playwright install chromium no reported error, Dialog 17/17 (~26.05s), Decision 17/17 (~45.15s), no fail/cancel/skip/todo; screenshot count assertion passed.
- Uploaded Package-A-Evidence-20261215-220553.zip SHA-256 396749aca7b14a7121f78fbbbddee3240a00cdcd68fe9318fab7906e920bb649. Python zipfile CRC PASS; exactly 81 file entries, 80 expected named PNG (32 Dialog + 48 Decision) decoded via Pillow, commit.txt exact tested SHA. No additional files. Source archives verified SHA-256 light b151cecf3053ef06aa21fcae2a900ce16baab54ba6da5ecf78af372b18c0080b, dark 05e7f387870d50f3408ae4fa1c20a7cfcc95583ce7dd3122454579e6bce6d3dd, both CRC PASS and asset hashes match design.json (32 each). Raw ZIPs retained by owner/uploaded conversation; NOT stored in GitHub by this checkpoint. Six comparison sheets and measurement JSON produced in conversation. Historical evidence retained.

## Raster comparison

40 KY source pairs measured without scaling; 40 RU adaptations reviewed separately (no RU original). Source/candidate alpha composited on white (light) or #0F1724 (dark) for diagnostic overlap metrics; these backgrounds are analysis choices, not new token contracts. Compare common top-left rectangle only; changed % = any channel differs, MAD = mean absolute RGB channel delta (0–255). Metrics are not full-image pixel equality. All 40 KY widths match, 24 heights -1 px, 14 -2 px, 2 +22 px; 0 exact geometry and 0 exact pixels. 38/40 within 2px height. Six sheets inspected across both themes and densities. No visible content overlap in supplied captures. Full viewport/focus behavior checked by existing browser tests; no physical device or manual AT claim.

| Node | Family | Theme | Density | State | Figma | KY | RU | Overlap changed % | Overlap MAD |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: |
| 8:21512 | Dialog | light | desktop | form | 480x307 | 480x306 | 480x306 | 6.128 | 4.011 |
| 8:21549 | Dialog | light | desktop | details | 480x267 | 480x266 | 480x266 | 9.436 | 4.862 |
| 8:21585 | Dialog | light | desktop | loading | 480x307 | 480x306 | 480x306 | 33.781 | 8.761 |
| 8:21621 | Dialog | light | desktop | error | 480x415 | 480x414 | 480x414 | 7.125 | 4.805 |
| 8:21667 | Dialog | light | mobile | form | 358x387 | 358x386 | 358x386 | 6.469 | 4.374 |
| 8:21704 | Dialog | light | mobile | details | 358x335 | 358x334 | 358x334 | 9.971 | 5.216 |
| 8:21740 | Dialog | light | mobile | loading | 358x387 | 358x386 | 358x386 | 40.179 | 9.779 |
| 8:21776 | Dialog | light | mobile | error | 358x523 | 358x522 | 358x498 | 7.921 | 5.549 |
| 8:22220 | Confirmation | light | desktop | approve | 480x351 | 480x350 | 480x350 | 8.284 | 5.130 |
| 8:22299 | Confirmation | light | desktop | reject | 480x519 | 480x518 | 480x518 | 6.748 | 3.964 |
| 8:22351 | Confirmation | light | mobile | approve | 358x451 | 358x450 | 358x450 | 8.593 | 5.202 |
| 8:22430 | Confirmation | light | mobile | reject | 358x619 | 358x618 | 358x594 | 7.662 | 4.468 |
| 8:22854 | Alert Dialog | light | desktop | info | 440x202 | 440x200 | 440x200 | 5.786 | 4.254 |
| 8:22872 | Alert Dialog | light | desktop | warning | 440x202 | 440x200 | 440x200 | 6.456 | 4.690 |
| 8:22890 | Alert Dialog | light | desktop | destructive | 440x202 | 440x200 | 440x200 | 8.834 | 8.823 |
| 8:22917 | Alert Dialog | light | desktop | error | 440x202 | 440x200 | 440x200 | 6.797 | 6.519 |
| 8:22935 | Alert Dialog | light | mobile | info | 358x214 | 358x212 | 358x236 | 7.617 | 6.032 |
| 8:22953 | Alert Dialog | light | mobile | warning | 358x214 | 358x236 | 358x236 | 23.716 | 26.979 |
| 8:22971 | Alert Dialog | light | mobile | destructive | 358x270 | 358x268 | 358x292 | 9.571 | 9.652 |
| 8:22998 | Alert Dialog | light | mobile | error | 358x214 | 358x212 | 358x240 | 8.126 | 7.885 |
| 8:21868 | Dialog | dark | desktop | form | 480x307 | 480x306 | 480x306 | 5.861 | 3.953 |
| 8:21905 | Dialog | dark | desktop | details | 480x267 | 480x266 | 480x266 | 9.139 | 4.950 |
| 8:21941 | Dialog | dark | desktop | loading | 480x307 | 480x306 | 480x306 | 33.499 | 8.572 |
| 8:21977 | Dialog | dark | desktop | error | 480x415 | 480x414 | 480x414 | 6.929 | 4.741 |
| 8:22023 | Dialog | dark | mobile | form | 358x387 | 358x386 | 358x386 | 6.266 | 4.346 |
| 8:22060 | Dialog | dark | mobile | details | 358x335 | 358x334 | 358x334 | 9.749 | 5.349 |
| 8:22096 | Dialog | dark | mobile | loading | 358x387 | 358x386 | 358x386 | 39.971 | 9.622 |
| 8:22132 | Dialog | dark | mobile | error | 358x523 | 358x522 | 358x498 | 7.775 | 5.474 |
| 8:22530 | Confirmation | dark | desktop | approve | 480x351 | 480x350 | 480x350 | 8.065 | 5.318 |
| 8:22609 | Confirmation | dark | desktop | reject | 480x519 | 480x518 | 480x518 | 6.611 | 4.162 |
| 8:22661 | Confirmation | dark | mobile | approve | 358x451 | 358x450 | 358x450 | 8.444 | 5.502 |
| 8:22740 | Confirmation | dark | mobile | reject | 358x619 | 358x618 | 358x594 | 7.562 | 4.719 |
| 8:23052 | Alert Dialog | dark | desktop | info | 440x202 | 440x200 | 440x200 | 5.817 | 4.376 |
| 8:23070 | Alert Dialog | dark | desktop | warning | 440x202 | 440x200 | 440x200 | 6.505 | 4.784 |
| 8:23088 | Alert Dialog | dark | desktop | destructive | 440x202 | 440x200 | 440x200 | 8.905 | 8.824 |
| 8:23115 | Alert Dialog | dark | desktop | error | 440x202 | 440x200 | 440x200 | 6.836 | 6.389 |
| 8:23133 | Alert Dialog | dark | mobile | info | 358x214 | 358x212 | 358x236 | 7.641 | 6.057 |
| 8:23151 | Alert Dialog | dark | mobile | warning | 358x214 | 358x236 | 358x236 | 23.883 | 21.247 |
| 8:23169 | Alert Dialog | dark | mobile | destructive | 358x270 | 358x268 | 358x292 | 9.633 | 9.186 |
| 8:23196 | Alert Dialog | dark | mobile | error | 358x214 | 358x212 | 358x240 | 8.176 | 7.782 |

## Residual deviations requiring owner approval

- Dialog desktop controls fill available body width now; regression assertion passed. Dialog Details neutral Badge replaces amber source per earlier semantics; Loading disables fields/close/cancel and action while pending rather than reproducing enabled-looking Figma. All 16 KY heights -1px. Do not weaken guard.
- Confirmation: nonfinancial example work volume 100 m² replaces source amount 100 000 som; neutral badge, required marker and native multiline textarea resize affordance retained. All 8 KY heights -1px. RU mobile reject 24px shorter than KY due to text wrap. No new business validation rule.
- Alert Dialog: corrected warning/error/destructive messages and retry instead of misleading source success copy; mobile warning KY +22px vs source due to one additional line; other 14 KY heights -2px. RU mobile description/title wrapping changes height; use content-driven sizing.
- Minor border/corner/rasterization differences, including screenshot corners from layout capture; no claim that their exact cause is proven. No fixed-height compensation, no pixel-perfect classification.
- Scope limitations: PNG-only reference, Figma tree/descendant properties and file key not verified; manual screen reader/Safari/physical mobile and application AT-48 NOT_RUN. Five moderate dependency advisories remain for pre-production review. No finance effect, no Figma mutation, no merge.

Recommendation: accept 40 variants WITH_DEVIATIONS, subject to explicit owner decision. Do not label VISUAL_PASS; no new acceptance recorded. Next Package B — Drawer 16 / Bottom Sheet 12 / Popover 12 — source preflight then combined implementation, targeted tests, visual QA and Foundation CI. DEV-TOOLING-01 remains PAUSED.

## Owner decision — 15.12.2026

15.12.2026 владелец явно утвердил Package A: Dialog 16, Confirmation 8, Alert Dialog 16, всего 40/40 ACCEPTED_WITH_DEVIATIONS. Runtime/evidence SHA 11f95a2a659da5d12f761530cbfc1a7937b55458, Foundation CI #270/#271 success, Windows 34/34, 80 PNG, 40 KY comparison + 40 RU reviews. 40/40 width exact, 24 heights −1px, 14 −2px, 2 mobile Warning +22px; 0 exact geometry/pixels. Приняты документированные переносы текста, безопасные pending guards, neutral Badge, nonfinancial examples, исправленные сообщения и остаточные raster/border различия. CI #272/#273 success на docs-only 15d4a06. Владелец разрешил Package B (Drawer 16, Bottom Sheet 12, Popover 12) в FAST-TRACK-01. Не разрешены merge, изменения Figma, финансы, изменение бизнес-правил. [Final QA](../reviews/DEV-02.4.2-package-a-final-qa.md).
Historical measurements and original QA status at report creation retained. No conversion to exact VISUAL_PASS. Manual and production gates unchanged.
