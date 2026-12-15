# DEV-02.4.3 — FAST-TRACK-01 Package B: Advanced Overlay

15.12.2026. Owner authorized Package B after Package A ACCEPTED_WITH_DEVIATIONS (40/40, evidence SHA 11f95a2, CI #270/#271). PR #11 remains draft, no merge. No changes to previously accepted visual evidence. This specification covers internal UI only, not domain actions or public export.

## Source preflight

40 active root IDs mapped directly from DEV-02.4-overlay-map.json at f04a5e0. Both themes, desktop/mobile, all root padding 16, gap 16, radius 12, stroke 1. 16 Drawer (Details/Edit/Loading/Error); 12 Bottom Sheet (Actions/Details/Form); 12 Popover (Info/Actions/Filter). The original map is historical and remains unchanged. The source heights are diagnostic references, not fixed CSS heights.

| ID | Family | Theme | Density | State | Source width × height |
| --- | --- | --- | --- | --- | --- |
| 8:23264 | Drawer | light | desktop | Details | 464 × 319 |
| 8:23301 | Drawer | light | desktop | Edit | 464 × 399 |
| 8:23339 | Drawer | light | desktop | Loading | 464 × 243 |
| 8:23365 | Drawer | light | desktop | Error | 464 × 243 |
| 8:23392 | Drawer | light | mobile | Details | 358 × 387 |
| 8:23429 | Drawer | light | mobile | Edit | 358 × 471 |
| 8:23467 | Drawer | light | mobile | Loading | 358 × 311 |
| 8:23493 | Drawer | light | mobile | Error | 358 × 311 |
| 8:23584 | Drawer | dark | desktop | Details | 464 × 319 |
| 8:23621 | Drawer | dark | desktop | Edit | 464 × 399 |
| 8:23659 | Drawer | dark | desktop | Loading | 464 × 243 |
| 8:23685 | Drawer | dark | desktop | Error | 464 × 243 |
| 8:23712 | Drawer | dark | mobile | Details | 358 × 387 |
| 8:23749 | Drawer | dark | mobile | Edit | 358 × 471 |
| 8:23787 | Drawer | dark | mobile | Loading | 358 × 311 |
| 8:23813 | Drawer | dark | mobile | Error | 358 × 311 |
| 8:23882 | Bottom Sheet | light | desktop | Actions | 420 × 250 |
| 8:23925 | Bottom Sheet | light | desktop | Details | 420 × 274 |
| 8:23951 | Bottom Sheet | light | desktop | Form | 420 × 302 |
| 8:24005 | Bottom Sheet | light | mobile | Actions | 358 × 294 |
| 8:24048 | Bottom Sheet | light | mobile | Details | 358 × 294 |
| 8:24074 | Bottom Sheet | light | mobile | Form | 358 × 390 |
| 8:24165 | Bottom Sheet | dark | desktop | Actions | 420 × 250 |
| 8:24208 | Bottom Sheet | dark | desktop | Details | 420 × 274 |
| 8:24234 | Bottom Sheet | dark | desktop | Form | 420 × 302 |
| 8:24288 | Bottom Sheet | dark | mobile | Actions | 358 × 294 |
| 8:24331 | Bottom Sheet | dark | mobile | Details | 358 × 294 |
| 8:24357 | Bottom Sheet | dark | mobile | Form | 358 × 390 |
| 8:24450 | Popover | light | desktop | Info | 320 × 118 |
| 8:24456 | Popover | light | desktop | Actions | 320 × 166 |
| 8:24480 | Popover | light | desktop | Filter | 320 × 194 |
| 8:24499 | Popover | light | mobile | Info | 358 × 126 |
| 8:24505 | Popover | light | mobile | Actions | 358 × 190 |
| 8:24529 | Popover | light | mobile | Filter | 358 × 210 |
| 8:24557 | Popover | dark | desktop | Info | 320 × 118 |
| 8:24563 | Popover | dark | desktop | Actions | 320 × 166 |
| 8:24587 | Popover | dark | desktop | Filter | 320 × 194 |
| 8:24606 | Popover | dark | mobile | Info | 358 × 126 |
| 8:24612 | Popover | dark | mobile | Actions | 358 × 190 |
| 8:24636 | Popover | dark | mobile | Filter | 358 × 210 |

Original corrected DS07_02 archives historically verified in REV-01; current raw files not found in mounted files/Library search:
- DEV-02.4_DS07_LIGHT_02(1).zip — SHA-256 49258e6fbcf83cc0edea4cd636ce9d5ad201bb041c138a9f4045599b9956d08d
- DEV-02.4_DS07_DARK_02(1).zip — SHA-256 e49590424de80f41fa9a4a21223a6fa5b77e8d582cf297524aaa11483f36be28

Require direct CRC, manifest SHA/dimensions, 40 root PNG coverage and visual hierarchy before final family calibration. Descendant-level current validation pending; earlier hydrated source audit preserved. Eight nested Menu Item references allowed internally as already approved, not a separate public family. Drawer 4 and Bottom Sheet 8 historic money-string candidates must not be copied into runtime fixtures.

## Architecture and execution

1. Modal placement extension: opt-in internal OverlaySurface placement center/end/bottom. Default center unchanged; drawer aligns logical inline-end and block-start with existing 16px gutter, bottom sheet aligns block-end centered. This is a provisional runtime placement decision, not inferred Figma screen position from isolated component PNG. Preserve max viewport bounds, panel scrolling, native top layer, focus/stack/scroll lock and controlled dismiss. No swipe-to-dismiss requirement from source; do not invent gesture-only behavior.
2. Drawer: modal composition using shared OverlayHeader/Footer and existing content/field primitives. Width 464 desktop / 358 mobile; content-driven height. Details/Edit/Loading/Error; caller-owned form and transitions; pending disables all dismiss/actions and inputs, explicit retry and focus management. Bottom Sheet: modal composition sharing edge primitive, 420/358 widths; Actions/Details/Form, explicit close and controlled submit. Preserve underlying parent focus/scroll. Source-specific composition after PNG review.
3. Popover: nonmodal anchored surface, 320/358 widths. No scroll lock, no separate focus trap; existing document stack and descendant host when opened in modal. Native popover feasibility spike first (top layer, ancestor dismissal, event ordering, Escape propagation and focus restoration). Need explicit owner-controlled open/dismiss, viewport collision/flip/shift on resize/scroll, anchor removal, disabled actions and keyboard interaction. Use semantic buttons/list or dialog region according to content, not role=menu without complete menu keyboard model. No body portal over a native modal; no new dependency without review.
4. All 10 states across 16 RU/KY × Light/Dark × desktop/mobile × 1440/320 configs; 80 candidate PNG at reference viewport. Targeted regressions for position, short viewport scroll, nested lifecycle, safe pending, keyboard/pointer dismissal, Popover collision/anchor lifecycle, SSR/hydration, axe, no overflow. Full Foundation CI push and PR, 40 source comparisons and 40 RU reviews, owner approval of any deviations. No package C before gate.

## First implementation checkpoint

Added internal placement to OverlaySurface, default center. CSS native dialog diagnostic on Chromium 144.0.7559.96, 320×320 / 390×844 / 1440×844, center/end/bottom: 9/9 PASS for geometry; at 320×320 content scrolls inside panel. Isolated HTML/CSS test, not React or full project PASS. Added actual React browser regression to existing test:overlay:react (6 edge placement configurations, outside close, focus restore, scroll unlock). Existing tests unchanged. Pinned local pnpm unavailable; new project-level gate NOT_RUN. Drawer, Bottom Sheet and Popover full compositions remain TODO. CI on new candidate pending. Figma read-only and finance/DEV-TOOLING-01 PAUSED. No public exports, new dependencies or workflow weakening.

## Source recovery and batch candidate

15.12.2026. Owner uploaded LIGHT_02(2) and DARK_02(2), SHA-256 exact REV-01 match. Python CRC, 25/25 SHA256SUMS each, asset bytes/dimensions/PNG decode 24/24 each. 40 active + 8 Backdrop retained; no native tree or File Key in PNG-only exports. Light/Dark compositions inspected. Drawer: header, details (badge/type/volume/responsible), edit (select/textarea counter), loading/error message and footer. Bottom Sheet: 40×4 visual handle, header, three action rows or details+acknowledge or two-field form; nonfinancial work quantity and planned date replace payment example. Popover: heading/info text, two action rows or select/apply. Reuse existing semantic colors, native fields, no money text or data effects. Numeric Input and fixture date field are provisional adaptations of source composite controls, not new public DS families.

Chromium 144.0.7559.96 isolated native manual Popover feasibility: standalone show/focus/no lock, nested show/focus/top-layer hit succeeded; after parent dialog.close(), child :popover-open remained true although invisible (0 client rects); explicit hide cleared it. Candidate adds parent readiness, explicit stack/session cleanup, anchor validity/observer, viewport collision, capture Escape/pointer dismissal and reuse parent modal Tab cycle. No independent trap or lock. React/TS/browser integration not yet executed locally. See review. Full candidate includes 16 configurations × 10 states, 80 reference captures, standalone collision/removal and nested cleanup tests. CI #274/#275 success; #276/#277 formatting failed, exact reported expression fixed; later gates pending. No changes to accepted A components except additive internal foundation context accessor. No dependency change, no merge, no visual acceptance.

## Package B local QA — 15.12.2026

Local Windows at 1c50cc3: Prettier PASS, Modal 7/7, React 29/29, Advanced 19/19, total 55/55, no failed/skipped; full local typecheck FAIL (missing generated Prisma client TS2307 and consequent TS7006), CI Generate Prisma client and Check types passed in both jobs at observed snapshot. ZIP 80/80 PNG decoded and commit.txt exact. 40 KY pairs measured, 40 RU reviewed, 30/40 PNG widths exact, 10 Popover +1px; heights 24 -2px, 12 -1px, 4 Drawer Details -6px; 36/40 height within 2px; 0 exact geometry/pixels. #282 success (45/45 success steps; active: none; failed: none); #283 success (45/45 success steps; active: none; failed: none). READY_FOR_OWNER_REVIEW_WITH_DEVIATIONS, no acceptance. Native date field renders 11/30/2026 in supplied Windows screenshots for RU and KY, not the localized DD.MM.YYYY source format. It is a test-only composition, not a public date control; verify locale-specific production date display before release, not waived. [QA report](../reviews/DEV-02.4.3-package-b-qa.md). No merge.

## Owner acceptance — 15.12.2026

15.12.2026 владелец явно утвердил Package B — Drawer 16, Bottom Sheet 12, Popover 12, всего 40/40 ACCEPTED_WITH_DEVIATIONS. Evidence SHA 1c50cc3b1b8034f1202ebd2b271d5323c9ddee74, CI #282/#283 success 45/45 steps each, Windows 55/55 browser tests, 80 PNG, 40 KY comparisons + 40 RU reviews, 30/40 exact PNG widths, 36/40 heights within 2px, 0 exact geometry/pixels. Локальный полный typecheck оставался FAIL до генерации Prisma Client; CI typecheck PASS. Приняты документированные отклонения, но обязательная проверка локализации производственного поля даты RU/KY остаётся открытой до production (native MM/DD/YYYY в fixture не является приёмкой DatePicker). Разрешён Package C — Feedback Message 16, Toast 20, Alert 16, Inline Feedback 16, FAST-TRACK-01. Предыдущие evidence сохранять, merge запрещён. [QA](../reviews/DEV-02.4.3-package-b-qa.md).
