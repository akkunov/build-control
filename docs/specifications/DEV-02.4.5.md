# DEV-02.4.5 — FAST-TRACK-01 Package D: System States

15.12.2026. Owner accepted Package C (68/68) after both CI #290/#291 success at 36278c9. Package D authorized, 48 active references: Skeleton 16 NEW, Error State 16 REGRESSION_REQUIRED, Loading 8 and Empty State 8 REUSE_EXISTING. No merge.

## Source preflight

DS09 LIGHT/DARK(2) ZIP hashes exactly REV-01: aa2080bb946bc5ad741a8506d5535c8c63bb9670e8be5474da6059a33390ad6b / 6bb9d8fc41d185765608d0706e538884a6a070779f964cd59fbf3fd238ed1175. Rechecked both archive CRCs, all 50 per archive manifest SHA/size/dimensions/decode, including 32 D original Skeleton/Error PNG. 16 reuse IDs absent from these ZIPs by design; matched exact family/state/theme/density/ID with DEV-02.3-figma-map.json ACTIVE, acceptance measurements and existing reference PNG entries under docs/reviews/assets/DEV-02.3-visual/calibration/acceptance/reference/. Latest historic Loading refinement metrics retained; no current raster comparison of reuse performed yet. PNG-only source limitations unchanged.

| ID | Family | Theme | Density | State | Width × height | Classification |
| --- | --- | --- | --- | --- | --- | --- |
| 9:51556 | Loading | light | desktop | Inline | 139 × 36 | REUSE_EXISTING |
| 9:51561 | Loading | light | desktop | Page | 480 × 146 | REUSE_EXISTING |
| 9:51573 | Loading | light | mobile | Inline | 139 × 36 | REUSE_EXISTING |
| 9:51578 | Loading | light | mobile | Page | 358 × 146 | REUSE_EXISTING |
| 9:51607 | Loading | dark | desktop | Inline | 139 × 36 | REUSE_EXISTING |
| 9:51612 | Loading | dark | desktop | Page | 480 × 146 | REUSE_EXISTING |
| 9:51624 | Loading | dark | mobile | Inline | 139 × 36 | REUSE_EXISTING |
| 9:51629 | Loading | dark | mobile | Page | 358 × 146 | REUSE_EXISTING |
| 9:51654 | Skeleton | light | desktop | Card | 480 × 118 | ACTIVE_PROPOSED |
| 9:51658 | Skeleton | light | desktop | List | 480 × 182 | ACTIVE_PROPOSED |
| 9:51675 | Skeleton | light | desktop | Table | 480 × 182 | ACTIVE_PROPOSED |
| 9:51695 | Skeleton | light | desktop | Form | 480 × 250 | ACTIVE_PROPOSED |
| 9:51702 | Skeleton | light | mobile | Card | 358 × 118 | ACTIVE_PROPOSED |
| 9:51706 | Skeleton | light | mobile | List | 358 × 182 | ACTIVE_PROPOSED |
| 9:51723 | Skeleton | light | mobile | Table | 358 × 182 | ACTIVE_PROPOSED |
| 9:51743 | Skeleton | light | mobile | Form | 358 × 274 | ACTIVE_PROPOSED |
| 9:51757 | Skeleton | dark | desktop | Card | 480 × 118 | ACTIVE_PROPOSED |
| 9:51761 | Skeleton | dark | desktop | List | 480 × 182 | ACTIVE_PROPOSED |
| 9:51778 | Skeleton | dark | desktop | Table | 480 × 182 | ACTIVE_PROPOSED |
| 9:51798 | Skeleton | dark | desktop | Form | 480 × 250 | ACTIVE_PROPOSED |
| 9:51805 | Skeleton | dark | mobile | Card | 358 × 118 | ACTIVE_PROPOSED |
| 9:51809 | Skeleton | dark | mobile | List | 358 × 182 | ACTIVE_PROPOSED |
| 9:51826 | Skeleton | dark | mobile | Table | 358 × 182 | ACTIVE_PROPOSED |
| 9:51846 | Skeleton | dark | mobile | Form | 358 × 274 | ACTIVE_PROPOSED |
| 9:51862 | Empty State | light | desktop | No data | 480 × 202 | REUSE_EXISTING |
| 9:51879 | Empty State | light | desktop | No results | 480 × 202 | REUSE_EXISTING |
| 9:51906 | Empty State | light | mobile | No data | 358 × 210 | REUSE_EXISTING |
| 9:51923 | Empty State | light | mobile | No results | 358 × 210 | REUSE_EXISTING |
| 9:51973 | Empty State | dark | desktop | No data | 480 × 202 | REUSE_EXISTING |
| 9:51990 | Empty State | dark | desktop | No results | 480 × 202 | REUSE_EXISTING |
| 9:52017 | Empty State | dark | mobile | No data | 358 × 210 | REUSE_EXISTING |
| 9:52034 | Empty State | dark | mobile | No results | 358 × 210 | REUSE_EXISTING |
| 9:52976 | Error State | light | desktop | Network | 480 × 202 | REGRESSION_REQUIRED |
| 9:52994 | Error State | light | desktop | Server | 480 × 202 | REGRESSION_REQUIRED |
| 9:53008 | Error State | light | desktop | Not found | 480 × 202 | REGRESSION_REQUIRED |
| 9:53021 | Error State | light | desktop | Forbidden | 480 × 202 | REGRESSION_REQUIRED |
| 9:53034 | Error State | light | mobile | Network | 358 × 230 | REGRESSION_REQUIRED |
| 9:53052 | Error State | light | mobile | Server | 358 × 210 | REGRESSION_REQUIRED |
| 9:53066 | Error State | light | mobile | Not found | 358 × 210 | REGRESSION_REQUIRED |
| 9:53079 | Error State | light | mobile | Forbidden | 358 × 210 | REGRESSION_REQUIRED |
| 9:53116 | Error State | dark | desktop | Network | 480 × 202 | REGRESSION_REQUIRED |
| 9:53134 | Error State | dark | desktop | Server | 480 × 202 | REGRESSION_REQUIRED |
| 9:53148 | Error State | dark | desktop | Not found | 480 × 202 | REGRESSION_REQUIRED |
| 9:53161 | Error State | dark | desktop | Forbidden | 480 × 202 | REGRESSION_REQUIRED |
| 9:53174 | Error State | dark | mobile | Network | 358 × 230 | REGRESSION_REQUIRED |
| 9:53192 | Error State | dark | mobile | Server | 358 × 210 | REGRESSION_REQUIRED |
| 9:53206 | Error State | dark | mobile | Not found | 358 × 210 | REGRESSION_REQUIRED |
| 9:53219 | Error State | dark | mobile | Forbidden | 358 × 210 | REGRESSION_REQUIRED |

Skeleton source raster: 1px border, 16px padding, 12px gap, radius10, card fill #FFFFFF/#17212E, placeholders #EEF2F6/#202E40 matching existing surface-card/surface-subtle. Measured solid-color bounds: Card 160×16,120×32,200×12; List/Table header180×16, three rows with 32×32 icon, 210/150×12 primary and 96×8 secondary, row gap12, inner gap8, Table 48×20 trailing value; Form three 112×12 labels and full-width 40/48px controls. Source height derived from content, no fixed root height. Raw error state source uses existing centered EmptyState composition: 32px red icon, heading, description, 40/48px primary action; Network/Server retry, Missing/Forbidden back. Use actual localized copy; no business writes or navigation in fixture.

## Candidate architecture

- Internal Skeleton component with four variants, existing CSS tokens and measured shape sizes; static (no shimmer introduced), decorative shapes aria-hidden, one role=status text per component, no interactive placeholders or modal lock. Caller owns loading transitions, region busy state, and announcements; no invented timing. Width adapts at narrow viewports.
- Reuse previously accepted EmptyState and LoadingState without changing their production code, CSS, public exports or historical evidence. Error scenarios compose existing EmptyState variant=error with source-specific icon and caller-owned Button. Fixture actions record test events only: retry only for network/server and back for missing/forbidden; no automatic retry, no permission bypass. Reuse source copy through typed RU/KY keys; Blocking Loading, No notifications, No tasks remain deferred.
- New targeted SSR/Chromium matrix pnpm test:overlay:system-states: 16 configurations × 12 states =192 combinations, 96 PNG at 1440. Assertions for root and skeleton content geometry, count/colors/no animation, noninteractive decorative placeholders, named existing states, error color, localized button and keyboard action, no overflow/lock, axe and hydration. Full Foundation CI push/PR and 48 KY/RU comparisons/reuse review before owner gate. New tests not yet executed in this environment; no runtime or exact visual PASS.

Mandatory carry-over: RU/KY production date display/input, repeated identical announcements and modal hosting, manual screen reader/Safari/physical mobile, AT-48 and dependency advisory review remain open. Finance/DEV-TOOLING-01 PAUSED; Figma read-only; no dependencies, no merge, no Package E before gate.

## Local QA — 15.12.2026

Local Windows at 58898439f72c4f82a737406fbaaec7db6c05291a: Prisma 7.8.0 generation, Prettier, full typecheck PASS; System States 17/17 PASS, 192 state/configuration combinations, zero failed/skipped/cancelled. ZIP 96/96 PNG decoded, SHA-256 and commit.txt exact. 32 direct KY raster comparisons, 16 historical source PNG visually reviewed with current geometry compared to saved source dimensions; 48 RU reviewed. 48/48 KY widths exact, all heights +1px; 32/32 direct pairs not pixel-identical, reused pixel metric NOT_RUN. RU differs from KY in four inline Loading widths (-22px) and two mobile Network heights (-20px), language-driven. #296 in_progress (42/50 successful steps; active: Test Feedback variants and controlled announcements; failed: none); #297 in_progress (36/50 successful steps; active: Test Confirmation and Alert Dialog lifecycle and accessibility; failed: none). LOCAL_RUNTIME_PASS_VISUAL_REVIEWED_CI_PENDING; no owner acceptance. Candidate PNG height +1px despite exact Skeleton DOM height assertions; raster discrepancy cause not established. No fixed-height adjustment. Reused state implementation unchanged; no second pixel-diff computation for historical references. [QA](../reviews/DEV-02.4.5-package-d-qa.md). No merge.

## Owner acceptance — 15.12.2026

15.12.2026 владелец условно утвердил Package D при успешных CI #296/#297 на 5889843; условие выполнено. Skeleton 16 NEW, Error State 16 regression, Loading 8 + Empty State 8 reuse, всего 48/48 ACCEPTED_WITH_DEVIATIONS. Evidence SHA 58898439f72c4f82a737406fbaaec7db6c05291a, оба Foundation CI success (51/51 steps each; System States 17/17, mandatory 96 PNG PASS; best-effort artifact upload quota failed), Windows Prisma/Prettier/typecheck/System States 17/17 PASS, verified 96 PNG, 32 direct source pairs + 16 historical reference visual/geometry checks, 48 RU; 48/48 KY exact width, all heights +1px, reused pixel diff NOT_RUN. Приняты документированные отклонения и переиспользование без изменения принятых компонентов. Обязательные production-проверки остаются OPEN. Разрешены Package E — Backdrop 8 и consolidated DEV-02.4 audit, FAST-TRACK-01; merge запрещён. [QA](../reviews/DEV-02.4.5-package-d-qa.md).
