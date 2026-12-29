# Реестр утверждений и приоритетов

30.12.2026. Владелец принял ROLE-WORK-02 (bc573805c85c7d485f5ed0c8ad61bb429f4f46e6), поручил перенести сдачу работ, приёмку, замечания и прогресс по Figma в ROLE-ACCEPTANCE-03 и после проверок опубликовать ветку codex/role-acceptance-03 на GitHub.

30.12.2026. Владелец поручил по завершении работ опубликовать на GitHub все накопленные изменения проекта. Публикация в ветку codex/role-work-02. Приёмка второго этапа, слияние и развёртывание отдельно не утверждались.

30.12.2026. Владелец принял главные экраны ROLE-HOMES-01 и разрешил второй этап ROLE-WORK-02 — перенос объектов, работ, заданий и бригад по Figma.

30.12.2026. Владелец поручил продолжить ROLE-HOMES-01 и перенести оставшиеся показатели и сводки главных всех четырёх кабинетов по Figma. Приёмка пакета остаётся открытой.

29.12.2026. Владелец разрешил начать перенос дизайна в код с навигации и главных экранов директора, прораба, бригадира и кладовщика. Пакет ROLE-HOMES-01. Приёмка результата и других пакетов остаётся отдельным решением.

23.12.2026. Владелец принял DEV-12.4 на f823314 и поручил устранить визуальные расхождения кабинета директора. Для учёта отдельного пакета используется DIRECTOR-VISUAL-01. Проверки только локально, публикация без GitHub Actions. Допуск к пилоту остаётся закрытым.

23.12.2026. Владелец принял DEV-12.3 на f79cb2f и разрешил DEV-12.4. Проверки только локально, публикация ветки без GitHub Actions. Запуск пилота не разрешён.

23.12.2026. Владелец принял DEV-12.2 на b215080 и разрешил DEV-12.3. Проверки только локально, публикация ветки без GitHub Actions.

23.12.2026. Владелец принял DEV-12.1 на 5124ea0 и разрешил DEV-12.2. Проверки только локально, публикация ветки без GitHub Actions.

23.12.2026. Владелец принял DEV-11.4 на 4084650 и разрешил DEV-12.1. Проверки только локально, публикация ветки без GitHub Actions.

23.12.2026. Владелец принял DEV-11.3 на a6024b5 и разрешил DEV-11.4 — закрытие объекта.

23.12.2026. Владелец принял DEV-11.2 на 00647cb и разрешил DEV-11.3. Подтверждены оба формата экспорта R01–R06 — PDF и XLSX.

23.12.2026. Владелец принял DEV-11.1 на 1286283 и разрешил DEV-11.2 — шесть операционных отчётов.

23.12.2026. Владелец принял DEV-10.2 на a32bd93 и разрешил DEV-11.1 — начальные остатки и полная инвентаризация.

23.12.2026. Владелец принял DEV-10.1 на 75150b8 и разрешил DEV-10.2 — техническое состояние и обслуживание оборудования.

23.12.2026. Владелец принял DEV-09.8 на a98945f и разрешил DEV-10.1 — учёт и выдача оборудования.

23.12.2026. Владелец принял DEV-09.7 на 8011fdc и разрешил DEV-09.8 — отклонения, расследования и корректировки.

23.12.2026. Владелец принял DEV-09.6 на fd344d4 и разрешил DEV-09.7 — возвраты и прямые передачи.

23.12.2026. Владелец принял DEV-09.5 на 30a3fc5, разрешил DEV-09.6 локально с публикацией без GitHub Actions.

23.12.2026. Владелец принял DEV-09.4 на 90d7334 и разрешил DEV-09.5 локально с публикацией без GitHub Actions.

23.12.2026. Владелец принял DEV-09.3 на 9719a8b и разрешил DEV-09.4 локально с публикацией без GitHub Actions.

Дата фиксации: 10.12.2026. Основание: явные решения владельца в диалоге BUILD CONTROL.

- BUS-05 v1.0 утверждён как основной операционный контракт. Исходник неизменён.
- LIFECYCLE-01 и LC-F01/F02 утверждены. Статус эталона PASS_REFERENCE_MODEL, production NOT RUN.
- LC-F01: исходная отправка 300, получено 290 (285 пригодных и 5 повреждённых), 10 потерь. Отдельное решение по остаточной потребности. Повреждённое не считать пригодным обеспечением. Не использовать FULFILLED для ложного получения 300.
- LC-F02: закрытие только по актуальной полной итоговой сверке, после последнего движения либо документированная сверка всех последующих фактов. На старте реализовать строгий повтор полной сверки как простой безопасный вариант (предложение DEV-00).
- BUS-04.2 А, BUS-04.11 А, BUS-04.12 А: простой каталог, периодическая полная инвентаризация, шесть фиксированных складских форм. Не переносить отклонённые варианты В последних двух этапов.
- Финансы на паузе. BUS-02 сохраняется в исходном проекте; здесь не активируется ни один финансовый модуль. Тарифы, выплаты, начисления, денежные остатки и финансовые события исключены.
- Решение о начале разработки до завершения CLEAN/PROTO: этапы дизайна переходят в обязательный gate каждой затронутой функции, а не отменяются. Figma RU-only; старые RU/KY не удалять. Приложение RU/KY, Light/Dark, Desktop/Mobile.
- CLEAN-05.1: наличие 17 DIR-модулей и 1432 экранов по сводкам; не PASS_NATIVE и не визуальная приёмка. ENG подтверждён частично по именам корней; не считать полный кабинет принятым. Предварительный исторический отчёт прилагается с его исходным статусом.
- 14.12.2026 владелец утвердил DEV-02.2 по `ed24edb9b67e8aa69f7c36bf773fd843c2905264`. Functional Acceptance 15/15 PASS, Final Visual Acceptance 5/5 PASS. Button и Select — ACCEPTED_DEVIATION. Разрешён merge PR №9 с сохранением истории после обязательных удалённых проверок. Начало DEV-02.3 зависит от успешного Foundation CI на `main`. [Доказательства](../reviews/DEV-02.2.md).

- 14.12.2026 владелец явно утвердил остаточные визуальные отклонения 44 вариантов Empty/Error/Loading (32 + 12) по измерениям реализации `ad8fbb8` и Foundation CI `651fbfd` (push/PR success). Решение ACCEPTED_DEVIATION относится только к 44 ID из архива; не означает VISUAL_PASS и не разрешает merge PR №10. [Доказательства и список ID](../reviews/DEV-02.3.md#утверждение-44-вариантов).

- 14.12.2026 владелец утвердил 44 уникальных варианта Card Composition Refinement (KPI 12, Project 12, Brigade 8, Material 12), остаточные визуальные отклонения и корректные значения Progress вместо восьми ошибок подписи Figma. Решение ACCEPTED_DEVIATION по опубликованным card-refinement и project-card-refinement (последние 12 заменяют измерения только этих ID); исходный REFERENCE_INCONSISTENCY сохраняется. Merge PR №10 не разрешён. [Доказательства](../reviews/DEV-02.3.md#утверждение-44-карточек).

- 15.12.2026 владелец утвердил 40 вариантов Table Cell & Row Refinement (16 Cell, 24 Row) и остаточные визуальные отклонения: ACCEPTED_DEVIATION по опубликованному table-cell-row-refinement. Foundation CI на `01bcdd6` success. Данные Figma и классификация измерителя сохраняются; это не разрешение merge PR №10. [Доказательства](../reviews/DEV-02.3.md#утверждение-40-вариантов-таблиц).

- 15.12.2026 владелец явно утвердил все 8 вариантов Mobile Record (Work 4, Material 4), остаточные визуальные отклонения и результаты независимого аудита HOTFIX Evidence. ACCEPTED_DEVIATION на `a095177` (Foundation CI push/PR success); всего 136/196 ACTIVE. Это не VISUAL_PASS и не разрешение merge PR №10. [Доказательства и ID](../reviews/DEV-02.3.md#утверждение-8-вариантов-mobile-record).

- 15.12.2026 владелец утвердил 8 вариантов DataTable Ready (Works/Materials × Desktop/Mobile × Light/Dark), остаточные визуальные отклонения и корректное disabled-состояние Pagination с условием успешной публикации и CI. Условие выполнено на `76eade6` (Foundation CI push/PR success). ACCEPTED_DEVIATION, всего 144/196 ACTIVE. Семантика статусов и корректные значения Progress подлежат отдельной проверке; Figma не определяет бизнес-правила. Merge PR №10 не разрешён. [Доказательства](../reviews/DEV-02.3.md#утверждение-8-вариантов-datatable-ready).

- 15.12.2026 владелец приостановил PARALLEL-01–05 и отказался от WAVE-01: продолжать последовательную разработку, не заменять активную конфигурацию OpenCode. Предыдущие результаты диагностики сохранены, runtime isolation не подтверждена.

- 15.12.2026 владелец утвердил все 40 вариантов Badge & Progress (20 Work Badge, 20 Progress Bar), корректные подписи RU/KY, адаптивную геометрию Badge, контрастную границу Progress и остаточные визуальные отклонения. Условие публикации и CI выполнено на `722173f` (Foundation CI push/PR success). Всего 184/196 ACTIVE. Два исходных VISUAL_PASS сохраняются; остальные 38 приняты с отклонениями, исходные классификации не изменяются. Merge PR №10 не разрешён. [Доказательства](../reviews/DEV-02.3.md#утверждение-40-вариантов-badge--progress).

- 15.12.2026 владелец утвердил все 12 вариантов Pagination Refinement, корректную нумерацию, адаптивный перенос подписи, остаточные визуальные отклонения и результаты регрессии DataTable Ready 8/8. Условие публикации и CI выполнено на `d024995` (Foundation CI push/PR success). Все 196/196 ACTIVE приняты, 2 VISUAL_PASS и 194 ACCEPTED_DEVIATION; исходные классификации сохранены. Это не разрешение merge PR №10 и не production AT-48 PASS. [Доказательства](../reviews/DEV-02.3.md#утверждение-12-вариантов-pagination).

- 15.12.2026 владелец утвердил итоговый архитектурный и технический аудит DEV-02.3, 196/196 и документированные ограничения, разрешил merge PR №10 с сохранением истории после CI. Условия выполнены: `b67af69` push #92 / PR #93 success; merge `7ab89c7`, main [CI #94 success](https://github.com/akkunov/build-control/actions/runs/49491215466). DEV-02.3 ACCEPTED. Владелец также утвердил план DEV-02.4 и разрешил только DEV-02.4.0 Source Preflight, без изменений Figma и реализации компонентов. Финансы PAUSED, AT-48 NOT_RUN_APP.

- 15.12.2026 владелец утвердил DEV-02.4 scope (196 NEW, 16 Error State regression, 16 reuse, 4 finance excluded, 236 deferred) и подтвердил Source Preflight PASS_SCOPED_WITH_LIMITATIONS с переходом к DEV-02.4.1. Backdrop Dimmed #0F1724 с paint opacity 0.56 в обеих темах, семантика Scrim отдельно от Canvas; Menu Item только внутренняя композиция Popover. Figma read-only; финансовые сценарии исключены. REV-01 уточняет 16 reuse как 8 Loading и 8 Empty State по прежней принятой карте, без изменения суммарного scope. [Отчёт](../reviews/DEV-02.4-PREFLIGHT-REV01.md). OpenCode не используется. Runtime/visual/CI ещё NOT_RUN, merge не разрешён.

- 15.12.2026 владелец подтвердил переход от DEV-02.4.1 к DEV-02.4.2 после итоговой проверки: Foundation CI push #178 / PR #179 success на `65d6c4b6f99639a57b80b0bbe483e2200b0f327d`, Overlay 31/31 в каждом запуске, без пропусков. DEV-02.4.1 ACCEPTED (automated Chromium scope). Manual screen reader, Safari, physical mobile, production AT-48 остаются NOT_RUN; 5 moderate advisories отдельно перед production. DEV-02.4.2: 64 active (Header 8, Footer 16, Dialog 16, Confirmation 8, Alert Dialog 16), 4 Confirm payment исключены. Источники Figma read-only, RU/KY runtime, merge PR №11 не разрешён.

- 15.12.2026 владелец выбрал вариант А: DEV-02.4.2a ACCEPTED_WITH_DEVIATIONS, все 24 Header/Footer, 24/24 geometry, 0/24 exact pixel, остаточные визуальные отличия приняты. Local Windows Node 24.24.0/pnpm 12.28.0 на c6b189b: Chrome 9/9, 48 PNG, 24 KY comparisons; push CI #226 / PR #227 success. Исходные метрики сохраняются, не менять классификацию на VISUAL_PASS. Разрешён переход к DEV-02.4.2b Dialog (16), общая финальная Visual QA остаётся. Merge не разрешён, Figma read-only, финансы исключены.

- 15.12.2026 владелец утвердил FAST-TRACK-01 — Batch Development: приёмка связанных семейств пакетами, целевые проверки до публикации и полный Foundation CI на границах пакета, независимая архитектурная подготовка DEV-04.1 по DAG. DEV-TOOLING-01 PAUSED. Не отменяет обязательные проверки, явную приёмку визуальных отклонений, утверждение auth provider, read-only Figma, финансовые исключения и отдельное разрешение merge. [План](FAST-TRACK-01.md).

- 15.12.2026 владелец разрешил CONTEXT-01 — постоянный контекст разработки, актуальный стартовый prompt и восстановление checkpoint из GitHub. Не меняет scope, бизнес-логику, обязательные gates и разрешение merge. [Протокол](CONTEXT-01.md).

- 15.12.2026 владелец явно утвердил Package A: Dialog 16, Confirmation 8, Alert Dialog 16, всего 40/40 ACCEPTED_WITH_DEVIATIONS. Runtime/evidence SHA 11f95a2a659da5d12f761530cbfc1a7937b55458, Foundation CI #270/#271 success, Windows 34/34, 80 PNG, 40 KY comparison + 40 RU reviews. 40/40 width exact, 24 heights −1px, 14 −2px, 2 mobile Warning +22px; 0 exact geometry/pixels. Приняты документированные переносы текста, безопасные pending guards, neutral Badge, nonfinancial examples, исправленные сообщения и остаточные raster/border различия. CI #272/#273 success на docs-only 15d4a06. Владелец разрешил Package B (Drawer 16, Bottom Sheet 12, Popover 12) в FAST-TRACK-01. Не разрешены merge, изменения Figma, финансы, изменение бизнес-правил. [Final QA](../reviews/DEV-02.4.2-package-a-final-qa.md).

- 15.12.2026 владелец явно утвердил Package B — Drawer 16, Bottom Sheet 12, Popover 12, всего 40/40 ACCEPTED_WITH_DEVIATIONS. Evidence SHA 1c50cc3b1b8034f1202ebd2b271d5323c9ddee74, CI #282/#283 success 45/45 steps each, Windows 55/55 browser tests, 80 PNG, 40 KY comparisons + 40 RU reviews, 30/40 exact PNG widths, 36/40 heights within 2px, 0 exact geometry/pixels. Локальный полный typecheck оставался FAIL до генерации Prisma Client; CI typecheck PASS. Приняты документированные отклонения, но обязательная проверка локализации производственного поля даты RU/KY остаётся открытой до production (native MM/DD/YYYY в fixture не является приёмкой DatePicker). Разрешён Package C — Feedback Message 16, Toast 20, Alert 16, Inline Feedback 16, FAST-TRACK-01. Предыдущие evidence сохранять, merge запрещён. [QA](../reviews/DEV-02.4.3-package-b-qa.md).

- 15.12.2026 владелец условно утвердил Package C при успешном CI #291 на 36278c9; условие выполнено. Feedback Message 16, Toast 20, Alert 16, Inline Feedback 16, всего 68/68 ACCEPTED_WITH_DEVIATIONS. Evidence SHA 36278c9816a105ddb989a9c7ea03fca65735e8c9, Foundation CI #290/#291 success (48/48 successful job steps each; Feedback 17/17 and 136 PNG mandatory gates PASS; best-effort artifact upload quota failed in logs). Windows Prisma generation/Prettier/typecheck/Feedback 17/17 PASS; verified local ZIP 136 PNG, 68 KY and 68 RU, width exact 68/68, height +1px all, 0 exact geometry/pixels. Приняты документированные визуальные отклонения и безопасное controlled поведение. Повторные идентичные live announcements, modal-host integration, manual screen reader/Safari/physical mobile, date localization RU/KY и production AT-48 остаются обязательными открытыми проверками; не waived. Разрешён Package D — Skeleton 16, Error State regression 16, Loading reuse 8, Empty State reuse 8; previous evidence сохранить, merge запрещён. [QA](../reviews/DEV-02.4.4-package-c-qa.md).

- 15.12.2026 владелец условно утвердил Package D при успешных CI #296/#297 на 5889843; условие выполнено. Skeleton 16 NEW, Error State 16 regression, Loading 8 + Empty State 8 reuse, всего 48/48 ACCEPTED_WITH_DEVIATIONS. Evidence SHA 58898439f72c4f82a737406fbaaec7db6c05291a, оба Foundation CI success (51/51 steps each; System States 17/17, mandatory 96 PNG PASS; best-effort artifact upload quota failed), Windows Prisma/Prettier/typecheck/System States 17/17 PASS, verified 96 PNG, 32 direct source pairs + 16 historical reference visual/geometry checks, 48 RU; 48/48 KY exact width, all heights +1px, reused pixel diff NOT_RUN. Приняты документированные отклонения и переиспользование без изменения принятых компонентов. Обязательные production-проверки остаются OPEN. Разрешены Package E — Backdrop 8 и consolidated DEV-02.4 audit, FAST-TRACK-01; merge запрещён. [QA](../reviews/DEV-02.4.5-package-d-qa.md).

16.12.2026. Владелец принял Package E (8/8) с документированными отклонениями и DEV-02.4 целиком. Принято 228/228 вариантов (196 новых, 16 регрессионных, 16 переиспользованных). У двух Dark Dimmed сохранено затемнение 56% вместо непрозрачного экспорта Figma. Остальные 6 совпадают по RGBA. На коммите `3f2ce98277cb0d504777ef805f243c77fb6c24f4` проверки Foundation CI [#302](https://github.com/akkunov/build-control/actions/runs/49714507904) и [#303](https://github.com/akkunov/build-control/actions/runs/49714512622) завершились успешно. В каждом запуске прошли 53/53 шага, 46/46 тестов Overlay React и проверка 8 raw и 16 runtime PNG. Квота GitHub не позволила загрузить артефакты. Архив владельца относится к 10b646b, последующая правка теста изменила только форматирование. Полный локальный прогон не подтверждён. PR №11 остаётся открытым. Разрешена подготовка DEV-02.5. Слияние и выпуск не разрешены. [Аудит](../reviews/DEV-02.4-consolidated-audit.md).

При конфликте: явные утверждённые уточнения владельца > BUS-05 > исходный LIFECYCLE как модель > архитектурные предложения DEV-00 > макеты/старые предложения. Не изменять BUS-05 без согласованного дополнения. Открытые параметры §15 остаются открытыми. Эталон Python не переносить как production-код.

## Начало DEV-02.5

16.12.2026. Владелец разрешил слияние PR №11 с сохранением истории, проверку main и начало DEV-02.5. PR №11 слит в `a9f5808aad76304514b61d97e7cae76cebd8d876`. Foundation CI [№306](https://github.com/akkunov/build-control/actions/runs/49717984289) — SUCCESS. DEV-02.5 IN_PROGRESS. Слияние следующего PR и выпуск требуют отдельного решения.

## Приёмка DEV-02.5 и начало DEV-03.1

16.12.2026. Владелец принял DEV-02.5 с документированными отклонениями (ACCEPTED), разрешил слияние PR №12 с сохранением истории, проверку main и начало DEV-03.1. Восемь коммитов вошли в [merge d6f53fc](https://github.com/akkunov/build-control/commit/d6f53fc3195c2b9193c943dd9104d28393531cd3). [Foundation CI №323](https://github.com/akkunov/build-control/actions/runs/49733949051) — SUCCESS, 7/7 заданий, 56/56 шагов foundation. Новый PR и выпуск требуют отдельного решения.

На `c01c6799dbbad2c6540681c53bbed3fb1b50618f` [№321](https://github.com/akkunov/build-control/actions/runs/49730250867) и [№322](https://github.com/akkunov/build-control/actions/runs/49730257183) прошли 7/7 заданий каждый. Проверены имя и фокус диалога, вложенная ошибка, повторные DOM-события и календарная дата RU/KY. Строгое сравнение дало 207/208 (Core 144/144, Overlay 63/64). В form-ru-dark-390.png разошлись 16 пикселей на скруглениях, максимум один уровень канала. Причина не установлена. Владелец принял отклонение. Порог сравнения сохранён. Архивы и журналы в DEV-02.5-Audit-321-322.zip. До production открыты диктор, Safari, реальные устройства, нативный календарь, терминология KY, другие форматы KY и пять предупреждений Moderate. AT-48 NOT_RUN_APP.

- 16.12.2026: Owner accepted DEV-03.1 with deviations and KY terminology, authorized merge PR #13; main 9fd3a0a38997130f6db19c8291b669cbf288452a, CI #341 SUCCESS.
- Owner accepted DEV-03.2 visual design and direct settings; verified local 7/7 at 3e1df19, remote CI #361/#362 failed, PR #14 remains draft with no merge authorization.
- FAST-TRACK-02 local QA and evidence exception approved; other DEV-TOOLING-01 tasks PAUSED. Owner authorized independent DEV-04.1; specific auth provider and session architecture still require owner decision. No finance or Figma changes.

## DEV-04.2 REV-01

16.12.2026: owner approved replacing Keycloak + OIDC with Better Auth + NestJS + Prisma and own RBAC/Scope, compatibility audit and continued development without merge. Prior Keycloak evidence preserved; no finance, Figma or DEV-TOOLING-01 expansion. [Specification](DEV-04.2.md).

## DEV-04.2 C4 — account lifecycle

16.12.2026: owner approved C4 account lifecycle/security and explicitly selected a separate system administrator (not DIR/ENG/BRG/WH) for creation, deactivation and role assignment, and password recovery via administrator-issued one-time code rather than email delivery. No automatic administrator assignment, public signup, financial privileges or production activation. Bootstrap/admin authentication and recovery-code transport, expiry, consumption, throttling and transactional credential/session/audit policy require implementation and testing. No merge.

- 17.12.2026: Owner authorized proceeding with the protected administrative HTTP/UI slice after the local internal identity lifecycle PASS on d47ceaa. No production activation or merge authorized; recovery delivery and MFA gates remain open.

- 17.12.2026: Владелец утвердил локальную разработку без MFA; для системного администратора MFA обязателен до production. Метод MFA, enrollment/recovery и критерии production-приёмки требуют отдельного проектирования и проверки; production и merge не разрешены.

- 17.12.2026: Владелец разрешил выполнить текущие C4-задачи одним пакетом: сверка локальной копии/GitHub, проверки безопасности, сборки, PostgreSQL/HTTPS, RU/KY visual/a11y аудит, исправления и Evidence. Это продолжение DEV-04.2; не приёмка, не разрешение merge/production и не начало DEV-04.3.

- 18.12.2026: владелец потребовал восстановить соответствие AUTH-01/Figma и устранить невозможность ввода при ручном локальном QA. Разрешены исправления текущего C4 и пригодный для ручной проверки HTTPS-стенд; это не визуальная приёмка и не разрешение merge. Рабочая среда отключилась до публикации исходников; [checkpoint](../reviews/DEV-04.2-AUTH-UI-recovery-20261218.md). MFA администратора перед production остаётся обязательным.

- 18.12.2026: после восстановления подключения продолжается ранее разрешённое исправление AUTH-01 и ручного HTTPS QA. Поля по HTTP остаются fail-closed, реальная ручная проверка — через отдельный одноразовый HTTPS-стенд. Финансы PAUSED, backend email/password сохранён; визуальной приёмки и merge нет. [Отчёт](../reviews/DEV-04.2-AUTH-UI-20261218.md).

- 18.12.2026: владелец после локальной проверки подтвердил «хорошо теперь все подходит». Приняты просмотренные AUTH-экраны/оформление и ручной HTTPS-вход. Это не закрывает весь DEV-04.2, отдельные AUTH-03/04, приёмку dependency DEV-04.1, production security и не разрешает merge. KY специализированная терминология, manual screen reader/Safari/физические устройства не считаются отдельно проверенными. [Приёмка и следующий пакет](../reviews/DEV-04.2-next-package-20261218.md).

- 18.12.2026. Владелец подтвердил «все хорошо» после просмотра четырёх скриншотов на `1e78f003f4dfae7de03762586c10dd0808871522`. Визуально приняты AUTH-03 (отказ в доступе) и AUTH-04 (нет подключения) на русском языке в вариантах Desktop Light 1440 и Mobile Dark 390. Решение не распространяется на остальные состояния, очередь DEV-07.1 или весь DEV-04.2. [Отчёт](../reviews/DEV-04.2-AUTH-03-04-20261218.md).

- 18.12.2026. Владелец утвердил DEV-04.1 и DEV-04.2 в проверенных границах, разрешил последовательное слияние PR №15 и №17 с проверкой CI, затем начало DEV-04.3 через Codex CLI. Разрешение на слияние DEV-04.3 и deployment не выдавалось. Приёмка ограничена IAM и проверенным локальным HTTPS-контуром. Полная сверка AUTH-02, KY-терминология, Safari, физические устройства и экранный диктор остаются открытыми. Перед production обязательны MFA системного администратора и проверка процедуры восстановления. Офлайн-очередь и конфликты остаются в DEV-07.1. Полные AT-02 и AT-48 не подтверждены. [Итоговый аудит](../reviews/DEV-04-FINAL-AUDIT.md).

- 18.12.2026. Владелец принял DEV-04.3 на `be65768f556a127cb3b050bc78c10f2126e7e7a0` в проверенных границах с отклонениями DIR-15. Геометрия сверена по дереву Figma, изображения — по HTML-превью. Нативные PNG и остальные состояния полностью не сверены. Состав меню и сценарий приглашения сотрудников остаются ограниченными. [Отчёт](../reviews/DEV-04.3-REFINEMENT.md). Решение касается приёмки, отдельного разрешения на слияние PR №18 нет.

- 18.12.2026. Владелец разрешил слияние PR №18 после успешного CI и начало DEV-04.4 через Codex CLI после успешной проверки main. Оба условия выполнены. [Результаты](../reviews/DEV-04.4.md). Разрешение на merge DEV-04.4 не выдавалось.

- 18.12.2026. Владелец утвердил DEV-04.4 в проверенных границах и переход к DEV-04.5 после слияния PR №19 и проверки main. AT-44 проверен на DIR-15. AT-47 ограничен outbox и идемпотентным тестовым получателем. Сквозная доставка уведомлений и экспорта остаётся открытой. [Отчёт](../reviews/DEV-04.4.md).

- 18.12.2026. Владелец принял DEV-04.5 в проверенных границах файлового API, разрешил слияние PR №20 и после успешного CI main начало DEV-05.1 с предварительной сверкой DIR-02/03. Сквозные проверки предметных модулей, лимиты и настройка ClamAV для production остаются открытыми. [Результаты](../reviews/DEV-04.5.md).

- 18.12.2026. Решение владельца — DEV-05.1, вариант Б. Директор может сохранить черновик и активировать объект без прораба. До назначения ответственность за объект остаётся у директора. Директор может назначить прораба позже и заменить его другим на действующем объекте без повторной активации. [Критерии проверки](../reviews/DEV-05.1.md).

- 19.12.2026. Владелец разрешил реализацию пунктов 1–7 в DEV-05.1 одним пакетом. В объём входят редактирование названия и адреса, копирование структуры без работ и назначений, массовое добавление блоков, этажей и зон, фильтры истории, причины изменений, сводка и шахматка. Архив, экспорт и фото вне пакета. Приёмка и слияние PR №21 остаются отдельными решениями.

- 19.12.2026. Владелец принял DEV-05.1 с дополнениями 1–7, разрешил слияние PR №21 и переход к DEV-05.2. Разрешение на слияние относится только к PR №21.


- 20.12.2026. Владелец разрешил продолжить DEV-05.2 пакетом справочника DIR-14, включая поиск, фильтрацию и защиту от дублей. Тарифы исключены. Слияние PR №22 не согласовано.


- 20.12.2026. Владелец принял DEV-05.2 после аудита, разрешил слияние PR №22 и начало DEV-05.3. Слияние DEV-05.3 не разрешалось.

- 21.12.2026. Владелец запросил привести существующие компоненты объектов, создания и навигации к экспорту DIR-02/03. Отдельный образец бригад ожидается. Слияние №23 не согласовано.


- 21.12.2026. Для каждого реализуемого раздела владелец запросил по 10 демонстрационных записей в ручном тестовом стенде. Использовать связанные данные в одноразовой базе qa:auth и сохранять отдельные проверки пустых состояний. Производственную базу не заполнять.

- 21.12.2026. Владелец запросил массовый выбор зон в плане работ, показ исполнителей в карточке объекта и поручил аудит DEV-05.3. Приёмка с ограничением AT-30 и слияние PR №23 ожидают отдельного решения.

- 22.12.2026. Владелец принял DEV-05.3 с ограничением AT-30, разрешил слияние PR №23 и начало DEV-06.1. Передача без доверенной сверки остаётся заблокированной. Слияние DEV-06.1 отдельно не согласовано.

- 22.12.2026. После локальной проверки владелец принял DEV-06.1, разрешил слияние PR №24 и начало DEV-07.1. Приёмка DEV-07.1 отдельно.

- 22.12.2026. Владелец согласовал один задаваемый локально пароль от 12 символов для всех тестовых ролей временного стенда. Политика входа приложения сохраняется.

- 22.12.2026. Владелец подтвердил DEV-07.1, слияние PR №25 и начало DEV-07.2 с очередью, фильтрами, историей, мотивированным возвратом, прогрессом и демоданными. Слияние DEV-07.2 отдельно.

- 22.12.2026. Владелец разрешил начать DEV-07.3. Пакет основан на PR №26 без слияния. Разрешение на слияние DEV-07.2 и DEV-07.3 не получено.

- 22.12.2026. После DEV-07.3 по решению владельца разработка переходит в локальный Codex. Проверки и изменения выполняются в рабочем дереве. Публикация и слияние отдельно по команде владельца.

23.12.2026. Владелец принял DEV-08.1 с указанными в отчёте ограничениями и разрешил локальную разработку DEV-08.2.

23.12.2026. Владелец принял DEV-08.2 с ограничениями из отчёта и разрешил локальную разработку DEV-08.3.

23.12.2026. Владелец принял DEV-08.3 на aa96f8c и разрешил разработку DEV-09.1 локально.

23.12.2026. Владелец принял DEV-09.1, разрешил локальную разработку DEV-09.2 и публикацию на GitHub.

23.12.2026. Владелец принял DEV-09.2 на 48c396b, разрешил локальную разработку DEV-09.3 и публикацию без запуска GitHub Actions.
