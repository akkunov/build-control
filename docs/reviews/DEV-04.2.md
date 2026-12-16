# DEV-04.2 — Package A checkpoint

16.12.2026 — IN_PROGRESS. Owner selected Keycloak + OIDC, no merge. Base PR #15 c4e4bb81004e94686cc5fdb2a2e9b493798b9def; historical DEV-04.1 local evidence at 0d37607 and DEV-03.2 evidence retained. Remote CI gate unresolved.

Schema and additive migration, private session store, crypto helpers, regression tests. No real Keycloak, endpoints, runtime grants or production login. npm registry query timed out; exact dependency/lockfile and live provider verification deferred to B. No dependencies changed. PostgreSQL/Docker not available in assistant environment; full generation/typecheck/lint/build/format and real DB tests NOT_RUN at publication. AT-01/02/48 NOT_RUN_APP. Candidate only, no merge.

Owner local QA in disposable environment:

```powershell
git fetch origin
git switch feat/dev-04-2-auth-sessions
git pull --ff-only
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm db:generate
pnpm --filter @build-control/api typecheck
pnpm --filter @build-control/api test
pnpm --filter @build-control/api build
pnpm test:integration
```

Assistant isolated Node 24.24.0 check: session-store and integration TS syntax PASS; crypto unit 1/1 PASS (temporary .mts copies with import suffix adapted for native TS runtime). Full repository verification remains NOT_RUN.
