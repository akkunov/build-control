# PROJECT-STATE — BUILD CONTROL

Дата baseline: 10.12.2026. Состояние проверено 13.12.2026. Обновлять после каждой задачи, не превращать в журнал.

| Поле | Состояние |
|---|---|
| Операционный контракт | BUS-05 v1.0 + APPROVALS (LC-F01/F02 утверждены) |
| Эталон | LIFECYCLE-01: 50 PASS, 3 NOT_RUN; не приложение |
| Figma | DS-01–10, DIR-01–17 structural; native/visual не подтверждены, ENG частично; не удалять старое |
| Активный scope | DIR / ENG / BRG / WH, RU/KY приложение, RU-only новые Figma; Light/Dark, responsive |
| Финансы | PAUSED, никаких денежных эффектов |
| Последняя принятая DEV-задача | DEV-02.1 ACCEPTED в архитектурном объёме. Владелец проверил Storybook, 10/10 PASS. [Отчёт](reviews/DEV-02.1.md) |
| Текущая | DEV-02.1a IN_REVIEW. Локальный лицензированный Inter Variable в web и Storybook. [Отчёт](reviews/DEV-02.1a.md) |
| Целевая ветка / проверенная интеграционная база / remote | `feat/dev-02-1a-font-integration` / `24a8d39` (`main`) / `origin` (`akkunov/build-control`) |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. Независимая визуальная сверка Figma ожидается. |
| Следующая по основному маршруту | DEV-02.2 после отдельной приёмки DEV-02.1a. Требования DEV-03.1 к полной интеграции RU/KY действуют. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.
