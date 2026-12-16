# DEV-02.4.4 — Package C preflight and candidate

Status: IN_PROGRESS. 15.12.2026. Parent aaf2b2da79bda995ea40a4bb894c98554d441738; PR #11. Package B accepted by owner, prior evidence and source unchanged. Baseline docs CI #284 in_progress; #285 in_progress at observation.

- Reviewed existing feedback semantic tokens, generated icons, Button/IconButton, typed i18n and data-display/overlay separation. 68 unique roots and root paint/geometry recorded in specification, historical raw references retained. DS09 LIGHT/DARK archives not available in current session, direct CRC/raster/hierarchy NOT_RUN.
- Added internal FeedbackMessage, InlineFeedback, Toast, Alert and separate FeedbackAnnouncer, using existing CSS tokens and controlled callbacks. Provisional source-root-based composition; no timer/queue, no auto-hide or modal lock. Inline id enables external aria-describedby; caller owns announcements/focus restoration, no business writes. All fixture examples nonfinancial.
- Targeted browser matrix and mandatory screenshot count added; existing gates unchanged. No dependency/lockfile change. Locked formatter/TypeScript/browser not locally executed; new CI pending. Need original DS09 files and actual screenshots before final calibration. No claim of source pixel match, spoken announcements, or final acceptance.
- Local prior Package B typecheck missing Prisma client remains documented; CI types passed. Mandatory RU/KY production date handling remains OPEN in DEV-12.1 gate.
- Next: verify candidate CI, recover DS09 source ZIPs, compare hierarchy and refine all families, targeted live-region/focus lifecycle checks and full visual QA. No Package D before CI and explicit owner acceptance. No merge.

## Source recovery and refinement

DS09_LIGHT(2).zip SHA-256 aa2080bb946bc5ad741a8506d5535c8c63bb9670e8be5474da6059a33390ad6b; DS09_DARK(2).zip 6bb9d8fc41d185765608d0706e538884a6a070779f964cd59fbf3fd238ed1175. Python zipfile CRC PASS, 50/50 asset SHA/bytes/dimensions/Pillow decode and 51/51 SHA256SUMS per archive. 100 PNG retained outside repository; 68 C, 32 D. Source-only hierarchy reviewed via raster, no native tree. Feedback Message title+caption gap4, Inline uses description, Toast and Alert secondary dismiss m/l, Alert start-aligned action and controlled close, semantic icon_circle_alert. Source KY copy aligned except Offline (no unverified local queue), RU translated. Caller fixture focus fallback, described invalid field, disabled retry assertion added. CI #284/#285 success. #286/#287 failed Check formatting on feedback.tsx and feedback.fixture.tsx, later gates NOT_RUN; reported corrections incorporated along with source refinements. No local locked formatter/typecheck/browser executed. New CI pending, no visual parity claim. Manual AT and integration gates remain. No finance, no dependencies, no merge.

## Formatting checkpoint

77bfad23ee68ca36fb1dd98ddfbe2e967f4f01b4: [CI #288 push](https://github.com/akkunov/build-control/actions/runs/49602311743), [CI #289 PR](https://github.com/akkunov/build-control/actions/runs/49602331123) both completed failure at Check formatting, identical three-file Prettier diffs. Applied all five exact hunks after checking old context and hunk line counts. No runtime or test assertion change. Subsequent gates NOT_RUN. New full CI and 136 candidate PNG pending; previous evidence and owner approvals preserved. No merge.

## Local runtime and raster checkpoint

Local Windows at 36278c9816a105ddb989a9c7ea03fca65735e8c9: Prisma 7.8.0 generation, Prettier and full typecheck PASS; Feedback browser 17/17, 0 failures/skips, 272 state/configuration combinations. ZIP 136/136 PNG decoded, exact commit and SHA-256. 68 KY pairs and 68 RU captures reviewed; 68/68 widths exact, all heights +1px, 68/68 RU sizes equal KY, 0 exact geometry/pixels. #290 success (48/48 success steps; active: none; failed: none); #291 in_progress (39/47 success steps; active: Test Drawer Bottom Sheet and Popover lifecycle and accessibility; failed: none). LOCAL_RUNTIME_PASS_VISUAL_REVIEWED_CI_PENDING, no owner acceptance. [Detailed QA](DEV-02.4.4-package-c-qa.md). Historical evidence and approvals retained. No merge.
