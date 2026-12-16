# DEV-02.4.0 — Source Preflight

15.12.2026. Baseline `5eec951fa9ef1ec289df0965b05c267ff7d757dd`; DEV-02.3 ACCEPTED (196/196), main integration CI #94 success. Владелец утвердил архитектурный план и разрешил read-only Preflight, не реализацию. Статус **PREFLIGHT_PARTIAL / BLOCKED_REFERENCES**; DEV-02.4 TODO до утверждения полного scope и источников.

[Карта всех 468 ID](DEV-02.4-overlay-map.json) — 32 семейства, 64 sets; 468 уникальных component ID, все разрешаются в components.json, parentId совпадает, размеры положительные, все переменные корневых заливок/обводок/привязок разрешаются в variables.json (25 уникальных). Финальные counts: 196 ACTIVE_PROPOSED (80 обязательных новых + 116 вспомогательных), 16 REGRESSION_REQUIRED (Error State), 16 REUSE_EXISTING (Loading 8, Empty State 8), 4 EXCLUDED_FINANCE (Confirm payment), 236 DEFERRED. Это предложение scope, не приёмка. Существующие DEV-02.3 ID и evidence сохранены. Не реализовывать Filter Panel, Menu Item, Tooltip, Context/Dropdown Menu, Photo Viewer, Notification, Offline/Sync/Session/Upload и прочие отложенные композиции без решения владельца; Blocking Loading 4 и Empty State 8 ранее DEFERRED остаются отложенными. Popover Filter — композиция существующих Controls, не полный Filter Panel. Финансовые ID: 8:22262, 8:22393, 8:22572, 8:22703. Не воспроизводить исторические денежные demo-строки из общих компонентов; полный аудит дочернего текста ещё не выполнен.

## Source checks

| Семейство | ACTIVE_PROPOSED | REGRESSION_REQUIRED | REUSE_EXISTING | EXCLUDED_FINANCE | DEFERRED |
| --- | ---: | ---: | ---: | ---: | ---: |
| Overlay Header | 8 | 0 | 0 | 0 | 0 |
| Overlay Footer | 16 | 0 | 0 | 0 | 0 |
| Menu Item | 0 | 0 | 0 | 0 | 20 |
| Dialog | 16 | 0 | 0 | 0 | 0 |
| Confirmation | 8 | 0 | 0 | 4 | 0 |
| Alert Dialog | 16 | 0 | 0 | 0 | 0 |
| Drawer | 16 | 0 | 0 | 0 | 0 |
| Bottom Sheet | 12 | 0 | 0 | 0 | 0 |
| Popover | 12 | 0 | 0 | 0 | 0 |
| Tooltip | 0 | 0 | 0 | 0 | 16 |
| Context Menu | 0 | 0 | 0 | 0 | 8 |
| Dropdown Menu | 0 | 0 | 0 | 0 | 12 |
| Filter Panel | 0 | 0 | 0 | 0 | 12 |
| Photo Viewer | 0 | 0 | 0 | 0 | 12 |
| Backdrop | 8 | 0 | 0 | 0 | 0 |
| Feedback Message | 16 | 0 | 0 | 0 | 0 |
| Toast | 20 | 0 | 0 | 0 | 0 |
| Alert | 16 | 0 | 0 | 0 | 0 |
| Inline Feedback | 16 | 0 | 0 | 0 | 0 |
| Notification Item | 0 | 0 | 0 | 0 | 12 |
| Loading | 0 | 0 | 8 | 0 | 4 |
| Skeleton | 16 | 0 | 0 | 0 | 0 |
| Empty State | 0 | 0 | 8 | 0 | 8 |
| Notification Center | 0 | 0 | 0 | 0 | 20 |
| Error State | 0 | 16 | 0 | 0 | 0 |
| Offline Banner | 0 | 0 | 0 | 0 | 12 |
| Sync Indicator | 0 | 0 | 0 | 0 | 20 |
| Sync Queue Item | 0 | 0 | 0 | 0 | 20 |
| Sync Queue | 0 | 0 | 0 | 0 | 24 |
| Conflict Resolution | 0 | 0 | 0 | 0 | 8 |
| Session State | 0 | 0 | 0 | 0 | 12 |
| Upload Progress | 0 | 0 | 0 | 0 | 16 |

PNG inventory: {"MISSING_REFERENCE":412,"FAMILY_SHEET_ONLY":24,"EXISTING_CROP":32}; proposed only: {"MISSING_REFERENCE":196}. Existing family sheets for Filter Panel, Loading, Empty State and Error State (DEV-02.3 reference/assets) and 32 accepted individual crops are reusable. Presence checked by Git tree/blob SHA, not new raster decode. No new Figma export. Individual PNG for proposed variants are required; map.exportRequest.png contains exact IDs, use approved read-only PNG-only exporter in batches (or verified family sheets with deterministic crops). Keep source label and SHA-256, verify count, ID, dimensions, no mutation. Transparent Backdrop PNG may contain transparent pixels; inspect RGBA and alpha rather than compositing onto arbitrary background.

## Backdrop / Scrim

8 variants: Desktop 1440×960, Mobile 390×844. Transparent four variants no fills. Dimmed Light 8:27062 / 8:27064: SOLID #0F1724 with paint alpha 0.5600000023841858. Dimmed Dark 8:27070 / 8:27072: SOLID #0F1724 with paint alpha 1. All four use VariableID:8:112 (surface/canvas → VariableID:8:6 color/0f1724). No dedicated scrim name in generated CSS or source variables; existing --bc-surface-canvas resolves to #F5F7FA Light and #0F1724 Dark, so direct use would change Light raw reference. Do not invent alpha or shadows: root effects empty across 468 records; nested effects not audited. Source dark opaque scrim and mobile height require visual confirmation and explicit mapping decision; runtime backdrop covers actual viewport rather than fixed 390×844. Proposed derive semantic token only from verified source and owner decision, not mutate Figma or generated token files at Preflight.

## Gate before implementation

Full nodes.json not available as hydrated content via connector (LFS pointer SHA256 362c9cf8c410f6fa66ddfb5bbd80e784ec3cf89e41d651befe30fdee37f270f7, 112611961 bytes). Use local git lfs pull/fsck and verify full descendant geometry, text styles, alias resolution, effects, financial demo strings and PNG provenance. Do not claim PASS_NATIVE or VISUAL_PASS. No React code, tokens, dependency, CI workflow or Figma sources changed. Architecture: native dialog/showModal feasibility spike first; shared modal lifecycle, drawer, nonmodal popover with collision tests, feedback/toast, skeleton; reuse accepted controls and data-display. 20 RU/KY × Light/Dark × 5 viewport combinations, SSR/hydration, keyboard, focus trap/restore, Escape, outside click, nested overlay, scroll cleanup, reduced motion, axe; keep manual screen reader and AT-48 honest. New dependencies require ADR. Next step: approve proposed scope, obtain missing PNG and hydrated node evidence, decide scrim after source visual check. No implementation before gate.
