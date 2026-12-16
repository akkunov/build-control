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
