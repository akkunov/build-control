# Архитектура монорепозитория · предложение DEV-00

Один deployable web, один API, worker из того же кода позднее. Не четыре приложения. API единственный источник истины. На старте локальная инфраструктура Docker Compose, production hosting/IdP/объектное хранилище — отдельные решения. Без Redis/Kubernetes/микросервисов до доказанной потребности.

```text
build-control/
  apps/
    web/src/{app,features,entities,widgets,shared}/
    api/src/{bootstrap,common,modules}/
    storybook/.storybook/               # DEV-02, отдельный каталог
  packages/
    ui/                                 # reusable React, semantic CSS
    design-tokens/                      # source JSON + generated CSS/TS
    contracts/                          # OpenAPI artefacts, generated types
    api-client/                         # typed transport, no business logic
    i18n/                               # RU/KY dictionaries
    config/                             # TS, ESLint, Prettier configs
  docs/{architecture,specifications,acceptance,design,tasks,reviews}/
  infra/                                # later deployment/backup
  tests/{e2e,visual}/
  scripts/
  compose.yaml
  package.json
  pnpm-workspace.yaml
  pnpm-lock.yaml
  turbo.json
  AGENTS.md
```

DEV-00 создаёт только web/API/config, workspace, CI, локальную БД и health vertical slice; остальное создаётся при первом использовании. Не плодить пустые пакеты. Разместить Storybook отдельно от web, React peerDependency в ui и единая версия React в workspace. `packages/ui` не импортирует features, API, auth. CSS Modules + semantic variables; доступные headless primitives выбираются по требованию, не готовая визуальная библиотека поверх DS. FSD-подобные границы без принудительного слоя для каждого файла: app -> widgets -> features -> entities -> shared. Публичные index.ts только границы, запрет deep import между features. Server-only API adapter не попадает в browser bundle. Не кешировать персонализированные ответы в shared cache.

## Backend и владельцы данных

| Модуль | Сущности и ответственность | Зависимости |
|---|---|---|
| IAM/Policies | Organization, User, Membership, ScopeAssignment, DelegationPolicyVersion | Auth port, DB |
| Projects | Project, Block, Floor, Zone, WorkType, PlanRevision/Line, Brigade, WorkAssignment | IAM |
| Works | WorkSubmission/Line, WorkSegment, AcceptanceDecision/Line, Defect, ReworkTask, progress | Projects, IAM |
| Catalog | Material, MaterialCategory, MeasurementUnit, MaterialNormRevision | IAM, Projects |
| Inventory | Warehouse, StockLocation, BrigadeMaterialAccount, CustodyAssignment, OpeningBalance, InventoryMovement, StockBalance, QuantityHold, MaterialAllocation | Catalog, Projects, IAM |
| Supply | MaterialRequirement, MaterialRequest/Item/Revision/Approval, StockReservation, Transfer/Item, Dispatch, Receipt | Inventory, Catalog, Projects |
| Consumption | MaterialConsumptionReport/Item, ConsumptionApproval, ConsumptionDeviation | Works, Inventory, Catalog |
| Exceptions | InventoryDiscrepancy, Investigation, Evidence, QuarantineRecord, Resolution, MaterialWriteOff, InventoryCorrection | Inventory, Supply, Consumption |
| Equipment | EquipmentAsset, EquipmentLoan, ConditionEvent, Inspection, MaintenanceSchedule/Record | Inventory, Supply, Exceptions |
| Counts | InventorySchedule/Session/Scope/Snapshot/CountItem/Attempt/Lock/Participant/Resolution | Inventory, Equipment, Exceptions |
| Reporting | Read models R01–R06, ReportExportJob | Read ports всех нужных модулей |
| Infra | Attachment, AuditEvent, IdempotencyRecord, OutboxMessage, Notification | DB, private storage, delivery ports |

Зависимости — логические, не Nest circular imports. Use case orchestration в application layer; интеграции с Inventory выполняют публичные команды в одной UoW. Projects владеет статусом, закрытие читает blocking checks через порты; общий проектный guard/lock обязателен для всех операций, меняющих состояние объекта. Не читать чужие таблицы для записи. SQL read models могут объединять данные по tenant с явным контрактом. No full event sourcing; append-only ledger + immutable decisions, current state/projections. Worker использует outbox с claim/retry/lease и unique delivery key.

```mermaid
flowchart TD
  UI[Next.js role routes] --> Client[Typed API client]
  UI --> DS[UI and tokens]
  Client --> IAM[Authentication and authorization]
  IAM --> App[Application command / query]
  App --> Domain[Domain policies and aggregates]
  App --> UOW[Transaction and repositories]
  UOW --> PG[(PostgreSQL)]
  PG --> Worker[Outbox worker]
  Worker --> Storage[Private object storage / notifications]
```

## Архитектурные решения
- ADR-001: modular monolith; one DB, одна схема миграций, версии API. API transport REST `/api/v1`, schema OpenAPI; regenerate client in CI and diff. API schema is source for transport; shared contracts не импортируют Nest. Errors 401/403/404/409/422 per BUS-05, validation, trace id. Не patch status произвольно.
- ADR-002: tenant enforcement: application scope + composite FK (tenantId, id), tenant indexes; RLS оценить отдельно до пилота, не обещать её без реализации. Runtime role least privilege, migration role отдельно. Авторизация чтения, exports, storage, websocket if ever. Никакой tenant injection из формы. Проверить same-tenant/out-of-scope и cross-tenant отдельно.
- ADR-003: Ledger и QuantityHold. Fixed-point NUMERIC(24,6) предложен, окончательно после проверки норм и единиц; decimals сериализуются strings. Уникальность sourceDocument/line/event-kind с ключом для частичных событий; hold segments disjoint, перевод атомарный. Transaction row locks in canonical tenant/project/location/material/asset order, deterministic sorted keys; lock проектной области до проверки закрытия; retry only known serialization/deadlock codes, bounded. Ограничения БД, concurrency tests. Idempotency в той же транзакции; авторизация повторов, hash payload, конфликт 409. Корректировки append only. Audit/outbox commit together. Не смешивать факты и заявки.
- ADR-004: UI from Figma, DEV-01 read-only экспорт; исходные токены с алиасами, идентификаторами, mode, typography, геометрией, icons + выбранные PNG references. Figma HANDOFF сохраняется без файлов шрифтов. По согласованию владельца DEV-02.1a поставляет официальный Inter Variable локально через `packages/design-tokens/fonts` с исходной лицензией и provenance. Web и Storybook используют один источник. DS library Storybook. Не генерировать 1432 страниц; маршруты и варианты. Нативная проверка и visual gate по модулю. Не активировать DIR-10/13, финансовые части DIR/ENG. Не создавать новый Figma file. RU/KY через словари, доступность WCAG 2.2 AA как предлагаемая цель, 390/1440 эталоны.
- ADR-005: IAM: OIDC-compatible provider adapter предпочтителен; конкретный provider/hosting и session topology утверждаются DEV-04. Browser same-origin via reverse proxy, HttpOnly Secure SameSite appropriate cookie, CSRF protection on state-changing requests when cookie-auth, no long-lived tokens in localStorage. Session revocation, logout, brute-force throttling, audit, no self-registration unless approved. No mock auth production. 
- ADR-006: ORM adapter. Prisma 7 supported line by default, exact matched CLI/client/adapter versions; SQL for row locks and constraints, no ORM as domain model. Validate real DB transactions, isolation, rollback, decimal precision, migration and separate role. PostgreSQL 18.7 initial stable candidate. DEV-00 database gate can use minimal infrastructure-only migration (e.g. `foundation_probe` table, no domain placeholders); remove later via explicit migration only when no data needed.
- ADR-007: local developer on Windows/PowerShell and Linux CI; root scripts use Node or portable commands. Postgres bind loopback only; dev secrets local .env; .env.example placeholders; validate env on startup; /health/live no DB, /health/ready real query and 503 when DB unavailable, no secrets or stack traces. Production deployment not part DEV-00. Use supported Linux runtime/container.

## API and state contracts
Use BUS-05 §§09–12 unchanged as normative. State machine command per aggregate (Project, WorkAssignment, WorkSubmission, Defect, MaterialRequest approval + fulfillment, Reservation, Transfer, Consumption, Discrepancy, Equipment, Count). LC-F01 separate shortage disposition: propose `CLOSED_WITH_SHORTFALL` projection (not approved enum; derive from lines), quantity 290 received vs 300 dispatched. LC-F02 implement fresh full count after final movements initially. Production closure lists all blocking scopes, transaction atomic, no bypass. No project reopening until policy decided. All 15 I-invariants mandatory.

## Quality targets to validate before pilot (proposals, not contractual SLA)
Initial load test dataset: 10 orgs, 100 projects, 10k assignments, 100k movements; report exact hardware and concurrency (start 20 clients). Proposed read p95 ≤500ms, command p95 ≤1s excluding attachments, no negative stock or duplicate events under contention; measure query plans and memory. Proposed backup daily plus WAL/PITR if hosting supports; target RPO ≤24h, RTO ≤4h until approved; test restore. Retention and legal/security obligations require owner approval; never invent compliance. Observability structured logs, correlation, failed command metrics, queue age, DB pool limits; no sensitive payload logging. Rate limits by operation, pagination, private files. Test browser matrix and keyboard/a11y. Production pilot blocked on accepted policies, tested restore, permission audit, real E2E and all AT evidence.
