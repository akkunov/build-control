# DEV-03.2 — Package A checkpoint

Status: PARTIAL_NATIVE_AUDIT. Baseline main 9fd3a0a38997130f6db19c8291b669cbf288452a; Foundation CI #341 success. Owner approved refinement without merge.

## Native measurements

Read-only DS08 file 8nFkMjwsxsNKbEZ0WgTU5j, node 23:48304: header 1368×64, horizontal padding 24, vertical padding 8, gap 12, icon controls 40×40 radius 8, icons 20×20, search 320×40, role Inter Regular 14/20, avatar 32×32. Node 23:48211: collapsed sidebar 72×960, padding horizontal 12 vertical 16, gap 8, rail items 48×48 radius 8, icons 24×24.

Dark native resolved colors: surface #17212E, border #35465B, control border #8193A9, secondary text #B8C6D8, active surface #1C3356, active text #93C5FD, brand #2563EB. Map to existing semantic tokens before changing CSS.

Historical native evidence DEV-03.1-ds08-native.json retained: expanded director 23:49897 sidebar 224×960, brand 198×36, nav rows 198×36 or 40, account 198×36, header 1216×64. Mobile director 23:50071 header 390×82, bottom navigation 390×70. Historical geometry is not a fresh live measurement.

## Limitations and decisions

Figma Starter MCP quota exhausted before expanded/mobile detail read. No Figma mutation. Preserve accessible target sizes and wrapping; do not blindly reduce interactive targets to reference row heights. Finance excluded under BUS-05. Search/profile/notifications preview-only. Exact parity, React implementation and regression tests NOT_RUN. Next: inspect React source, map semantic tokens, implement shared shell and compact preferences with existing components; verify all existing configurations and add targeted tests. No merge.

## Refinement candidate

Remaining code grouped in one commit on parent `ee2a3daefc12dc9065f4cabbdfb213b7ac2db183`. Header toggle, 320px desktop section search, compact native icon selects (40px outer targets), role/avatar, permitted notifications link only; no identity or notification service. Search filters the existing permitted menu, not business records. Mobile keeps the existing bottom navigation and hides desktop search. Expanded targets stay at least 44px rather than shrinking to native 36px; collapsed 48px targets with 24px icons. No new routes. New RU/KY search labels require owner linguistic review. Figma native quota remains exhausted; exact comparison and new screenshots pending.

Existing 96 configurations, 32 axe and screenshots, navigation and finance exclusion checks retained, with added compact-control geometry, search and preference persistence checks. FAST-TRACK-02 runner added (`pnpm qa:shell`). Remote CI, full browser regression and visual/linguistic acceptance NOT_RUN at publication; no merge. Production IAM, manual screen reader, Safari, physical device and AT-48 not validated. Historical evidence unchanged.

Local isolated source preflight on Node 24.24.0: navigation unit test 2/2 PASS (35 routes), `node --check` both QA and browser scripts PASS. Dependency-backed lint/typecheck/build/browser and exact visual parity not run in this environment (pnpm 11.25.0 differs from required 12.28.0).

### Local QA format gate

Owner run on candidate `64483124ffc79d5a93acf3f1c3f73461eefaa80b`: format FAIL; Prettier reported only scripts/local-qa.mjs. Evidence BC-DEV-03.2-EQaxmf retained by owner. Foundation CI #350 failed; job log endpoint returned BlobNotFound, individual failure reasons not confirmed. Corrective candidate reformats the runner without weakening the gate. Re-run required; remaining steps NOT_RUN.

## Local evidence and owner-directed Enterprise polish

Owner supplied DEV-03.2-Evidence-9xaGwn.zip for `72150da6a9b5fdc0821dedd29a55e446534fe668`. Independently verified report and manifest SHA, all seven log and 32 PNG hashes, 96 audit records, 32 axe runs with zero violations. Local QA 7/7 PASS on that SHA only. Foundation CI #351/#352 failed; jobs have no listed steps and log download returned BlobNotFound, cause unconfirmed. Preserve original archive; no substitution of local PASS for full CI.

Owner selected first Modern Enterprise sidebar reference (Untitled UI as inspiration), requested Header/Sidebar only; no replacement of existing DS. Existing branch and draft PR #14 retained. The follow-up candidate adds a localized navigation label, structured cabinet footer, visible active-route accent and clear selected hover state, desktop current-section title at >=1024 px, and compact action hover feedback. Existing sizes, semantic tokens, role navigation, finance exclusions, preferences, mobile bottom navigation and existing tests retained; new current-section assertions in the 96-configuration test. No new dependencies, services, mock identities, Figma mutation or merge. New candidate QA and exact visual review remain NOT_RUN until verified.

## Owner visual correction — own DS-08 cabinet reference

Owner rejected visual direction of `1752304727c644e0d98648cc9676cd21286fea50` and supplied `image(20261216-095743).webp` as the authoritative visual reference for Header/Sidebar. Screenshot is an owner-provided finance cabinet; only the shared shell is in scope. No finance screens/routes/data/operations implemented. Restored reference layout: brand and localized construction-management subtitle, uppercase workspace label, plain selected navigation surface (no accent stripe), bottom role/brand block and text collapse button, header collapse icon then 320px section search at left, role/allowed notifications/avatar at right, with existing compact language/theme controls retained. Expanded 224px/collapsed 72px, desktop header 64px, mobile 82px and existing bottom navigation unchanged. Expanded targets remain at least 44px vs native 36/40px for accessibility. Search remains section-only, not object search; notification link is shown only where already granted. No external design copying or Figma mutation. RU/KY new shell terms proposed; linguistic and exact visual parity pending. Updated regression to test both synchronized collapse controls; existing route, search, finance exclusion, 96 configurations and axe checks retained. New HEAD requires fresh QA, no merge.

## Exact exported CSS calibration

Owner supplied Header / Accountant Figma CSS inline and Sidebar / Accountant CSS in `Вставленный текст(7).txt`. Header native 1216×64 at 1440 viewport, padding 8×24, gap 12, controls 40×40 with radius 8, icons 20, search 320×40, role/body 14/20, avatar 32. Sidebar native 224×960, 16×12 padding, 8 gap, full border, 198×36 expanded navigation items with 8×12 padding, 20 icons, 14/20 semibold labels, 32 brand/avatar, 24 brand glyph, 12/16 subtitle and section label. Existing semantic tokens map exactly in dark: surface-card #17212E, border-default #35465B, control-field-border #8193A9, text-primary #F1F5F9, text-secondary #B8C6D8, surface-selected #1C3356, action-link #93C5FD, action-primary #2563EB. No global token edits.

Applied reference geometry in responsive CSS, not absolute Figma coordinates. Desktop expanded rows 36px minimum, wrapping allowed in RU/KY; coarse-pointer desktop targets retain 44px, collapsed 48px and mobile existing targets. Brand subtitle wraps if required (native 171px text exceeds 158px available beside mark); collapsed rail uses 11px horizontal padding with full border to fit 48px targets. Compact language/theme controls retained as requested; finance routes excluded, notification visibility follows current role grants, search stays section-only. Added desktop 1440 geometry assertions (header, search outer box, first nav item). Fresh browser/visual evidence NOT_RUN. No merge or Figma mutation.

## Direct preference controls (owner request)

Owner requested removing menus from Header language/theme controls to reduce clicks and visual noise. Compact language is now one 40×40 native button showing current RU/KY, directly switching to the other locale. Compact theme is one 40×40 icon button, cycling dark → light → system → dark, no dropdown; accessible name/title describes current and next setting. Existing server language action, theme cookie, system media-query support, error alert, full native select on the foundation page and route logic retained. Updated browser tests for no selects in Header, direct click/keyboard actions, all three preferences and persistence; historical 96-config Evidence unchanged. Fresh test/visual results pending, no merge or Figma mutation.

## Owner visual acceptance and accessibility gate

Owner accepted Header/Sidebar and compact direct toggles on `5e4ca3a89878613557d58b5408e1db958a1c9960`, requested functionality-only continuation. Not merge authorization. Foundation CI #359/#360 failed. Owner local QA first hit duplicate generated LayoutProps in .next/dev/types and .next/types (BC-DEV-03.2-nhMSv3); clean generated .next resolved typecheck. Second run BC-DEV-03.2-u8vvUb: format, lint, navigation, i18n, web-typecheck, web-build PASS (6/7); shell-browser FAIL at DIR/RU/Light/1440 axe label-content-name-mismatch for language button. Corrective candidate prefixes accessible name with the visible RU/KY code, preserving visual design, keyboard behavior, existing axe gate and all regression tests. Fresh QA and CI required; historical evidence retained.
