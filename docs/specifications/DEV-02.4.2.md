# DEV-02.4.2 — Dialog, Confirmation & Alert Dialog

15.12.2026. DEV-02.4.1 accepted on 65d6c4b (Foundation CI #178/#179, 31/31 each). Owner authorized next slice; no merge or finance authorization. Scope 64 active: Overlay Header 8, Overlay Footer 16, Dialog 16, Confirmation 8, Alert Dialog 16. Four Confirm payment variants excluded (8:22262, 8:22393, 8:22572, 8:22703). Source map [DEV-02.4](../reviews/DEV-02.4-overlay-map.json); original evidence preserved. 64 PNG source files rechecked locally by SHA-256 and dimensions against REV-01; raw references not yet in GitHub.

## Slices

| Slice | Family | Active | Status |
| --- | --- | ---: | --- |
| DEV-02.4.2a | Header / Footer | 24 | IMPLEMENTED_PENDING_CI |
| DEV-02.4.2b | Dialog Form / Details / Loading / Error | 16 | TODO |
| DEV-02.4.2c | Confirmation Approve work / Reject work | 8 | TODO |
| DEV-02.4.2d | Alert Dialog Info / Warning / Destructive / Error | 16 | TODO |

All families use internal native OverlaySurface, existing controls and shared composition. No duplicate stack/focus/scroll lock/dismissal. No domain operations in UI, no financial workflow or money demo text. Controlled state and all labels from caller; RU/KY runtime. Destructive and alert dialogs default to no outside dismissal; safe initial focus for irreversible actions; async actions disabled while pending, explicit error and retry, no automatic acceptance on completion. Final family API and exact visual calibration still to be developed. Figma remains read-only.

## Shared chrome source contract

Header Default / No close; title 20/28 weight 600, description 12/16 weight 400, gap 4 between lines, 8 between heading and close. IconButton secondary 40 desktop / 48 mobile, source baseline widths 448/326. Footer default/loading/destructive/single action, desktop horizontal end alignment; mobile vertical stacked secondary then primary. Button 40/48, gap 8, expected mobile two actions 104 and single 48, desktop 40. Widths are reference fixture widths, not mandatory component sizes; wrap long labels, no fixed height. Loading preserves caller text next to spinner and disables primary only; secondary may be disabled explicitly. Existing source KY labels for calibration, translated RU alternatives. No semantic color additions or generated token changes.

## Implementation and test gates

Internal OverlayHeader/OverlayFooter in overlay-chrome.tsx and CSS module. Existing Button/IconButton, icon_x, icon_loader_circle and design typography tokens. Action callbacks explicit; optional form/submit support. Not publicly exported before gate. Added overlay i18n namespace with RU/KY parity and localized fixture. Browser command pnpm test:overlay:chrome covers all six chrome states per density across RU/KY and Light/Dark, 1440 reference widths and 320 responsive layout, geometry, loading semantics and callback behavior, axe, screenshot captures. SSR/hydration fixture uses actual React package. Captures are candidates, not Figma pixel acceptance. Full Foundation CI required and previous gates retained. Local dependencies unavailable, new browser gate NOT_VERIFIED. Family-specific raw PNG comparison, manual screen reader and production AT-48 remain pending; no public API or dependency expansion. No merge.

## DEV-02.4.2a — QA checkpoint

15.12.2026. Foundation CI #206/#207 at 421db1a reached the new Overlay Chrome gate: all previous gates (format, lint, typecheck, full build, existing regression, Foundation) succeeded; chrome 1440 passed RU/KY × Light/Dark (4/4), 320 failed 4/4 at document overflow assertion. Node aggregate 4 pass / 5 fail including parent test. Isolated real Chromium reproduction of the fixture grid (explicit 448/326 px widths with percentage max-width in an implicit auto track): viewport 320, track 448, document scrollWidth 464; after gridTemplateColumns minmax(0, 1fr), track 288, scrollWidth 320. Applied to outer and inner fixture grids in a18baf3, no overflow hiding and unchanged browser assertion. This local CSS reproduction is not full React acceptance.

Source: 24/24 original Header/Footer PNG reverified from the two DS07_01 corrected archives, manifest SHA-256/dimensions, PNG decode and descendant source node geometry/text. Local reference bundle DEV-02.4.2a-reference.zip, SHA-256 855e0737724a78e48f56690a16fbf47372e24bca196b0b41487c97e69c87b728, 24 PNG + manifest, 25 verified SHA256SUMS entries. KY original labels match catalog; RU is adaptation. Source PNG backgrounds transparent; compare composited on candidate underlay at native reference width, no scaling. Two duplicate cross-theme source groups: Single action desktop 8:21151 / 8:21263 and mobile 8:21199 / 8:21311, identical PNG bytes. Treat as source finding, do not force Light paint in Dark without approved semantic review.

Capture step moved before interactions with neutral pointer and blur (0699dfe); pinned GitHub upload-artifact action ea165f8d65b6e75b540449e92b4886f43607fa02, 30-day retention, SHA/attempt artifact name and mandatory 48 PNG count on successful test (c9b6d98); only generated fixture PNGs uploaded. CI #209/#210 on c9b6d98 failed format on a trailing blank line; exact formatter diff corrected 7a698a0. Actual React candidates not yet downloaded or compared; visual QA NOT_RUN. No product UI or Foundation code changes in this checkpoint, no dependencies/lockfile/Figma changes, no merge, Dialog implementation not started. Final CI on latest SHA required.
