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
| Текущая | [DEV-04.2](specifications/DEV-04.2.md) IN_PROGRESS package A scoped local PASS on 60798f8, package B pending on stacked branch; [DEV-04.1](reviews/DEV-04.1.md) scoped local PASS, Keycloak + OIDC approved, CI/merge pending. DEV-03.2 separate draft PR #14, local PASS and visual acceptance; CI unresolved. |
| Целевая ветка / база | main / `9fd3a0a38997130f6db19c8291b669cbf288452a` Foundation CI №341 SUCCESS / akkunov/build-control |
| Активная ветка / checkpoint |  `feat/dev-04-2-auth-sessions`, stacked on PR #15 `c4e4bb81004e94686cc5fdb2a2e9b493798b9def`; exact candidate SHA in Git HEAD. PR #14 head 3e1df19, verified local 7/7 and 96 configs, 32 axe, 32 PNG; CI #361/#362 FAIL, cause unresolved, no merge. |
| Восстановление контекста | [CONTEXT-01](specifications/CONTEXT-01.md): протокол и стартовый prompt реализованы документацией; проверка отдельным новым чатом NOT_RUN. [Отчёт](reviews/CONTEXT-01.md). Пакеты A–E приняты владельцем. |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. DEV-02.4: original 64 PNG available in uploaded DS07 LIGHT/DARK_01(2) archives, manifest verified; tree/descendant metadata and File Key absent. Historic Dialog comparison 16/16 heights −1 px; new candidate measured 40/40; CI artifact quota worked around by verified local ZIP; owner accepted Package A deviations; original DS07 LIGHT/DARK_02 ZIP restored and verified 48/48; file key/descendant metadata absent, package B local runtime and raster audit complete; full CI PASS and owner accepted Package B deviations; DS09 LIGHT/DARK source ZIP restored 100/100; Package C candidate raster QA complete, both CI PASS and owner accepted; Package D full CI PASS and owner accepted; Package E accepted, CI #302/#303 success. Production checks open for repeated announcements, modal hosting, Safari and physical mobile. Preserve local evidence. Work clone Node 26.13.1 differs from 24.24.0 required. Historical local pnpm db:generate and full typecheck now PASS on 36278c9; fixture date uses browser-dependent MM/DD/YYYY (production localized date control verification remains open); 5 moderate dependency advisories для отдельного review до production. Manual screen reader NOT_RUN, production AT-48 NOT_RUN_APP, DD-01 DEFERRED_BY_OWNER. |
| Следующая по основному маршруту | DEV-04.1: local format and disposable PostgreSQL integration PASS on `0d376076c2b3516e6254275a75883300b7406353` (owner terminal evidence); migration deploy and repeat no-op, IAM assertions, rollback, runtime grants, health 200/503/200 and cleanup PASS. Earlier install, lint, Prisma generate and API typecheck/build PASS on 1cefae25; subsequent changes test/docs only. Keycloak + OIDC approved; CI #368/#369 FAIL (8 jobs each, foundation steps empty). PR #15 remains draft. DEV-04.2A local format/lint/generate/typecheck/build, API 3/3 and disposable real PostgreSQL 1/1 PASS on owner-reported 60798f8; CI #373/#374 FAIL, 8 jobs each, empty foundation steps. OIDC adapter, lockfile, Keycloak E2E and HTTP surface pending. DEV-04.3 scope/roles later. DEV-TOOLING-01 PAUSED except previously authorized local QA; finance PAUSED. No merge until authorized. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.

DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS, Source integrity 5/5 PASS, Data Display Browser 12/12 PASS, Controls Browser 4/4 PASS, Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER, DD-02 и DD-03 PASS. Исторический checkpoint DEV-02.3a (до итоговой приёмки), AT-48 NOT_RUN_APP, manual screen reader NOT_RUN.
