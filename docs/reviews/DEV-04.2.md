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

## Owner local verification — 16.12.2026

Owner transcript: fetch advanced remote tracking ref c4e4bb8..60798f8; switch succeeded but subsequent pull said configured remote ref was not fetched. GitHub PR #16 confirmed branch feat/dev-04-2-auth-sessions head 60798f8842414c8c0523338dd8be4abbf7116e02, open draft, base PR #15. Exact local HEAD not separately printed; staged design archive already present in owner's working copy (not included in this branch). No destructive Git actions or unrelated archive changes. Based on the transcript, local frozen install, format, lint, Prisma generate, API typecheck, 3/3 API tests and build PASS. Disposable PostgreSQL applied all three migrations; second deploy no-op; integration 1/1 PASS (1111.6875 ms), health live/ready 200, after DB stopped ready 503/live 200, container/network/volume removed. This confirms scoped package A, not actual Keycloak login/production security. Foundation CI #373 (49813539057) and #374 (49813563759) both FAIL 8/8 jobs, foundation steps empty. No full remote PASS. Package B dependency and provider integration pending; PR remains draft, no merge.

## Package B1 candidate

Owner confirmed exact branch HEAD 89c458b and npm openid-client 6.9.1. Owner generated lockfile via pnpm 12.28.0 with supply-chain policy PASS; reconstructed exact seven lockfile insertion hunks from owner diff (no unrelated dependency updates). Added confidential OIDC adapter, strict HTTPS configuration and server orchestration, test-only fake provider regression. No HTTP endpoints registered and no live provider installed. Verification required: frozen install, format, lint, API generate/typecheck/test/build, existing real PostgreSQL test; real Keycloak HTTPS integration and wrong-signature/token cases remain NOT_RUN. No merge, no financial or Figma changes.

Assistant isolated native Node TS checks: adapter syntax PASS; config/flow tests 2/2 PASS (temporary .mts copies, fake provider only, no dependency resolution or signature proof). Full repository checks pending.
