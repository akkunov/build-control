# PROJECT-STATE — BUILD CONTROL

Дата baseline: 10.12.2026. Состояние проверено 14.12.2026. Обновлять после каждой задачи, не превращать в журнал.

| Поле | Состояние |
|---|---|
| Операционный контракт | BUS-05 v1.0 + APPROVALS (LC-F01/F02 утверждены) |
| Эталон | LIFECYCLE-01: 50 PASS, 3 NOT_RUN; не приложение |
| Figma | DS-01–10, DIR-01–17 structural; native/visual не подтверждены, ENG частично; не удалять старое |
| Активный scope | DIR / ENG / BRG / WH, RU/KY приложение, RU-only новые Figma; Light/Dark, responsive |
| Финансы | PAUSED, никаких денежных эффектов |
| Последняя принятая DEV-задача | DEV-02.2 ACCEPTED владельцем. Functional Acceptance 15/15 PASS, Final Visual Acceptance 5/5 PASS, Button и Select ACCEPTED_DEVIATION. [Отчёт](reviews/DEV-02.2.md) · [Visual QA](reviews/DEV-02.2-VISUAL-QA.md) |
| Текущая | DEV-02.3 IN_REVIEW. Data Display в общем UI и Storybook. Карта AUTH, 20 сочетаний языка/темы/ширины, снимки и открытые визуальные эталоны перечислены в отчёте. [Отчёт](reviews/DEV-02.3.md) |
| Целевая ветка / проверенная интеграционная база / remote | `feat/dev-02-3-data-display` / `d1ee827` (`main`, merge PR №9, [Foundation CI PASS](https://github.com/akkunov/build-control/actions/runs/49209681523)) / `origin` (`akkunov/build-control`) |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. Для визуальной сверки DEV-02.3 нужны PNG исходных семейств DS-06, DS-09 и смежных кадров. |
| Следующая по основному маршруту | DEV-02.4 только после отдельной приёмки. Требования DEV-03.1 к полной интеграции RU/KY действуют. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.
