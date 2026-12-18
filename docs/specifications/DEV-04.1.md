# DEV-04.1 — IAM foundation & auth ADR

16.12.2026 — owner authorized independent implementation from main `9fd3a0a38997130f6db19c8291b669cbf288452a` (DEV-03.1 merge; CI #341). DEV-03.2 PR #14 stays draft, visual accepted and verified local QA at 3e1df19; remote CI gate unresolved. Finance and DEV-TOOLING-01 PAUSED (only existing local QA exception), Figma read-only.

## Data contract (OPS-01, AT-01/02 partial only)

- Organization: tenant UUID and name. User: global identity UUID and display name; no tenant-specific privileges stored on User.
- ExternalIdentity binds one explicitly provisioned internal user to a unique (issuer, subject) pair. Never automatically link by email; no credentials, tokens, passwords or sessions stored by this migration.
- Membership: one row per (tenantId, userId), with unique (tenantId,id) for composite references. Multiple organizations may contain the same identity; no cross-tenant authority is implied.
- MembershipRole: composite key (tenantId,membershipId,role), composite FK to Membership; allowed codes DIR, ENG, BRG, WH. Multiple role assignments supported because BUS-05 requires actor-level conflict checks even when roles combine. Role alone cannot authorize project, brigade or warehouse access.
- New organization, user and membership inactive by default. No default admin, seeded account, fake session, automatic provisioning, public IAM API or permission grants in this slice.
- Restrict delete/update on identity/membership FKs; lifecycle and audit commands in DEV-04.3/04.4. ScopeAssignment and DelegationPolicyVersion deferred until policy stage, because operational types have not been implemented.
- Migration additive and transactional; FoundationProbe remains untouched. No runtime rights on new tables; explicit minimum privileges must be granted in the later approved authentication/authorization implementation. Production DB role provisioning separately reviewed; foundation_runtime is the existing test/dev role.

## ADR-005 continuation — provider and session design (PROPOSED, owner approval required)

Recommended Keycloak (self-hosted OIDC) to avoid custom password storage and keep identity hosting under project control. Managed OIDC is an alternative if owner prefers lower maintenance, subject to data hosting/availability approval. Do not implement both. No provider version or installation approved in DEV-04.1; select supported pinned release and verify licensing, security advisories, backups and supported deployment before installation.

Proposed same-origin web/API with server-side confidential OIDC client, authorization-code flow and PKCE S256; transaction-bound state/nonce, validated issuer/audience/signature/expiry and exact redirect allowlist. Provider authenticates, Nest API verifies session and checks live local active user/organization/membership plus role/scope for each protected operation. Identity is stable issuer+subject; no token role claim alone grants app authority. Session cookie opaque, Secure, HttpOnly, appropriate SameSite, host-only and CSRF defenses for state changes; provider tokens remain server-side. Rotate/revoke sessions, logout, idle/absolute expiry, administrative disable, throttling, redacted logs; exact session lengths and recovery/hosting remain owner decisions. No self-registration or production mock auth.

References checked 16.12.2026: Keycloak OIDC docs https://www.keycloak.org/securing-apps/oidc-layers ; OpenID Connect Core https://openid.net/specs/openid-connect-core-1_0.html ; OAuth security BCP https://www.rfc-editor.org/rfc/rfc9700.html ; OWASP session management https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html .

## Verification gate

Existing isolated PostgreSQL integration runner applies migration twice and checks rollback plus runtime grants. Extend tests for inactive defaults, duplicate membership, multiple roles, duplicate role, cross-tenant composite FK rejection, duplicate external identity, restricted deletion and no runtime IAM access. Verify Prisma generation, API typecheck/build and disposable real PostgreSQL integration. AT-01/02 remain NOT_RUN_APP until actual authorized business use cases exist. No merge or provider installation until owner approval and CI.

## Provider revision

16.12.2026: owner approved DEV-04.2 REV-01 Better Auth instead of Keycloak/OIDC. IAM schema and tenant invariants remain unchanged; [revised auth specification](DEV-04.2.md). Historical IAM evidence remains scoped to prior commits.
