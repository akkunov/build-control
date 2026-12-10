# DEV-00.1 — Project Foundation: first implementation task

## Assignment
Implement only DEV-00.1 in the actual Git repository BUILD CONTROL. Start with root AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md and docs/tasks/context/DEV-00.1.md. Follow its reading scope, including mandatory ENGINEERING-POLICY, STACK.md and MONOREPO.md sections; expand to full BUS-05/LIFECYCLE-01/DEV-PLAN when required. All gates below are unchanged. The repo is not created by this archive; if empty, initialize only in the supplied working directory. If existing, inspect `git status --short`, `git remote -v`, `git branch --show-current`, `git log -1`; never overwrite existing files or assume origin/main exists. If remote empty, base on actual initial commit or create local branch. Branch suggestion `feat/dev-00-1-foundation`. No GitHub repo creation/push/PR if credentials or target not given; report exact blocker. Never merge main or deploy.

## Scope and deliverables
1. Registry compatibility audit (STACK.md commands): get current metadata and release notes, select exact stable versions, record date, engines, peer constraints, reasons and security status in `docs/architecture/VERSIONS-LOCK.md`. Node26 LTS candidate, PG18.7, Prisma7 stable compatible CLI/client/adapter-pg; no new major automatically. TS7 only if tooling supports; otherwise supported stable fallback ADR. No prereleases/force/peer ignore. Keep React pair aligned. Test Node native binaries on supported runtime. Only install immediate dependencies; Storybook and UI libraries later.
2. Create root `package.json` private, `packageManager` exact, engines + `.node-version`, pnpm workspace, lockfile, turbo tasks, `.gitignore`, `.editorconfig`, shared tsconfig, ESLint flat config, Prettier. Strict type checking; clean import boundaries. No package-lock/yarn.lock; no dummy scripts. Root scripts `dev`, `lint`, `typecheck`, `test`, `build`, `format:check`, `test:integration`, `db:migrate:deploy`; document precise commands. Turbo build depends ^build, outputs only necessary, dev non-cache persistent, no cache env-dependent integration. Web/app and API independent builds. Use explicit Node scripts for cross-platform automation.
3. Next.js App Router + TypeScript `apps/web`: minimal server page (Russian text BUILD CONTROL — foundation, clearly not dashboard or accepted UI); no invented Figma colors/tokens; `/health` or smoke page, HTTP smoke. React actual render in production build. Do not write actual design system or AUTH UI yet. API health displayed via server-only client on smoke page if useful; no public secrets or browser cross-origin assumption.
4. NestJS `apps/api`: validated environment config, API prefix `/api/v1`; `GET /api/v1/health/live` 200 and `GET /api/v1/health/ready` 200 only after real DB query, 503 on DB outage (timeout), sanitized responses. Structure bootstrap/common/modules. Define versioned JSON response schema, basic OpenAPI generation or checked-in generated schema for health; not fake generated artifacts. No auth bypass route or business endpoint. Minimal logs with correlation ID, no password/DSN.
5. Local `compose.yaml`: PostgreSQL supported exact tag (candidate 18.7, verify Docker image tag and correct volume path for selected major), loopback port e.g. 5432 or documented alternate, healthcheck and named volume. Use `.env.example` placeholders only, actual env gitignored. Separate migration/runtime role concept; implement local least-privilege smoke role or document isolated dev DB limitation; no production connection. Prisma 7 config per official docs, generated client build, actual versioned migration (small infrastructure probe only, no fake domain tables). Apply to clean test DB, query readiness, verify rollback with throw inside real DB transaction, reapply deploy no duplicate migrations, runtime permission/connection smoke. No db push or destructive reset on non-test DB. If Docker unavailable, provide test commands and NOT_RUN, no claim of completed DB gate.
6. Automated tests: unit health validation, liveness, readiness positive and negative, integration real PostgreSQL rollback and migration idempotence, web render smoke (real HTTP production/dev mode clearly stated). Add CI `.github/workflows/ci.yml` for pull_request/push (least privileges, no secrets), pinned action versions preferably commit SHA, setup same Node/pnpm, frozen install, generate ORM client, lint, format, typecheck, unit, integration using disposable Postgres, build and web/API smoke. No deploy. Ensure CI fails on failing test; no placeholder echo or ignored errors.
7. README Russian: Windows PowerShell and Linux setup, Node/pnpm exact install, env copy, compose up, migrations, dev scripts/ports, health checks, tests, shutdown without deleting data, troubleshooting. Local ports proposed web 3000/api 4000; avoid collision by config, no default production secret. Document running CI locally. Keep archived BUS-05/LIFECYCLE exact hashes; add check for originals in test or script.

## Acceptance checklist (foundation only)
| Gate | Required evidence |
|---|---|
| F-01 | exact versions, engine/peer compatibility, registry evidence, one lockfile |
| F-02 | clean frozen install and no duplicate lockfiles |
| F-03 | lint/format/typecheck/tests/build real exit 0 |
| F-04 | local PG healthy; migration on clean DB and repeat deploy |
| F-05 | health/live 200, ready 200, ready 503 with DB down (bounded timeout), live remains 200 |
| F-06 | real transaction rollback test; no test/prod data touched |
| F-07 | web page actual render, no server secrets exposed |
| F-08 | CI configured and executed where possible; no deployment; state actual status |
| F-09 | source hash matches, no financial schema/API/events, no invented DS |
| F-10 | reproducible README, review, git diff --check, clean tracked changes |

Minimum commands to run after implementation (actual exact scripts in README):
```powershell
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
docker compose config --quiet
docker compose up -d --wait
pnpm db:migrate:deploy
pnpm test:integration
# repeat migrate deploy; run web/API smoke in separate processes as documented
# Invoke-RestMethod http://localhost:4000/api/v1/health/live
# Invoke-RestMethod http://localhost:4000/api/v1/health/ready
# git diff --check
```
CI command order can prepare DB before build if needed; build must not depend on a real production database. No root `test` recursively re-invoking itself. No claims PASS if command missing/not run.

## Report and stop
Create `docs/reviews/DEV-00.1.md`: branch/base/head, changes, exact versions, F-01–10 actual status and commands/log summaries, security and dependency findings, source hashes, remaining blockers. Update only DEV-00.1 status in registry to IN_REVIEW if checks passed, BLOCKED otherwise. Commit only intended files and open PR if authorized and remote available. Do not merge. Stop after this task. All BUS-05 AT remain NOT_RUN_APP; foundation health is not production acceptance. DEV-01.1 (offline read-only export) is next after user acceptance. No additional design tasks or actual modules in DEV-00.
