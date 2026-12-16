# DEV-03.2 — Application Shell Refinement

16.12.2026 — APPROVED by owner; implementation candidate; QA and acceptance pending. Separate branch, no merge authorized.

Baseline: DEV-03.1 accepted with documented deviations and proposed KY terminology. PR #13 merged preserving history at `9fd3a0a38997130f6db19c8291b669cbf288452a`; Foundation CI #341 SUCCESS. Prior evidence remains immutable.

## Scope

- Read-only native Figma DS08 and supplied director reference; audit exact dimensions, tokens, typography, icons and layout before implementation.
- Shared Header, Sidebar, Navigation Menu, compact accessible RU/KY and system/light/dark preferences; desktop/mobile and all four active roles.
- Search, profile and notifications are preview-only until real services exist; no fabricated user data or notification counts.
- BUS-05 navigation and authorization invariants prevail over legacy Figma; finance remains PAUSED. No new business logic.
- Preserve previous evidence and regression coverage, including 96 shell configurations, keyboard navigation and accessibility; add targeted preference and geometry checks. Do not weaken gates to obtain green CI.

## Gates

Native audit, implementation, targeted browser tests, full Foundation CI, fresh visual evidence and owner review. Exact visual parity is NOT_RUN until measured. Manual assistive technology, Safari and physical device gates remain open.

FAST-TRACK-02 remains approved for local QA and evidence only; other DEV-TOOLING-01 tasks remain PAUSED. DEV-04.1 follows shell refinement. No merge or deployment without owner permission.
