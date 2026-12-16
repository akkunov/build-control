# PROJECT-STATE — BUILD CONTROL

Дата baseline: 10.12.2026. Состояние проверено 16.12.2026. Обновлять после каждой задачи, не превращать в журнал.

| Поле | Состояние |
|---|---|
| Операционный контракт | BUS-05 v1.0 + APPROVALS (LC-F01/F02 утверждены) |
| Эталон | LIFECYCLE-01: 50 PASS, 3 NOT_RUN; не приложение |
| Figma | DS-01–10, DIR-01–17 structural; native/visual не подтверждены, ENG частично; не удалять старое |
| Активный scope | DIR / ENG / BRG / WH, RU/KY приложение, RU-only новые Figma; Light/Dark, responsive |
| Финансы | PAUSED, никаких денежных эффектов |
| Последняя принятая DEV-задача | [DEV-03.1](reviews/DEV-03.1.md) ACCEPTED with deviations, PR #13 merged; DEV-03.2 owner visual accepted and local evidence verified, remote gate open. |
| Текущая | DEV-04.2 REV-01 IN_PROGRESS — [Better Auth specification](specifications/DEV-04.2.md), [audit](reviews/DEV-04.2.md). DEV-04.1 PR #15 remains unmerged; DEV-03.2 PR #14 separate. |
| Целевая ветка / база | main / `9fd3a0a38997130f6db19c8291b669cbf288452a` Foundation CI №341 SUCCESS / akkunov/build-control |
| Активная ветка / checkpoint | feat/dev-04-2-rev-01-better-auth; base PR #15 `c4e4bb81004e94686cc5fdb2a2e9b493798b9def`; draft PR #17; Package A local PASS aebdcb6; Package B1 local PASS 4a61740; B2 local PASS 5b96732; C1 owner local PASS b9f7ab8; C2 login UI candidate; exact current checkpoint in Git HEAD. Keycloak PR #16 `59fe4fcd7872d098c7a96ca83ab69e3b9e5a8d91` historical; no merge. PR #14 remote gate unresolved. |
| Восстановление контекста | [CONTEXT-01](specifications/CONTEXT-01.md): протокол и стартовый prompt реализованы документацией; проверка отдельным новым чатом NOT_RUN. [Отчёт](reviews/CONTEXT-01.md). Пакеты A–E приняты владельцем. |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. DEV-02.4: original 64 PNG available in uploaded DS07 LIGHT/DARK_01(2) archives, manifest verified; tree/descendant metadata and File Key absent. Historic Dialog comparison 16/16 heights −1 px; new candidate measured 40/40; CI artifact quota worked around by verified local ZIP; owner accepted Package A deviations; original DS07 LIGHT/DARK_02 ZIP restored and verified 48/48; file key/descendant metadata absent, package B local runtime and raster audit complete; full CI PASS and owner accepted Package B deviations; DS09 LIGHT/DARK source ZIP restored 100/100; Package C candidate raster QA complete, both CI PASS and owner accepted; Package D full CI PASS and owner accepted; Package E accepted, CI #302/#303 success. Production checks open for repeated announcements, modal hosting, Safari and physical mobile. Preserve local evidence. Work clone Node 26.13.1 differs from 24.24.0 required. Historical local pnpm db:generate and full typecheck now PASS on 36278c9; fixture date uses browser-dependent MM/DD/YYYY (production localized date control verification remains open); 5 moderate dependency advisories для отдельного review до production. Manual screen reader NOT_RUN, production AT-48 NOT_RUN_APP, DD-01 DEFERRED_BY_OWNER. |
| Следующая по основному маршруту | REV-01 Package A owner local 7-command gate PASS on aebdcb6 (all migrations and health transition verified; original timeout not reproduced). Package B1 local gate PASS on 4a61740, including all four migrations, real sessions 1/1 and health tests 2/2. B2 local gate PASS 5b96732 (five migrations, HTTP and persistent login limits). C1 local runtime gate PASS b9f7ab8 (3/3 API tests, 1/1 PostgreSQL, default 404 / opt-in anonymous 401). C2 /login UI candidate NOT_RUN; next local provisioning and same-origin TLS proxy/browser integration; recovery and production activation gated. Advisory review still open; CI #394/#395 FAIL, 8 jobs each, job steps not returned. DEV-04.1 historical local evidence preserved in report; remote CI #368/#369 failed with empty steps. DEV-04.3 RBAC/Scope after auth. Finance and DEV-TOOLING-01 PAUSED except authorized local QA. No merge. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.

DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS, Source integrity 5/5 PASS, Data Display Browser 12/12 PASS, Controls Browser 4/4 PASS, Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER, DD-02 и DD-03 PASS. Исторический checkpoint DEV-02.3a (до итоговой приёмки), AT-48 NOT_RUN_APP, manual screen reader NOT_RUN.
