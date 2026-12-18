# DEV-04.1 — IAM data foundation candidate

16.12.2026. Status IN_PROGRESS — implementation candidate; DB integration and auth provider approval pending.

Branch feat/dev-04-1-iam-foundation, parent `9fd3a0a38997130f6db19c8291b669cbf288452a`. Independent per original DAG DEV-00.1 dependency. No PR #14 merge.

Added five IAM models and additive migration 20261216000000_iam_foundation. Existing deterministic disposable PostgreSQL runner extended with IAM assertions, prior foundation rollback and runtime grant test retained. No dependencies/lockfile changes, password fields, default users, sessions, endpoints, financial routes, Figma modifications. Provider ADR proposal in DEV-04.1 specification; no implementation of login.

Local environment Node 24.24.0 available, pnpm 11.25.0 differs from exact 12.28.0; no PostgreSQL or Docker executable detected. Prisma generation, typecheck, actual migration and integration tests NOT_RUN in this environment. Await owner local QA and remote Foundation CI. Production AT-01/02 NOT_RUN_APP. Do not declare tenant isolation complete until API authorization proven.

Owner local QA (disposable DB only, existing Docker or supported PG bin):
```powershell
git fetch origin
git switch feat/dev-04-1-iam-foundation
git pull --ff-only
pnpm install --frozen-lockfile
pnpm db:generate
pnpm --filter @build-control/api typecheck
pnpm --filter @build-control/api build
pnpm test:integration
```
If Docker is unavailable, report the environment error; do not run migration on a real data-bearing database.

## Related DEV-03.2 final evidence
Owner archive DEV-03.2-FINAL-Evidence.zip SHA-256 2c0c2404d419ad72c754b5a6a71245e9d5b766fd90266e37058749adb688be61, exact SHA `3e1df1923e5bf6e33e8b28acbd5ddd5fa4f9d76c`; verified all 7 log and 32 PNG hashes, 96 audit records, 32 axe zero violations/incomplete. Local scoped PASS, owner visual acceptance. Foundation CI #361/#362 FAIL with empty step list, cause unresolved. PR #14 remains draft, comment added recording evidence; previous archives retained. Do not claim full technical acceptance. Reconcile branch-specific docs when merge authorized.


## Owner local QA — 16.12.2026

On 1cefae25d53f96e9d4f04994c00c913ac115e051 owner reported pnpm install --frozen-lockfile PASS, lint PASS, Prisma 7.8.0 generation PASS, API typecheck PASS and API build PASS. Format FAIL: Prettier flagged apps/api/test/postgres.integration.ts only. PostgreSQL integration output not yet provided. Corrective candidate simplifies the count assertion formatting without changing its predicate, expected value or test coverage. Exact Prettier version unavailable in assistant environment; format rerun required on candidate. CI #364 FAIL with empty listed steps and log 404 BlobNotFound; no merge.

## Owner PostgreSQL integration — 16.12.2026

Owner reported two disposable PostgreSQL runs; both applied the two migrations successfully and second deploy found no pending migrations. On 381ce7ef1e8634d3f25002f76f4b7ac079223959, format still FAIL (same TS file), and integration FAIL on deletion assertion: adapter returned DriverAdapterError with cause.originalCode 23001 (RESTRICT) and constraint iam_external_identity_user_id_fkey rather than P2003. Prior assertions preceding deletion completed; downstream runtime grant assertion not reached. Test-only correction checks the actual SQLSTATE and exact named restriction, then verifies user and external identity remain. No schema, migration, grants or dependency changes. Full re-run required; no PASS claim. Exact formatter unavailable here; if formatting fails, capture the output of the pinned local formatter and diff.

## Owner final scoped local QA — 16.12.2026

Owner terminal transcript on exact candidate `0d376076c2b3516e6254275a75883300b7406353`: format PASS (all matched files), Docker disposable PostgreSQL healthy; both migrations deployed, second deploy no pending migrations; test:db 1 PASS / 0 FAIL (275.3027 ms). This verifies IAM constraints, rejected cross-tenant role, RESTRICT retention, rollback and runtime grants in the disposable DB. API live and ready returned 200; after PostgreSQL stopped, readiness 503 and liveness 200; test container, network and volume removed. Earlier installation, lint, Prisma generation, API typecheck/build passed on 1cefae25; subsequent changes test/docs only. Evidence is owner-supplied terminal transcript, not independently rerun here. Foundation CI #368 (49775119398) and #369 (49775130752) both failed all 8 jobs; foundation steps empty. No full remote PASS. Local scoped gate PASS, provider ADR approval pending, DEV-04.1 IN_PROGRESS, PR #15 draft/no merge, production AT-01/02 NOT_RUN_APP.

18.12.2026. [Итоговый аудит DEV-04.1/04.2](DEV-04-FINAL-AUDIT.md). Проверены связь IAM с Better Auth, исходные экраны и границы приёмки. Решение владельца ожидается.
