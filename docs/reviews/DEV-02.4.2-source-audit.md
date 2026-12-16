# DEV-02.4.2 — Source audit and refinement

15.12.2026. Source verification PASS (raster scope only). Two uploaded archives exactly match REV-01 archive SHA-256:
- DEV-02.4_DS07_LIGHT_01(2).zip b151cecf3053ef06aa21fcae2a900ce16baab54ba6da5ecf78af372b18c0080b
- DEV-02.4_DS07_DARK_01(2).zip 05e7f387870d50f3408ae4fa1c20a7cfcc95583ce7dd3122454579e6bce6d3dd

Python zipfile.testzip, hashlib SHA-256, Pillow image decode, manifest byte lengths and PNG dimensions, SHA256SUMS: 32/32 each. 24 Header/Footer, 16 Dialog, 8 Confirmation, 16 Alert Dialog. PNG-only export: nodes/pages empty, File Key null; descendant properties NOT_VERIFIED. Raw references remain outside GitHub.

Candidate archive DEV-02.4.2b-Evidence-20261215-165246.zip SHA-256 e1a599bf49838d602601967167edc7e3d792453686282a34b2a06583f72fb73d, commit.txt 947dac8d4d09d23a10d5881c6226a723b13b643f, 32/32 PNG decoded, CRC PASS. 16 KY candidates directly paired; 16 RU candidates decoded (translation adaptation). Source alpha composited on approved Light/Dark canvas, no scaling. All 16 KY dimensions differ by 1 pixel height, widths equal. Diagnostic overlap-only metrics compare the common top-left rectangle, not full-image pixel equality; changed pixels includes antialiasing, MAD mean absolute RGB channel delta in 0–255. Never normalize or modify originals.

| Node ID | Theme | Density | State | Source | Candidate | Overlap changed % | Overlap MAD |
| --- | --- | --- | --- | --- | --- | ---: | ---: |
| 8:21512 | light | desktop | form | 480x307 | 480x306 | 6.530 | 4.435 |
| 8:21549 | light | desktop | details | 480x267 | 480x266 | 9.436 | 4.855 |
| 8:21585 | light | desktop | loading | 480x307 | 480x306 | 27.272 | 8.036 |
| 8:21621 | light | desktop | error | 480x415 | 480x414 | 7.464 | 5.266 |
| 8:21667 | light | mobile | form | 358x387 | 358x386 | 6.469 | 4.369 |
| 8:21704 | light | mobile | details | 358x335 | 358x334 | 9.971 | 5.209 |
| 8:21740 | light | mobile | loading | 358x387 | 358x386 | 40.179 | 9.773 |
| 8:21776 | light | mobile | error | 358x523 | 358x522 | 7.921 | 5.545 |
| 8:21868 | dark | desktop | form | 480x307 | 480x306 | 6.263 | 4.405 |
| 8:21905 | dark | desktop | details | 480x267 | 480x266 | 9.139 | 4.950 |
| 8:21941 | dark | desktop | loading | 480x307 | 480x306 | 26.991 | 7.882 |
| 8:21977 | dark | desktop | error | 480x415 | 480x414 | 7.269 | 5.190 |
| 8:22023 | dark | mobile | form | 358x387 | 358x386 | 6.266 | 4.346 |
| 8:22060 | dark | mobile | details | 358x335 | 358x334 | 9.749 | 5.349 |
| 8:22096 | dark | mobile | loading | 358x387 | 358x386 | 39.971 | 9.622 |
| 8:22132 | dark | mobile | error | 358x523 | 358x522 | 7.775 | 5.474 |

16/16 qualitative inspection: desktop fields limited to 320px by standalone control max width, source visually fills body; mobile fields fill body. Neutral notStarted Badge and disabled pending controls deliberate deviations, not accepted by this review. RU mobile Error 498 vs KY 522 due to different line wrapping; not forced fixed height. Other text rasterization/edges and 1px height discrepancy remain. Source Confirmation includes money demo content (excluded; use fixture volume 100 m², no financial effect) and multi-line comment counter 500 (fixture-only, not domain rule); source Alert descriptions include misleading success text in error/destructive states, retain meaningful descriptions. Refine structure rather than enforce inaccurate wording/behavior. No exact visual PASS or owner acceptance.

Baseline prior to refinement: 3b87fa5aad5b641ba209f02f4ab578c12364c2f0; Push #266 success (Decision 17/17, 48 PNG); PR #267 success. New source-grounded candidate: modal field width override preserves standalone defaults; Confirmation header and guarded close; bare icon, body description, summary and comment; Alert bare icon, title and body. Test additions check field geometry, textarea and close during pending. Artifact retention added without weakening existing mandatory counts. Final screenshots and CI on new SHA pending. No merge.

## Formatting checkpoint

15.12.2026. Source refinement f953d41b6707d8f9db9aeee78f678b859c92c7a0: [CI #268 push](https://github.com/akkunov/build-control/actions/runs/49529939248) and [CI #269 PR](https://github.com/akkunov/build-control/actions/runs/49529946106) completed failure at Check formatting; both logs show identical one-import Prettier diff in decision-dialog.tsx. Later test gates NOT_RUN. Apply exact formatter diff, no runtime or test logic change. Prior CI #266/#267 evidence preserved; CONTEXT-01 #262/#263 success. New CI pending. Package A final visual acceptance still pending; Package B not started. No merge.

## Functional checkpoint — 11f95a2

15.12.2026. Verified exact branch head 11f95a2a659da5d12f761530cbfc1a7937b55458. [Push CI #270](https://github.com/akkunov/build-control/actions/runs/49581647853), [PR CI #271](https://github.com/akkunov/build-control/actions/runs/49581661687): both completed success. Logs: Dialog 17 tests, 17 pass, 0 fail, 0 skipped; Decision 17 tests, 17 pass, 0 fail, 0 skipped in each run. Mandatory 32 Dialog and 48 Decision PNG count gates passed. Upload of 80 PNG in both runs failed `Artifact storage quota has been hit` (best-effort step); artifacts API total_count=0 in both. Runtime PASS, final visual comparison BLOCKED_ARTIFACT_QUOTA, no visual acceptance. Prior evidence preserved.

Home Windows owner log: D:\app\build-control, branch feat/dev-02-3-data-display, pulled to b67af69, Node 24.24.0/pnpm 12.28.0, format/typecheck pass on old branch; test:overlay:dialog command not found; no Decision result in supplied log. Staged and untracked Figma files present. Recommend isolated local worktree at exact verified SHA for evidence capture, no reset/clean/stash required. Next: capture 32+48 PNG, compare 40 source variants, owner gate before Package B. No merge.

## Final local evidence follow-up

Local Windows on 11f95a2: Dialog 17/17, Decision 17/17, 80/80 PNG verified in uploaded ZIP; 40/40 KY comparisons, 40 RU reviewed, 40/40 width exact, 24 heights -1px, 14 heights -2px, 2 mobile Warning +22px (text wrap), 0 exact dimensions/pixels. CI #272/#273 success on docs-only 15d4a06. READY_FOR_OWNER_REVIEW_WITH_DEVIATIONS, not ACCEPTED. Archive Package-A-Evidence-20261215-220553.zip SHA-256 396749aca7b14a7121f78fbbbddee3240a00cdcd68fe9318fab7906e920bb649. See [final QA](DEV-02.4.2-package-a-final-qa.md). Historical evidence unchanged.
