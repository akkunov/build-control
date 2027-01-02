# BUILD CONTROL — мастер-план разработки v1.0

Дата базового плана 10.12.2026. Основной контракт BUS-05 + утверждённые LC-F01/F02 (`specifications/APPROVALS.md`). 43 задачи, dependency DAG, 22 OPS, 48 AT. Актуальные статусы ведутся в `PROJECT-STATE.md` и реестре. Архитектура и версии: `architecture/MONOREPO.md`, `architecture/STACK.md`. Реестр: `tasks/REGISTRY.md` и machine-readable JSON. Трассировка: `acceptance/TRACEABILITY.md`.

## Справочники для строительства

План принят 01.01.2027. Каждый пакет сдаётся отдельно. Ориентиры объёма относятся к первой версии, принадлежность к организации и правила BUS-05 сохраняются.

| Этап | Результат |
| --- | --- |
| 23 | Готовая двуязычная база для строительства в Кыргызстане. 30–50 простых единиц, 80–120 категорий, 3 000–5 000 материалов, 500–1 000 инструментов и оборудования, 1 000–2 000 расходников и комплектующих. |
| 24 | Справочник 800–1 500 видов работ с единицами измерения. |
| 25 | Выбор разделов и автоматическое наполнение организации, поиск, импорт Excel и разрешение дублей с сохранением изменений пользователя. |
| 26 | Связь работ с материалами, проверенные нормы и расчёт потребности с учётом действующих версий и полномочий. |
| 27 | Дополнение по решению владельца от 01.01.2027. Разобрать оставшиеся 654 вида работ, расширить подбор и обозначить работы без расходных материалов. Проверка норм обязательна. |
| 28 | По решению владельца от 01.01.2027. В сводке потребности объекта рассчитать дефицит с учётом складских остатков и резервов. Подготовить проект заявки на пополнение по недостающим позициям. |
| 29 | По решению владельца от 01.01.2027. Объединить потребности активных объектов организации в единую заявку на пополнение. Вычесть доступный запас общих складов один раз по материалу, показать вклад объектов и сохранить отдельные расчёты. |
| 30 | По решению владельца от 01.01.2027. Подготовить сводную заявку и отдельные заявки объектов к ручной передаче поставщику. Excel, PDF и печать, категории, материалы, количества и единицы. Без финансов и отправки. |
| 31 | По решению владельца от 01.01.2027. Журнал заявок на пополнение и контроль поставок. Связать складской приход с зафиксированной заявкой, показать частичные поставки и остаток по каждой позиции, исключить повторное оприходование и закрыть полностью исполненную заявку. Без финансов. |
| 32 | По решению владельца от 02.01.2027. Несколько материалов в накладной поставщика, заполнение из заявки и приёмка одной операцией. Сохранять расхождения по строкам, фотографии и файлы накладной. История поставок по поставщикам. Без финансов. |
| 33 | По решению владельца от 02.01.2027. Единый справочник поставщиков с контактами и реквизитами, связь с материалами, автозаполнение накладной, контроль недопоставок и сроков довоза, история расхождений и надёжность по фактам поставок. Без финансов. |
| 34 | По поручению владельца от 02.01.2027. [Показ четырёх кабинетов и руководство](users/README.md), [локальная репетиция на ЖК «Ала-Тоо»](pilot/README.md) и форма для структуры, назначений и начальных остатков одного реального объекта. Создать с нуля второй учебный объект ЖК «Көк-Жар», проверить [подготовку к переносу](pilot/launch.md) на изолированном стенде. Условия допуска сотрудников сверяются отдельно. |

По дополнительному [поручению владельца](specifications/APPROVALS.md) после проверки этапа 33 объединить актуальную разработку с `main`, пройти полный цикл от создания до закрытия объекта во всех четырёх ролях и устранить выявленные ошибки. Проверенный результат опубликовать на GitHub. Старые экспериментальные ветки остаются отдельно. Решение о запуске пилота принимается отдельно.

## Scope & milestones

| Wave | Результат | Gate |
|---|---|---|
| DEV-00 | Репозиторий и health vertical slice | Чистый checkout, CI, DB migration + smoke, no finance |
| DEV-01 | Экспорт действующего DS, выборочные эталоны экранов, архитектурный фундамент RU/KY | Верифицированный контракт токенов, read-only, [DEV-01.2b](specifications/DEV-01.2b.md) перед UI Component Foundation |
| DEV-02 | React DS + Storybook | Визуальная и компонентная приёмка, themes/a11y |
| DEV-03 | Shell, i18n, маршруты | Responsive, no financial routes |
| DEV-04 | IAM, RBAC, infra | Tenant isolation, policies, idempotency, real DB, files |
| DEV-05/06 | Объекты, планы, бригады, шахматка | Реальное создание, scope, плановые лимиты |
| DEV-07 | Сдача, частичная приёмка, дефекты | 80+20=100, offline drafts, no finance |
| DEV-08 | Каталог, места, ledger | Decimal, stock holds, concurrency, opening balance |
| DEV-09 | Нормы, заявки, выдача, расход, возврат, исключения | 300→280+20, LC-F01, actual vs acceptance, immutable corrections |
| DEV-10 | Equipment | Unique asset, loan, condition, maintenance |
| DEV-11 | Полная инвентаризация, отчёты, закрытие | R01–R06, LC-F02, all blockers, no forecasts |
| DEV-12 | Production acceptance / pilot gate | 48 AT, 4 roles, restore, performance, security |

Последовательность основного потока DEV-00→01→02→03→04→05→06→07→08→09→10→11→12. DAG допускает независимую IAM/schema работу только после foundation; не нужно параллелить без ресурсов. Каждый функциональный срез содержит API, migration, permissions, UI, тесты и UX gate. DEV-12.1 финализирует интеграцию, а не откладывает весь UI до конца. No separate release for financial module. Figma prototype can be deferred; real E2E mandatory. Старые макеты сохранять, визуальные пробелы BRG/WH решать непосредственно перед соответствующим срезом. Дизайн только RU, приложение RU/KY.

## FAST-TRACK-01 — Batch Development

15.12.2026: владелец утвердил пакетный маршрут DEV-02.4–02.5 и независимую подготовку DEV-04.1. Идентификаторы и зависимости реестра сохраняются; меняется гранулярность реализации и приёмки, не состав обязательных gates. [Пакеты и правила](specifications/FAST-TRACK-01.md). DEV-TOOLING-01 PAUSED.

## UX and data gates
DIR: overview/project/matrix/brigades/exceptions/inventory/reporting/roles/audit. ENG: scoped projects, assignments, submissions/acceptance, defects, material requests & consumption. BRG: own tasks, reports, materials, tools; mobile-first. WH: simple catalog, stock, transfers/returns, equipment, count; only scoped warehouses. Auth common. No payroll/debt/payment/tariff. Existing DIR-10/13 and ACC remain reference-only. No Telegram requirement P0 (internal notification registry first).

Business invariants I01–I15 from BUS-05 remain authoritative. DB transactions, scope, audit, idempotency, projection rebuild, rollback. LC test fixture 1000 bags, 100 m²; 220 consumed, 10 lost, 770 central after disposition; one returned asset. Model evidence 50 PASS/3 NOT_RUN, no application acceptance. Real E2E must run against PostgreSQL with separate role sessions, not the Python model alone. Acceptance traceability must include command, expected/actual, logs and test path. Separate smoke vs integration vs UI vs visual. For each wave use PR, review, owner acceptance. No destructive schema changes without review and backup. CI/Linux and local Windows reproducibility.

## Open decisions and release blockers
1. DEV-00: actual registry/engines/peer compatibility, repo location, local Docker availability. Proposed Node26/PG18/Prisma7, exact pins after proof. No need for new cloud account.
2. DEV-04: Better Auth/NestJS/Prisma approved in REV-01; local sessions and lifecycle verified. Production hosting/session and MFA/operator policies, tenancy, retention and deployment review remain open. DEV-04.1 acceptance and AUTH-03/04 evidence must be reconciled before full DEV-04.2 closure; no fake auth accepted in production.
3. DEV-08/09: real decimal scales/units, stock policy, transaction isolation, cumulative rules, thresholds and reservation times. Fixture values 10% etc not production defaults; if policy missing, deny delegated excess and explicit independent decision.
4. DEV-10/11: equipment critical inspection policy, full count periodicity, independent reviewers, opening/closure procedures, export formats PDF/XLSX confirmation, archive/reopen procedure. LC-F02 strict re-count initially; alternative requires separate proof. Legal requirements owner/specialist review before pilot.
5. DEV-12: production hosting, backup RPO/RTO, SLA, retention, observability, restore, security and permission review, real performance data. Proposed targets in MONOREPO, not agreed SLA. No deployment until owner approval. BUS-02 remains separate future plan; do not wire event consumers for accruals.

## Done definition per task
Implementation and tests match gate. CI green, source checks intact, no secrets, no unwanted changes, evidence attached. Missing environment means BLOCKED or NOT_RUN, never PASS. Git branch+PR no merge without instruction. Review file and registry status updated, next task selected only from DAG with accepted dependencies.

16.12.2026: DEV-02.4 Package E — 24 PNG archive independently verified at `10b646bbdaf81e97c7592b8ade855cf7090fc500`; six exact and two intentional Dark Dimmed discrepancies. Both CI #300/#301 formatting FAIL; exact correction applied, corrected CI and owner acceptance pending. See [QA report](reviews/DEV-02.4.6-package-e-qa.md). DEV-02.5 remains gated; finance and DEV-TOOLING-01 PAUSED.

## DEV-02.5 — подготовка проверки дизайн-системы

16.12.2026. DEV-02.4 принят владельцем с отклонениями. [План DEV-02.5](specifications/DEV-02.5.md) подготовлен. Слияние и выпуск требуют отдельного решения.

## Начало DEV-02.5

16.12.2026. Владелец разрешил слияние PR №11 с сохранением истории, проверку main и начало DEV-02.5. PR №11 слит в `a9f5808aad76304514b61d97e7cae76cebd8d876`. Foundation CI [№306](https://github.com/akkunov/build-control/actions/runs/49717984289) — SUCCESS. DEV-02.5 IN_PROGRESS. Слияние следующего PR и выпуск требуют отдельного решения.

## Приёмка DEV-02.5 и начало DEV-03.1

16.12.2026. Владелец принял DEV-02.5 с документированными отклонениями (ACCEPTED), разрешил слияние PR №12 с сохранением истории, проверку main и начало DEV-03.1. Восемь коммитов вошли в [merge d6f53fc](https://github.com/akkunov/build-control/commit/d6f53fc3195c2b9193c943dd9104d28393531cd3). [Foundation CI №323](https://github.com/akkunov/build-control/actions/runs/49733949051) — SUCCESS, 7/7 заданий, 56/56 шагов foundation. Новый PR и выпуск требуют отдельного решения.

16.12.2026 — independent DEV-04.1 from main authorized. See [IAM specification](specifications/DEV-04.1.md). DEV-03.2 remains separate PR #14 while its remote CI gate is investigated; no redesign or financial scope added.

16.12.2026 — DEV-04.2 REV-01 approved: Better Auth + NestJS + Prisma, canonical IAM and separate RBAC/Scope (DEV-04.3). Historical Keycloak branch retained. [Revised specification](specifications/DEV-04.2.md). No merge.
