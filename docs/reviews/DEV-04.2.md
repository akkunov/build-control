# DEV-04.2 REV-01 — compatibility and local QA checkpoint

Date: 16.12.2026. Owner approval recorded. IN_PROGRESS, no merge.

Base: PR #15 `c4e4bb81004e94686cc5fdb2a2e9b493798b9def` (IAM foundation), branch feat/dev-04-2-rev-01-better-auth. Previous Keycloak PR #16 at `59fe4fcd7872d098c7a96ca83ab69e3b9e5a8d91` is historical, not included in the new branch. [Original evidence](DEV-04.2-KEYCLOAK-HISTORICAL.md) preserved. No historical PASS transferred to new provider.

Package A candidate:
- Four additive tables, same IAM UUID, credential-only account constraint, uniqueness, indexes, restrictive FKs, default runtime grants denied.
- Server-only IAM principal resolver, deny inactive or unverified identities, no role/scope inference from request fields.
- Extend real disposable PostgreSQL integration with profile FK, duplicate email, inactive and active memberships, canonical roles and privileges.
- Official documentation reviewed; runtime adapter compatibility, migration, Prisma generation, typecheck, formatting, lint and tests on REV-01: NOT_RUN. Existing remote Foundation CI failures have empty job steps; root cause unresolved.
- No dependency/lock changes, runtime grants, actual Better Auth instance, endpoints or credential provisioning yet. No session issuance.
- Native session token storage is a documented security tradeoff; dedicated DB permissions and revocation still required.

Owner local gate: pnpm format:check; pnpm lint; pnpm db:generate; pnpm --filter @build-control/api typecheck; pnpm --filter @build-control/api build; pnpm test:integration. Record git SHA and complete outputs. Do not use existing production DB.

Package B needs a real pnpm lock generated with exact candidate versions, reviewed supply-chain policies and advisory status before integration. No merge.

## REV-01 Package A local attempt and lock checkpoint

16.12.2026 owner Windows terminal log (Library libfile_9bd7d6bb76008191adc85f6a1e92682e; HEAD not printed in excerpt, migration inventory matches PR #17 Package A candidate aa67491): install, format, lint, Prisma generation, API typecheck and build PASS as reported. All three migrations applied; repeat deployment no-op PASS. Integration FAIL: pg-pool connection timeout, test 0/1, disposable Docker container/network/volume removed. Failure stage and root cause not yet established. Production connection/query/statement budgets unchanged; explicit 5s connection budget only for disposable integration pools, diagnostic labels added, no assertion removed and no retry. Owner generated Better Auth 1.7.30 and Prisma adapter 1.7.30 exact lock with pnpm 12.28.0; supply-chain policies PASS as reported. Manifest/lock patch applies to exact base blobs; frozen install and advisory review on new lock NOT_RUN. No actual Better Auth instance/endpoints yet.

Next: repeat frozen install and integration with diagnostic stages; if still FAIL, capture the last stage and Docker health/connection evidence. Do not treat migration PASS as integration PASS. No merge.

## Package A local PASS / Package B1 candidate

16.12.2026: owner supplied complete Windows terminal output showing fast-forward aa67491 -> aebdcb6 (exact GitHub SHA `aebdcb61e242e4e136d0e4034fc295f901658c72`). Frozen install PASS (Better Auth and adapter 1.7.30, lock supply-chain policy PASS), format, lint, Prisma 7.8.0 generation, API typecheck and build PASS. All three migrations applied, repeat deploy no-op; real PostgreSQL test 1/1 PASS (615.3364 ms), all six diagnostic stages completed; health live/ready 200/200 then readiness 503 and liveness 200 after DB stop, Docker cleanup PASS. Prior timeout not reproduced; original cause not proven. Package A local gate PASS; remote CI and advisory gate not claimed.

Package B1 candidate: real Better Auth factory with native Prisma model names, credential-only sign-in, verified profile and active IAM check on session creation, fresh DB session lookup and IAM revalidation. Secure cookies, 8-hour fixed session TTL, no cookie cache, no public signup; local memory rate limit only until shared throttling. Telemetry disabled. No production Nest HTTP routes mounted. Test creates a random synthetic credential with library hashing in disposable PostgreSQL; distinct auth login with least privileges, denied inactive membership, sign-in, cookie flags, authorization recheck, logout, signup rejection. Test requests use in-process Fetch handler, not a deployed HTTPS server. Native raw response may contain token; production allowlist/redaction, TLS/browser validation, provisioning/recovery, persistent throttling, security advisories and audit events remain OPEN. B1 compile, formatting and runtime tests NOT_RUN. Existing DBs need DBA to provision foundation_auth role before new grants migration; never reset persistent volumes. Fresh local databases create NOLOGIN role unless password supplied. No merge.

Remote Foundation CI on aebdcb6: [#384](https://github.com/akkunov/build-control/actions/runs/49822067797) and [#385](https://github.com/akkunov/build-control/actions/runs/49822083899) both FAIL, 8 failed jobs per run; job steps not returned by connector. Remote cause unresolved, no CI PASS claimed.

## Package B1 local compilation evidence / corrective checkpoint

16.12.2026: owner terminal transcript (Library libfile_e47c8662912481919fea5534a13b8c33) shows fast-forward aebdcb6 -> 0d9d29a (GitHub SHA 0d9d29ad90cebeb2cbc5f4303050364fb1acde44). Format, lint and Prisma generate PASS; all four migrations applied and repeat deploy no-op PASS, disposable Docker cleanup PASS. Typecheck/test/build FAIL at compilation: TS2379 optional RequestInit.body explicitly undefined under exactOptionalPropertyTypes; TS2307 Better Auth core 1.7.30 declaration imports bun:sqlite. Session test did not execute; health transition NOT_RUN. Fix RequestInit.body to null for absent body. Preserve exactOptionalPropertyTypes, skipLibCheck:false and Node runtime unchanged. Candidate solution: API dev-only official @types/bun 1.4.2, verify on owner environment with explicit tsc --types node,bun before integrating lock/config; no Bun runtime installation. Exact frozen lock and type compatibility remain pending. No production endpoints or merge.

## Package B1 declaration isolation candidate

16.12.2026: owner retried tsc --noEmit --types "node,bun" with Bun 1.4.2 declarations. FAIL: missing node:util.TextEncoderEncodeIntoResult and ConnectionOptions, KeyObject, TLSSocket in bun-types (4 dependency declaration errors). Reject global @types/bun experiment; do not incorporate its package/lock diff. Node-only API tsconfig maps only the unused bun:sqlite declaration import to a local type-only module exporting Database = never. This is an intentional restriction for an unsupported adapter, not an implementation, any cast or runtime shim. All strict checks, exactOptionalPropertyTypes, skipLibCheck:false, Node types and existing frozen lock remain unchanged. Both test and build inherit the mapping. Owner must undo only experimental dependency changes (inspect staged/worktree first), install frozen lock and rerun all local checks. This compatibility candidate is NOT_RUN; remove mapping when upstream resolves declarations. No production auth routes or merge.
