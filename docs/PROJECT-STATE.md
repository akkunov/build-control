# PROJECT-STATE — BUILD CONTROL

> **18.12.2026 — AUTH UI correction IN_PROGRESS / BLOCKED_ENV.** Владелец отклонил визуальное соответствие C4 и запросил исправление ввода. Изменения AuthFrame/PasswordInput и ручной HTTPS-стенд подготовлены только в отключившейся агентской среде, **не опубликованы**. GitHub пока не содержит qa:auth. До обрыва 24 HTTP UI-конфигурации и HTTPS preference controls PASS; новый PostgreSQL/HTTPS gate BLOCKED_ENV. См. [checkpoint восстановления](reviews/DEV-04.2-AUTH-UI-recovery-20261218.md). Приёмки/merge нет; следующий шаг — восстановить рабочую копию и завершить QA/публикацию этого же пакета.

Дата baseline: 10.12.2026. Состояние проверено 17.12.2026. Обновлять после каждой задачи, не превращать в журнал.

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
| Активная ветка / checkpoint | Draft PR #17; parent `fb77f085cec06752f0f21c9228678b34d75b7923`, source unchanged since owner-tested 40ebf95. C4 local READY_FOR_OWNER_REVIEW, не ACCEPTED: PG/HTTPS/72 UI PASS, CI #434/#435 PASS. [Пакет приёмки](reviews/DEV-04.2-C4-final-review-20261217.md). Full DEV-04.2 IN_PROGRESS; no merge. |
| Восстановление контекста | [CONTEXT-01](specifications/CONTEXT-01.md): протокол и стартовый prompt реализованы документацией; проверка отдельным новым чатом NOT_RUN. [Отчёт](reviews/CONTEXT-01.md). Пакеты A–E приняты владельцем. |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. DEV-02.4: original 64 PNG available in uploaded DS07 LIGHT/DARK_01(2) archives, manifest verified; tree/descendant metadata and File Key absent. Historic Dialog comparison 16/16 heights −1 px; new candidate measured 40/40; CI artifact quota worked around by verified local ZIP; owner accepted Package A deviations; original DS07 LIGHT/DARK_02 ZIP restored and verified 48/48; file key/descendant metadata absent, package B local runtime and raster audit complete; full CI PASS and owner accepted Package B deviations; DS09 LIGHT/DARK source ZIP restored 100/100; Package C candidate raster QA complete, both CI PASS and owner accepted; Package D full CI PASS and owner accepted; Package E accepted, CI #302/#303 success. Production checks open for repeated announcements, modal hosting, Safari and physical mobile. Preserve local evidence. Work clone Node 26.13.1 differs from 24.24.0 required. Historical local pnpm db:generate and full typecheck now PASS on 36278c9; fixture date uses browser-dependent MM/DD/YYYY (production localized date control verification remains open); 5 moderate dependency advisories для отдельного review до production. Manual screen reader NOT_RUN, production AT-48 NOT_RUN_APP, DD-01 DEFERRED_BY_OWNER. |
| Следующая по основному маршруту | Решение владельца по ограниченной технической приёмке C4; затем явный план остатка DEV-04.2 (AUTH-03/04, dependency DEV-04.1, visual/KY gates). Production MFA/operator/TLS/grants/advisory/load остаются OPEN. DEV-04.3 не начат. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.

DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS, Source integrity 5/5 PASS, Data Display Browser 12/12 PASS, Controls Browser 4/4 PASS, Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER, DD-02 и DD-03 PASS. Исторический checkpoint DEV-02.3a (до итоговой приёмки), AT-48 NOT_RUN_APP, manual screen reader NOT_RUN.
