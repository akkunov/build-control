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
| Текущая | DEV-02.4: Source Preflight утверждён владельцем (196 NEW, 16 REGRESSION, 16 REUSE, 4 FINANCE excluded, 236 DEFERRED); DEV-02.4.1 IN_PROGRESS: native spike completed with limitations; document stack + scroll lock implemented, previous CI #119/#120 success; native modal lifecycle/focus/dismissal + descendant cleanup implemented, isolated Chromium 6/6 tests PASS. React surface, descendant host and semantic Scrim implemented; CSS 10/10 local, DOM CI #141/#142 PASS, React matrix 20/20 on historical SHA, initial nested SSR FAIL; focus hotfix published, native regression 8/8 and headed gutter 1/1 local PASS, nested scrim/touch verified. Final React/CI gate pending. [Checkpoint](reviews/DEV-02.4.1.md). [REV-01](reviews/DEV-02.4-PREFLIGHT-REV01.md). |
| Целевая ветка / проверенная интеграционная база / remote | `main` / `7ab89c794a83d8d705361edec631aca197d5ef7e` (merge PR №10, Foundation CI #94 PASS) / `origin` (`akkunov/build-control`) |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. DEV-02.4: raw PNG и исправленный JSON пока только локально, File Key отсутствует; full React runtime/visual/CI нового этапа ещё не подтверждены. Manual screen reader NOT_RUN, production AT-48 NOT_RUN_APP, DD-01 DEFERRED_BY_OWNER. |
| Следующая по основному маршруту | DEV-02.4.1: verify React/SSR/StrictMode and full Foundation CI, address failures, publish evidence and complete acceptance gate; do not start DEV-02.4.2 until accepted. DEV-02.5 зависит от DEV-02.3 и DEV-02.4; RU/KY обязательны. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.

DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS, Source integrity 5/5 PASS, Data Display Browser 12/12 PASS, Controls Browser 4/4 PASS, Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER, DD-02 и DD-03 PASS. Исторический checkpoint DEV-02.3a (до итоговой приёмки), AT-48 NOT_RUN_APP, manual screen reader NOT_RUN.
