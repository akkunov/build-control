# FAST-TRACK-01 — Batch Development

15.12.2026. Owner approved accelerated batch route. Baseline a309cf2b96272fb7bc20501cb8aa579580a41099: Foundation CI #258/#259 success. DEV-TOOLING-01 PAUSED. This is a process decision, not component acceptance or merge authorization.

## Batches

| Package | Scope | Variants | Status |
| --- | --- | ---: | --- |
| A | Dialog 16, Confirmation 8, Alert Dialog 16 | 40 | ACCEPTED_WITH_DEVIATIONS |
| B | Drawer 16, Bottom Sheet 12, Popover 12 | 40 | ACCEPTED_WITH_DEVIATIONS |
| C | Feedback Message 16, Toast 20, Alert 16, Inline Feedback 16 | 68 | ACCEPTED_WITH_DEVIATIONS |
| D | Skeleton 16, Error State regression 16, Loading reuse 8, Empty State reuse 8 | 48 | ACCEPTED_WITH_DEVIATIONS |
| E | Backdrop 8, consolidated DEV-02.4 audit and DEV-02.5 DS release | 8 + release gate | Backdrop ACCEPTED_WITH_DEVIATIONS, DEV-02.4 ACCEPTED, DEV-02.5 planned |

Header/Footer 24 previously accepted with deviations, retained separately. Scope accounting: 24 + 40 + 40 + 68 + 16 + 8 = 196 NEW; 16 regression + 16 reuse = 228 total in scope. Four finance variants excluded; 236 deferred. Backdrop runtime foundation accepted, remaining source calibration included in E. Eight Menu Item references only as internal Popover composition, no expansion of public scope.

## Package A source preflight

Read-only source map docs/reviews/DEV-02.4-overlay-map.json reviewed on baseline. Root geometry (both themes): Confirmation Approve work 480x351 desktop, 358x451 mobile; Reject work 480x519 desktop, 358x619 mobile. Alert Dialog Info/Warning/Error 440x202 desktop, 358x214 mobile; Destructive 440x202 desktop, 358x270 mobile. Padding and gap 16, radius 12. Confirmation IDs 8:22220, 8:22299, 8:22351, 8:22430, 8:22530, 8:22609, 8:22661, 8:22740. Alert Dialog IDs 8:22854, 8:22872, 8:22890, 8:22917, 8:22935, 8:22953, 8:22971, 8:22998, 8:23052, 8:23070, 8:23088, 8:23115, 8:23133, 8:23151, 8:23169, 8:23196. Excluded Confirm payment IDs 8:22262, 8:22393, 8:22572, 8:22703. These are reference sizes, not hardcoded height requirements. Original PNG and descendant-level reference access pending. Do not fabricate visual PASS.

Reuse OverlaySurface, OverlayHeader/Footer and existing controls. Controlled caller-owned state, role dialog/alertdialog as appropriate, accessible label and description, safe cancel initial focus for irreversible actions, pending guard on all actions and dismissal, explicit retry/error, no persistence or domain operations in UI. RU/KY, Light/Dark, desktop/mobile, 320 and 1440 browser checks. No financial content or effects. Preserve Dialog evidence, diagnose height discrepancy rather than add unexplained pixel compensation.

## Execution and acceptance

Keep existing workflow gates and exact package versions. Group implementation and targeted regression changes into coherent commits; avoid unnecessary remote intermediate pushes. Existing push and PR workflows remain unchanged, both required at batch acceptance. Where local formatter/build/test execution is unavailable, mark NOT_RUN and use CI evidence; never claim execution. Preserve raw evidence, source IDs, measurements and previous approvals. Minor visual differences require documented owner acceptance; functional, accessibility, safety and business invariants cannot be waived by this plan. No Figma writes, no dependency changes without review, no merge or deployment without explicit authorization.

Independent preparation of DEV-04.1 IAM schema and auth ADR may use a separate branch based on accepted main. Do not merge or choose a provider/production session policy without owner approval. DEV-03.1 still depends on DEV-02.5; DEV-04.2 on DEV-04.1 and DEV-03.1. No parallel execution is claimed by this document.

## Package B authorization and checkpoint

15.12.2026: Package A explicitly accepted by owner WITH_DEVIATIONS, no merge. Package B started, [DEV-02.4.3](DEV-02.4.3.md). All 40 source IDs and root geometry mapped; original DS07_02 ZIPs not accessible in current session. Native modal edge positioning candidate and regression test added; full composition, nonmodal Popover lifecycle, runtime CI and final visual gate remain pending. Previous evidence preserved.

Package B source follow-up: original DS07_02 archives restored, 48/48 PNG verified (40 Package B + 8 Backdrop). Shared edge compositions and nonmodal native Popover candidate implemented. Browser matrix/CI/visual acceptance still pending. No package C authorization until gate.

## Package B local QA checkpoint

15.12.2026. Local Windows at 1c50cc3: Prettier PASS, Modal 7/7, React 29/29, Advanced 19/19, total 55/55, no failed/skipped; full local typecheck FAIL (missing generated Prisma client TS2307 and consequent TS7006), CI Generate Prisma client and Check types passed in both jobs at observed snapshot. ZIP 80/80 PNG decoded and commit.txt exact. 40 KY pairs measured, 40 RU reviewed, 30/40 PNG widths exact, 10 Popover +1px; heights 24 -2px, 12 -1px, 4 Drawer Details -6px; 36/40 height within 2px; 0 exact geometry/pixels. #282 success (45/45 success steps; active: none; failed: none); #283 success (45/45 success steps; active: none; failed: none). READY_FOR_OWNER_REVIEW_WITH_DEVIATIONS, no acceptance. Production localized date handling remains a follow-up; native date is fixture only. See [raster QA](../reviews/DEV-02.4.3-package-b-qa.md). No package C before mandatory CI and owner gate.

## Package C checkpoint

15.12.2026. Package B accepted by owner. Date locale verification remains mandatory before production. Package C authorized; 68 unique source roots mapped, shared semantic feedback candidate and browser matrix added. Raw DS09 PNG unavailable in current session; no source raster or runtime PASS for new candidate. [DEV-02.4.4](DEV-02.4.4.md). No merge.

Package C source follow-up: original DS09 ZIPs verified 100/100 PNG, 68 active C and 32 D references. Source-refined four families, explicit controlled dismiss, field association and focus fallback fixture tests. CI #284/#285 success; #286/#287 formatting failure, corrections incorporated. New CI and 68-pair visual review pending. No Package D yet.

## Package C local QA checkpoint

15.12.2026. Local Windows at 36278c9816a105ddb989a9c7ea03fca65735e8c9: Prisma 7.8.0 generation, Prettier and full typecheck PASS; Feedback browser 17/17, 0 failures/skips, 272 state/configuration combinations. ZIP 136/136 PNG decoded, exact commit and SHA-256. 68 KY pairs and 68 RU captures reviewed; 68/68 widths exact, all heights +1px, 68/68 RU sizes equal KY, 0 exact geometry/pixels. #290 success (48/48 success steps; active: none; failed: none); #291 in_progress (39/47 success steps; active: Test Drawer Bottom Sheet and Popover lifecycle and accessibility; failed: none). LOCAL_RUNTIME_PASS_VISUAL_REVIEWED_CI_PENDING, no owner acceptance. See [QA report](../reviews/DEV-02.4.4-package-c-qa.md). Mandatory full CI and owner gate before Package D; date localization gate unchanged.

## Package D authorization and checkpoint

15.12.2026. Package C explicitly accepted after CI #290/#291 success. Package D authorized; 48 roots mapped, 32 raw DS09 PNG reverified, 16 reuse IDs matched against DEV-02.3 accepted map and preserved reference entries. Skeleton four compositions and targeted fixture for existing Error/Loading/Empty states published. Full runtime/visual gate pending, no Package E authorization yet. [DEV-02.4.5](DEV-02.4.5.md). All prior production verification requirements retained. No merge.

## Package D local QA checkpoint

15.12.2026. Local Windows at 58898439f72c4f82a737406fbaaec7db6c05291a: Prisma 7.8.0 generation, Prettier, full typecheck PASS; System States 17/17 PASS, 192 state/configuration combinations, zero failed/skipped/cancelled. ZIP 96/96 PNG decoded, SHA-256 and commit.txt exact. 32 direct KY raster comparisons, 16 historical source PNG visually reviewed with current geometry compared to saved source dimensions; 48 RU reviewed. 48/48 KY widths exact, all heights +1px; 32/32 direct pairs not pixel-identical, reused pixel metric NOT_RUN. RU differs from KY in four inline Loading widths (-22px) and two mobile Network heights (-20px), language-driven. #296 in_progress (42/50 successful steps; active: Test Feedback variants and controlled announcements; failed: none); #297 in_progress (36/50 successful steps; active: Test Confirmation and Alert Dialog lifecycle and accessibility; failed: none). LOCAL_RUNTIME_PASS_VISUAL_REVIEWED_CI_PENDING; no owner acceptance. See [QA report](../reviews/DEV-02.4.5-package-d-qa.md). Prior production gates retained. No Package E before full CI and explicit owner approval.

## Package E checkpoint

15.12.2026. Package D accepted after both CI success. Backdrop 8 originals verified; existing native 56% dimmed and transparent contract retained, no duplicate component. Isolated Chromium pixel comparison 6/8 exact, two Dark Dimmed source deviations previously approved. Added mandatory React backdrop evidence matrix (8 isolated layer + 16 localized runtime PNG) and consolidated audit. Full CI/evidence and final owner acceptance remain pending. DEV-02.5 release gate not yet accepted. [DEV-02.4.6](DEV-02.4.6.md). No merge.

16.12.2026. Владелец принял Package E (8/8) с документированными отклонениями и DEV-02.4 целиком. Принято 228/228 вариантов (196 новых, 16 регрессионных, 16 переиспользованных). У двух Dark Dimmed сохранено затемнение 56% вместо непрозрачного экспорта Figma. Остальные 6 совпадают по RGBA. На коммите `3f2ce98277cb0d504777ef805f243c77fb6c24f4` проверки Foundation CI [#302](https://github.com/akkunov/build-control/actions/runs/49714507904) и [#303](https://github.com/akkunov/build-control/actions/runs/49714512622) завершились успешно. В каждом запуске прошли 53/53 шага, 46/46 тестов Overlay React и проверка 8 raw и 16 runtime PNG. Квота GitHub не позволила загрузить артефакты. Архив владельца относится к 10b646b, последующая правка теста изменила только форматирование. Полный локальный прогон не подтверждён. PR №11 остаётся открытым. Разрешена подготовка DEV-02.5. Слияние и выпуск не разрешены.

## Начало DEV-02.5

16.12.2026. Владелец разрешил слияние PR №11 с сохранением истории, проверку main и начало DEV-02.5. PR №11 слит в `a9f5808aad76304514b61d97e7cae76cebd8d876`. Foundation CI [№306](https://github.com/akkunov/build-control/actions/runs/49717984289) — SUCCESS. DEV-02.5 IN_PROGRESS. Слияние следующего PR и выпуск требуют отдельного решения.

## Приёмка DEV-02.5 и начало DEV-03.1

16.12.2026. Владелец принял DEV-02.5 с документированными отклонениями (ACCEPTED), разрешил слияние PR №12 с сохранением истории, проверку main и начало DEV-03.1. Восемь коммитов вошли в [merge d6f53fc](https://github.com/akkunov/build-control/commit/d6f53fc3195c2b9193c943dd9104d28393531cd3). [Foundation CI №323](https://github.com/akkunov/build-control/actions/runs/49733949051) — SUCCESS, 7/7 заданий, 56/56 шагов foundation. Новый PR и выпуск требуют отдельного решения.
