# PROJECT-STATE — BUILD CONTROL

Дата baseline: 10.12.2026. Состояние проверено 15.12.2026. Обновлять после каждой задачи, не превращать в журнал.

| Поле | Состояние |
|---|---|
| Операционный контракт | BUS-05 v1.0 + APPROVALS (LC-F01/F02 утверждены) |
| Эталон | LIFECYCLE-01: 50 PASS, 3 NOT_RUN; не приложение |
| Figma | DS-01–10, DIR-01–17 structural; native/visual не подтверждены, ENG частично; не удалять старое |
| Активный scope | DIR / ENG / BRG / WH, RU/KY приложение, RU-only новые Figma; Light/Dark, responsive |
| Финансы | PAUSED, никаких денежных эффектов |
| Последняя принятая DEV-задача | DEV-02.2 ACCEPTED владельцем. Functional Acceptance 15/15 PASS, Final Visual Acceptance 5/5 PASS, Button и Select ACCEPTED_DEVIATION. [Отчёт](reviews/DEV-02.2.md) · [Visual QA](reviews/DEV-02.2-VISUAL-QA.md) |
| Текущая | DEV-02.3 IN_REVIEW. Перенос кнопок Pagination исправлен, проверены 12 исходных вариантов и 160 дополнительных сценариев. Сопоставлены 196 ACTIVE по 14 семействам, Regression Gate 8/8 PASS. Loading/Embedded Loading: 12/12 измерений с совпадением геометрии и типографики; Foundation CI push/PR на `43d2cf7` PASS. Empty/Error и Loading: 44 варианта ACCEPTED_DEVIATION владельцем, локальные browser 13/13 PASS, CI 651fbfd push/PR PASS. Card refinement: 44/44 геометрия, 196/196 типографика, browser 14/14 и CI 432308d PASS. Project HOTFIX: 12/12 geometry и цвет, CI f2fe22e PASS. 44 Card ACCEPTED_DEVIATION владельцем; всего 88/196. Table Cell/Row: 40/40 geometry, 112/112 typography, CI 01bcdd6 PASS, 40 ACCEPTED_DEVIATION; всего 128/196. Mobile Record HOTFIX-01d/e/f/g/h: ранее NOT_RUN; 8/8 ACTIVE, browser 16/16, Regression Gate 9/9 PASS, production build без кеша, [Foundation CI push](https://github.com/akkunov/build-control/actions/runs/49459488273) и [PR](https://github.com/akkunov/build-control/actions/runs/49459494984) на `a095177` PASS. 15.12.2026 владелец утвердил 8 вариантов и остаточные отклонения: ACCEPTED_DEVIATION; всего 136/196, осталось 60. [Решение](reviews/DEV-02.3.md#утверждение-8-вариантов-mobile-record). DataTable Ready: 8/8 геометрия, 128/128 типографика и цвета, Regression Gate 9/9 PASS, 20/20 браузерных сочетаний по отчёту, axe 0. [Foundation CI push](https://github.com/akkunov/build-control/actions/runs/49468621143) и [PR](https://github.com/akkunov/build-control/actions/runs/49468627220) на `76eade6` PASS. Владелец утвердил 8 вариантов и корректное disabled-состояние Pagination: ACCEPTED_DEVIATION; всего 144/196, осталось 52. [Решение](reviews/DEV-02.3.md#утверждение-8-вариантов-datatable-ready). [Отчёт](reviews/DEV-02.3-VISUAL-CALIBRATION.md) |
| Целевая ветка / проверенная интеграционная база / remote | `feat/dev-02-3-data-display` / `d1ee827` (`main`, merge PR №9, [Foundation CI PASS](https://github.com/akkunov/build-control/actions/runs/49209681523)) / `origin` (`akkunov/build-control`) |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. Для DEV-02.3 требуется решение владельца по адаптивной высоте Pagination, ошибкам подписей Figma и остальным отклонениям калибровки. |
| Следующая по основному маршруту | DEV-02.4 только после отдельной приёмки. Требования DEV-03.1 к полной интеграции RU/KY действуют. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.

DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS, Source integrity 5/5 PASS, Data Display Browser 12/12 PASS, Controls Browser 4/4 PASS, Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER, DD-02 и DD-03 PASS. DEV-02.3 IN_REVIEW, AT-48 NOT_RUN_APP, manual screen reader NOT_RUN.
