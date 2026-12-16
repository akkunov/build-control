# Реестр задач DEV-00–12

Актуальный состав и статусы — в [registry.json](registry.json). Все production AT-01–48 открыты. READY_FOR_CODEX — постановка, не выполнение. Зависимости обязательны; следующая задача только после приёмки предшественников. Независимая ветка IAM schema возможна после DEV-00.1, но основной порядок — DS export и UI.

| ID | Задача | Зависимости | Результат | Gate |
|---|---|---|---|---|
| DEV-00.1 | Foundation: registry, workspace, health slice | — | Версии exact, web/API, pnpm/Turbo, PostgreSQL/Prisma, CI, README | Чистый install; API+web health; реальная DB, rollback; lint/typecheck/test/build; PR |
| DEV-01.1 | Read-only экспорт DS | DEV-00.1 | Offline Figma exporter: variables, aliases, modes, style IDs, component properties, SVG and selected PNG | No mutation, hashes, coverage, missing resources explicit |
| DEV-01.2 | Импорт визуального контракта | DEV-01.1 | Raw design export + normalized schema, token graph validator, screen-to-route map | Aliases resolve, both themes, no invented tokens, owner visual source approval |
| DEV-01.2b | Internationalization Architecture | DEV-01.2 | Типизированные словари RU/KY, Intl, SSR и переключение языка | [Acceptance Gate](../specifications/DEV-01.2b.md#11-acceptance-gate) |
| DEV-02.1 | Tokens и typography | DEV-01.2, DEV-01.2b | CSS/TS generation, theme provider, type scale, icons | Deterministic generation, no unresolved alias, no hardcoded palette outside tokens |
| DEV-02.1a | Typography & Local Font Integration | DEV-02.1 | Лицензированный локальный Inter Variable для web и Storybook | OFL, checksum, cmap, Chromium и Foundation CI |
| DEV-02.2 | Controls | DEV-02.1, DEV-02.1a | Button, IconButton, Input, Select, Checkbox, Radio/RadioGroup, Switch, Storybook | Keyboard, focus, disabled/loading, RU/KY, visual references |
| DEV-02.3 | Data display | DEV-02.2 | Card, Badge, Table, filters, pagination, progress, empty/loading | Responsive 390/1440 and intermediate, visual and a11y |
| DEV-02.4 | Overlay и feedback | DEV-02.2 | Dialog, drawer, popover, toast, skeleton, errors | Focus trap/restore, escape, no overflow, theme |
| DEV-02.5 | DS release gate | DEV-02.3, DEV-02.4 | Storybook build, regression baselines, accessible states | Manual visual approval and tests, no fake native PASS |
| DEV-03.1 | Application shell и i18n | DEV-02.5 | App layouts, sidebar/header/bottom nav, route map and RU/KY | No finance routes; themes persist; 4 role layouts from shared components |
| DEV-04.1 | IAM schema и auth ADR | DEV-00.1 | Organization/User/Membership, auth provider and session design | Owner approval provider; tenant composite FKs, migration |
| DEV-04.2 | Auth implementation | DEV-04.1, DEV-03.1 | Login/logout/session/recovery per approved provider, AUTH-01–04 | No fake sessions, CSRF/throttle, token redaction, cross-tenant rejection |
| DEV-04.3 | RBAC, scope, delegation | DEV-04.2 | Role/scope policies, cumulative limits/versioning, admin UI DIR-15 | Matrix §09 tests including actor conflicts and policy changes |
| DEV-04.4 | Command infrastructure | DEV-04.3 | ExpectedVersion, idempotency, audit, outbox, structured errors, OpenAPI client | Concurrent replay/changed payload/rollback real DB, access on retry |
| DEV-04.5 | Private attachments | DEV-04.4 | Upload/download, ACL, size/type/hash, scan/quarantine | Cross-tenant denied, invalid files rejected, no public object URLs |
| DEV-05.1 | Projects и topology | DEV-04.4 | DIR-02/03 project, block/floor/zone, responsible staff | Scoped create/activate, preserve IDs, used zone cannot delete |
| DEV-05.2 | Work types и plan revisions | DEV-05.1 | DIR-14 work types/units, plan revision, deadlines | Cannot reduce below accepted; no tariffs |
| DEV-05.3 | Brigades и assignments | DEV-05.2 | DIR-07/08, ENG work registry, BRG ack/start | Concurrent plan allocation, remaining reassignment only |
| DEV-06.1 | Matrix и progress | DEV-05.3 | DIR-04/05 + ENG project detail; baseline progress projection | No 100% for zero plan; weighted only approved weights; updates on acceptance in DEV-07 |
| DEV-07.1 | Submissions и offline drafts | DEV-05.3, DEV-04.5 | BRG submission/photos, versioned local drafts and queue | No final command offline, conflict UI, clear cache on logout/tenant switch |
| DEV-07.2 | Technical acceptance | DEV-07.1, DEV-06.1 | ENG partial acceptance, segment uniqueness, DIR read-only progress | DB concurrent acceptance, no duplicated segments, no finance event; AT-06 end-to-end later |
| DEV-07.3 | Defects, rework, extra volume | DEV-07.2 | Defect evidence, rework, resubmit, verified/closed, plan revision | 80+20=100 not 120, extra approved separately, critical safety escalation |
| DEV-08.1 | Material catalog | DEV-05.2 | Simple material/category/unit, usageType/trackingMode | Fixed unit, integer count validation, no SKU/lot/conversion |
| DEV-08.2 | Warehouses, locations, custody | DEV-08.1, DEV-05.3 | Central/project/temp/brigade/transit/quarantine/service scopes | Tenant FK and role scope, no duplicate location for same custody |
| DEV-08.3 | Inventory Ledger core | DEV-08.2, DEV-04.4 | Movement, balance, holds, opening documents, projection rebuild | Real PG concurrent debit, rollback, immutable facts, exact decimals, no duplicate opening |
| DEV-09.1 | Norm revisions and need | DEV-08.1, DEV-05.3 | Base/object/work revision; manual need with reason | Precedence/historical version, no movement from estimate |
| DEV-09.2 | Requests & delegated approval | DEV-09.1, DEV-08.3, DEV-04.3 | Requests, approval vs fulfillment, outstanding commitments | Concurrent cumulative limit incl open claims, no routine DIR request |
| DEV-09.3 | Reservation & expiry | DEV-09.2 | Partial reservations, expiry, own holds | Reserve not physical movement; expiry/dispatch race with DEV-09.4 |
| DEV-09.4 | Dispatch / receipt | DEV-09.3 | Transfer dispatch/partial receipt/transit, discrepancies, LC-F01 | 300 shipped/280 received/20 transit, duplicate/overreceipt blocked, no fake cancel |
| DEV-09.5 | Brigade allocations | DEV-09.4 | Custody read model and allocation per work | No physical movement from allocation; no double hold; tenant/project scope |
| DEV-09.6 | Consumption and batch review | DEV-09.5, DEV-07.2, DEV-09.1 | BRG actuals, ENG verify partial/batch, independent deviation | Fact != acceptance; batch conflict isolated; overstock blocks; validated overrun posted |
| DEV-09.7 | Returns and direct transfers | DEV-09.6 | Return/direct brigade transfer/cross-object, remaining stock disposition | Two confirmations, no fake warehouse, damaged part quarantine, closure handover |
| DEV-09.8 | Exceptions, investigations, corrections | DEV-09.7, DEV-07.3, DEV-04.5 | Case registry, holds, resolution, independent approval, corrections, LC-F01 disposition | No own shortage approval, found not fictitious receipt, no automatic write-off, request not falsely fulfilled |
| DEV-10.1 | Equipment assets & loans | DEV-09.7, DEV-08.3 | Grouped vs individual returnables, unique inventory numbers, loan/due | One asset one location; no consumption; return through transfer |
| DEV-10.2 | Equipment condition and maintenance | DEV-10.1, DEV-09.8 | Inspection, fault, quarantine, repair, return/retire | Unsafe/overdue critical inspection blocks use; independent write-off |
| DEV-11.1 | Opening reconciliation and full count | DEV-10.2, DEV-09.8 | Full scope snapshot, lock, count/recount, disputes, opening, periodic schedule | No uncounted positions, concurrent move blocked/recount, no pending consumption double loss |
| DEV-11.2 | Simple reporting | DEV-11.1, DEV-06.1 | R01–R06 scoped read models, as-of, drilldown | Consistent snapshot, rebuild matches, no mixed units, no BI |
| DEV-11.3 | Exports and notifications | DEV-11.2, DEV-04.4 | PDF/XLSX if approved, worker retries, critical exception inbox, dedupe | No raw sensitive export, ACL recheck at download, failure after commit no data rollback |
| DEV-11.4 | Object closure | DEV-11.1, DEV-09.8, DEV-07.3, DEV-10.2 | Eight blocking groups, DIR close, LC-F02 fresh count, all real scopes | Atomic against concurrent command, no stale count, no post-close movement |
| DEV-12.1 | Full operational UI alignment | DEV-11.2, DEV-11.3, DEV-11.4, DEV-02.5 | 4 roles, DIR/ENG adaptation, BRG/WH missing screens, visual baseline | Native preflight where Figma changed; UI acceptance RU/KY Light/Dark Desktop/Mobile; no finance |
| DEV-12.2 | Real lifecycle and negative E2E | DEV-12.1, DEV-11.4 | LC-01–15 with four independent user sessions, inventory/equipment and 8 checkpoints | 770+220+10=1000, 100m², asset returned, all closure gates, no monetary side effects |
| DEV-12.3 | Security, concurrency, restore, performance | DEV-12.2 | Permission audit, real concurrent SQL, restore drill, load benchmark, secret/dependency audit | Measured evidence, not mock; RPO/RTO and hosting/policies approval before pilot |
| DEV-12.4 | Production pilot gate | DEV-12.3 | Traceability, release candidate, operational runbook, owner acceptance | All required AT have evidence; no critical unresolved, deployment separately authorized |

Additional owner-approved task: DEV-03.2 Application Shell Refinement (depends on DEV-03.1; gate: visual review, local QA, Foundation CI, no merge until authorized). See [specification](../specifications/DEV-03.2.md).
