# PROJECT-STATE — BUILD CONTROL

Дата baseline: 10.12.2026. Состояние проверено 16.12.2026. Обновлять после каждой задачи, не превращать в журнал.

| Поле | Состояние |
|---|---|
| Операционный контракт | BUS-05 v1.0 + APPROVALS (LC-F01/F02 утверждены) |
| Эталон | LIFECYCLE-01: 50 PASS, 3 NOT_RUN; не приложение |
| Figma | DS-01–10, DIR-01–17 structural; native/visual не подтверждены, ENG частично; не удалять старое |
| Активный scope | DIR / ENG / BRG / WH, RU/KY приложение, RU-only новые Figma; Light/Dark, responsive |
| Финансы | PAUSED, никаких денежных эффектов |
| Последняя принятая DEV-задача | [DEV-02.5](reviews/DEV-02.5.md) ACCEPTED с отклонениями, 207/208, PR №12 слит. История [DEV-02.4](reviews/DEV-02.4-consolidated-audit.md) сохранена. |
| Текущая | [DEV-03.1](specifications/DEV-03.1.md) IN_PROGRESS — READY_FOR_OWNER_REVIEW_WITH_DEVIATIONS. [Карта навигации и RU/KY](reviews/DEV-03.1.md). |
| Целевая ветка / база | main / `d6f53fc3195c2b9193c943dd9104d28393531cd3` Foundation CI №323 SUCCESS / akkunov/build-control |
| Активная ветка / checkpoint | `feat/dev-03-1-application-shell`, PR №13, owner review pending. Проверенный код `5870eee1b72991f62b570a61697f40b0d02898ae`, Foundation CI №337/338 SUCCESS (8/8 каждый); 96/96, 32 axe без нарушений, 32/32 PNG совпадают. Новый docs-only HEAD требует CI. |
| Восстановление контекста | [CONTEXT-01](specifications/CONTEXT-01.md): протокол и стартовый prompt реализованы документацией; проверка отдельным новым чатом NOT_RUN. [Отчёт](reviews/CONTEXT-01.md). Пакеты A–E приняты владельцем. |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. DEV-02.4: original 64 PNG available in uploaded DS07 LIGHT/DARK_01(2) archives, manifest verified; tree/descendant metadata and File Key absent. Historic Dialog comparison 16/16 heights −1 px; new candidate measured 40/40; CI artifact quota worked around by verified local ZIP; owner accepted Package A deviations; original DS07 LIGHT/DARK_02 ZIP restored and verified 48/48; file key/descendant metadata absent, package B local runtime and raster audit complete; full CI PASS and owner accepted Package B deviations; DS09 LIGHT/DARK source ZIP restored 100/100; Package C candidate raster QA complete, both CI PASS and owner accepted; Package D full CI PASS and owner accepted; Package E accepted, CI #302/#303 success. Production checks open for repeated announcements, modal hosting, Safari and physical mobile. Preserve local evidence. Work clone Node 26.13.1 differs from 24.24.0 required. Historical local pnpm db:generate and full typecheck now PASS on 36278c9; fixture date uses browser-dependent MM/DD/YYYY (production localized date control verification remains open); 5 moderate dependency advisories для отдельного review до production. Manual screen reader NOT_RUN, production AT-48 NOT_RUN_APP, DD-01 DEFERRED_BY_OWNER. |
| Следующая по основному маршруту | DEV-03.1 — визуальный и лингвистический review выполнен; отклонения и KY рекомендации в отчёте, решение владельца и CI документационного HEAD ожидаются. Далее DEV-04.1 IAM schema / auth ADR; серверный доступ, manual a11y, Safari/physical mobile и AT-48 не подтверждены. DEV-TOOLING-01 PAUSED. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.

DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS, Source integrity 5/5 PASS, Data Display Browser 12/12 PASS, Controls Browser 4/4 PASS, Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER, DD-02 и DD-03 PASS. Исторический checkpoint DEV-02.3a (до итоговой приёмки), AT-48 NOT_RUN_APP, manual screen reader NOT_RUN.
