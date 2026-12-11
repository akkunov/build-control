# PROJECT-STATE — BUILD CONTROL

Дата baseline: 10.12.2026. Состояние проверено 11.12.2026. Обновлять после каждой задачи, не превращать в журнал.

| Поле | Состояние |
|---|---|
| Операционный контракт | BUS-05 v1.0 + APPROVALS (LC-F01/F02 утверждены) |
| Эталон | LIFECYCLE-01: 50 PASS, 3 NOT_RUN; не приложение |
| Figma | DS-01–10, DIR-01–17 structural; native/visual не подтверждены, ENG частично; не удалять старое |
| Активный scope | DIR / ENG / BRG / WH, RU/KY приложение, RU-only новые Figma; Light/Dark, responsive |
| Финансы | PAUSED, никаких денежных эффектов |
| Последняя принятая DEV-задача | Нет доказательств |
| Текущая | DEV-00.1 IN_REVIEW. Проверки Windows и Linux CI пройдены, включая PostgreSQL 18.7, миграции, rollback и HTTP smoke. [Отчёт](reviews/DEV-00.1.md), [PR №1](https://github.com/akkunov/build-control/pull/1) |
| Ветка / проверенный коммит реализации / remote | `feat/dev-00-1-foundation` / `9afd62e` / `origin` (`akkunov/build-control`) |
| Блокеры | Для перехода к DEV-01.1 ожидается приёмка DEV-00.1 владельцем. |
| Следующая по основному маршруту | DEV-01.1 после принятия DEV-00.1 |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.
