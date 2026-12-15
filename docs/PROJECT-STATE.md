# PROJECT-STATE — BUILD CONTROL

Дата baseline: 10.12.2026. Состояние проверено 15.12.2026. Обновлять после каждой задачи, не превращать в журнал.

| Поле | Состояние |
|---|---|
| Операционный контракт | BUS-05 v1.0 + APPROVALS (LC-F01/F02 утверждены) |
| Эталон | LIFECYCLE-01: 50 PASS, 3 NOT_RUN; не приложение |
| Figma | DS-01–10, DIR-01–17 structural; native/visual не подтверждены, ENG частично; не удалять старое |
| Активный scope | DIR / ENG / BRG / WH, RU/KY приложение, RU-only новые Figma; Light/Dark, responsive |
| Финансы | PAUSED, никаких денежных эффектов |
| Последняя принятая DEV-задача | DEV-02.3 ACCEPTED владельцем 15.12.2026: 196/196 ACTIVE (2 VISUAL_PASS, 194 ACCEPTED_DEVIATION), итоговый аудит PASS_SCOPED_WITH_LIMITATIONS; [PR №10 merged](https://github.com/akkunov/build-control/pull/10), [Foundation CI main #94 PASS](https://github.com/akkunov/build-control/actions/runs/49491215466). [Отчёт и история evidence](reviews/DEV-02.3.md). |
| Текущая | DEV-02.4: Source Preflight утверждён владельцем (196 NEW, 16 REGRESSION, 16 REUSE, 4 FINANCE excluded, 236 DEFERRED); DEV-02.4.1 ACCEPTED on 65d6c4b (Foundation CI #178/#179, 31/31 each, automated Chromium scope). DEV-02.4.2 IN_PROGRESS: 64 authorized variants; Header/Footer (24) ACCEPTED_WITH_DEVIATIONS (CI #226/#227 success, 24/24 geometry); Dialog (16) runtime and Foundation CI PASS (Windows 17/17 twice on 947dac8; CI #256/#257 on de245b5 and #258/#259 on a309cf2 success), visual QA pending. FAST-TRACK-01 Package A: Confirmation (8) and Alert Dialog (16) initial shared implementation published; formatting fix 3b87fa5, Push #266 success (Decision 17/17, 48 PNG); PR #267 success. Original source archives restored 64/64, Dialog historic comparison 16/16 (0 exact geometry, desktop field width defect). Source-grounded refinement published at f953d41; CI #268/#269 failed Check formatting (one import), subsequent gates NOT_RUN. Exact formatter correction applied; new CI and 40-variant visual acceptance pending. [Plan](specifications/DEV-02.4.2.md). [Checkpoint](reviews/DEV-02.4.1.md). [REV-01](reviews/DEV-02.4-PREFLIGHT-REV01.md). |
| Целевая ветка / проверенная интеграционная база / remote | `main` / `5eec951fa9ef1ec289df0965b05c267ff7d757dd` (Foundation CI #95 PASS; исторический merge PR №10 на 7ab89c7, CI #94 PASS) / `origin` (`akkunov/build-control`) |
| Активная ветка / checkpoint | `feat/dev-02-4-overlay-feedback`, PR №11 OPEN, базовый SHA до formatting fix `f953d41b6707d8f9db9aeee78f678b859c92c7a0` (CI #268/#269 formatting FAIL). Последний подтверждённый полный CI #266/#267 на 3b87fa5; CONTEXT-01 CI #262/#263 success на 1986e09. Актуальный HEAD и CI проверять из GitHub. |
| Восстановление контекста | [CONTEXT-01](specifications/CONTEXT-01.md): протокол и стартовый prompt реализованы документацией; проверка отдельным новым чатом NOT_RUN. [Отчёт](reviews/CONTEXT-01.md). Package A остаётся активным. |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. DEV-02.4: original 64 PNG available in uploaded DS07 LIGHT/DARK_01(2) archives, manifest verified; tree/descendant metadata and File Key absent. Historic Dialog comparison 16/16 heights −1 px; new candidate measurement pending; 5 moderate dependency advisories для отдельного review до production. Manual screen reader NOT_RUN, production AT-48 NOT_RUN_APP, DD-01 DEFERRED_BY_OWNER. |
| Следующая по основному маршруту | FAST-TRACK-01 Package A: verify source-refined candidate CI, retrieve 32 Dialog + 48 Decision PNG, measure all 40 KY references and review RU, consolidate owner gate. DEV-04.1 independent design preparation permitted, provider approval required. DEV-TOOLING-01 PAUSED. DEV-02.5 зависит от DEV-02.3 и DEV-02.4; RU/KY обязательны. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.

DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS, Source integrity 5/5 PASS, Data Display Browser 12/12 PASS, Controls Browser 4/4 PASS, Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER, DD-02 и DD-03 PASS. Исторический checkpoint DEV-02.3a (до итоговой приёмки), AT-48 NOT_RUN_APP, manual screen reader NOT_RUN.
