# PROJECT-STATE — BUILD CONTROL

Дата baseline: 10.12.2026. Состояние проверено 16.12.2026. Обновлять после каждой задачи, не превращать в журнал.

| Поле | Состояние |
|---|---|
| Операционный контракт | BUS-05 v1.0 + APPROVALS (LC-F01/F02 утверждены) |
| Эталон | LIFECYCLE-01: 50 PASS, 3 NOT_RUN; не приложение |
| Figma | DS-01–10, DIR-01–17 structural; native/visual не подтверждены, ENG частично; не удалять старое |
| Активный scope | DIR / ENG / BRG / WH, RU/KY приложение, RU-only новые Figma; Light/Dark, responsive |
| Финансы | PAUSED, никаких денежных эффектов |
| Последняя принятая DEV-задача | [DEV-03.1](reviews/DEV-03.1.md) ACCEPTED_WITH_DEVIATIONS, PR №13 merged; KY terminology approved. Prior DEV-02.5 and DEV-02.4 evidence retained. |
| Текущая | [DEV-03.2](specifications/DEV-03.2.md) IN_PROGRESS — owner Figma-export Header/Sidebar calibration + direct preferences candidate, [report](reviews/DEV-03.2.md); owner visual acceptance received; latest local QA 6/7, axe label-content mismatch corrected, fresh QA and CI pending. |
| Целевая ветка / база | main / `9fd3a0a38997130f6db19c8291b669cbf288452a` Foundation CI №341 SUCCESS / akkunov/build-control |
| Активная ветка / checkpoint | `feat/dev-03-2-shell-refinement`, baseline `ee2a3daefc12dc9065f4cabbdfb213b7ac2db183`; PR №14 draft; `72150da6a9b5fdc0821dedd29a55e446534fe668` local QA 7/7 PASS, hashes verified in DEV-03.2-Evidence-9xaGwn.zip; CI №351/352 FAIL (cause unconfirmed, logs unavailable). Owner rejected 1752304 visual polish and supplied own cabinet screenshot; exact exported Header/Sidebar CSS calibration requires new QA, current SHA from Git HEAD; no merge. Prior DEV-03.1 code `5870eee1b72991f62b570a61697f40b0d02898ae`, CI №337/338 SUCCESS (8/8 each), 96 configurations and 32 matching PNG preserved. |
| Восстановление контекста | [CONTEXT-01](specifications/CONTEXT-01.md): протокол и стартовый prompt реализованы документацией; проверка отдельным новым чатом NOT_RUN. [Отчёт](reviews/CONTEXT-01.md). Пакеты A–E приняты владельцем. |
| Историческая приёмка | DEV-00.1 ACCEPTED по решению владельца при постановке DEV-01.1. Покрытие экспорта DEV-01.1 — PASS_SCOPED_WITH_LIMITATIONS для токенов и проверенных ресурсов; full native/visual не подтверждены. |
| Блокеры | Для полной карты экранов нужны деревья AUTH Desktop/Mobile и DIR. DEV-02.4: original 64 PNG available in uploaded DS07 LIGHT/DARK_01(2) archives, manifest verified; tree/descendant metadata and File Key absent. Historic Dialog comparison 16/16 heights −1 px; new candidate measured 40/40; CI artifact quota worked around by verified local ZIP; owner accepted Package A deviations; original DS07 LIGHT/DARK_02 ZIP restored and verified 48/48; file key/descendant metadata absent, package B local runtime and raster audit complete; full CI PASS and owner accepted Package B deviations; DS09 LIGHT/DARK source ZIP restored 100/100; Package C candidate raster QA complete, both CI PASS and owner accepted; Package D full CI PASS and owner accepted; Package E accepted, CI #302/#303 success. Production checks open for repeated announcements, modal hosting, Safari and physical mobile. Preserve local evidence. Work clone Node 26.13.1 differs from 24.24.0 required. Historical local pnpm db:generate and full typecheck now PASS on 36278c9; fixture date uses browser-dependent MM/DD/YYYY (production localized date control verification remains open); 5 moderate dependency advisories для отдельного review до production. Manual screen reader NOT_RUN, production AT-48 NOT_RUN_APP, DD-01 DEFERRED_BY_OWNER. |
| Следующая по основному маршруту | FAST-TRACK-02 local QA and visual verification of DEV-03.2; owner visual acceptance received; new local QA + Foundation CI before explicitly authorized merge. DEV-04.1 IAM schema / auth ADR follows. DEV-TOOLING-01 PAUSED except explicitly approved QA runner; finance PAUSED. |
| Production AT-01–48 | NOT_RUN_APP |

Источник статуса задач — `docs/tasks/registry.json`; доказательства в `docs/reviews/`. Если пакет добавлен в существующую разработку, сверить факты и не сбрасывать актуальный статус. Обновлять только после проверки Git, тестов и решения владельца.

DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS, Source integrity 5/5 PASS, Data Display Browser 12/12 PASS, Controls Browser 4/4 PASS, Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER, DD-02 и DD-03 PASS. Исторический checkpoint DEV-02.3a (до итоговой приёмки), AT-48 NOT_RUN_APP, manual screen reader NOT_RUN.
