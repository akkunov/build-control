# DEV-04.2 REV-01 — Better Auth and application sessions

16.12.2026: owner approved Better Auth + NestJS + Prisma + own RBAC/Scope instead of Keycloak/OIDC. No merge. Historical specification: [Keycloak](DEV-04.2-KEYCLOAK-HISTORICAL.md).

## Compatibility and boundaries

| Component                 | Decision                                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node / pnpm               | Existing pinned 24.24.0 / 12.28.0 unchanged                                                                                                                                     |
| NestJS / Express          | Mount official Better Auth Node handler before body parsing; no beta community Nest bridge                                                                                      |
| Prisma 7.8.0 / PostgreSQL | Official Prisma adapter; existing generated client and driver adapter retained; local PostgreSQL integration verified by owner on 40ebf95; production integration remains gated |
| Better Auth               | Locked stable 1.7.30 for better-auth and @better-auth/prisma-adapter; owner frozen install verified, production audit 0 / full audit 5 dev Moderate findings                    |
| Identity                  | Existing IAM User UUID remains canonical; separate AuthUser profile shares its primary key and restrictive FK                                                                   |
| Permissions               | Existing Membership/MembershipRole authoritative; no Better Auth organization/admin roles, no email-based role assignment                                                       |
| Credentials               | Email/password initially; no public registration, social/OIDC providers, or automatic provisioning                                                                              |
| Session                   | Library-managed database session and signed cookie; cookie cache disabled; validate session and current active IAM principal on protected requests                              |

## Security contract

- Keep HTTPS and exact trusted origins, secure HttpOnly cookies, CSRF protection and validated redirect targets. No tokens in localStorage, URLs, or logs.
- Better Auth default password hashing is scrypt; use library hashing, never plain text or general-purpose SHA-256 passwords. Provisioning and recovery require separate protected design and tests; no public sign-up endpoint.
- Adapter session token is stored in its native format, not claimed to be hashed; DB role isolation, restricted backups, secret redaction, revocation and session expiry are release gates. Configure dedicated least-privilege auth runtime access, distinct from migration owner; do not grant general runtime access to credentials.
- Deny by default. Resolve active user, verified profile, active organization and membership plus assigned roles server-side. These are membership candidates, not object-level permission. DEV-04.3 enforces scope, consent, delegation and tenant/object checks.
- Parameterized Prisma operations only, no concatenated SQL, no accepting client role claims. Throttle credential and recovery endpoints; verify persistence and multi-instance enforcement.
- MFA, recovery, audit events, password policy, security advisory review, session revocation and adversarial endpoint tests must be addressed before production. No guarantee of zero vulnerabilities.

## Delivery

A: additive schema and IAM bridge, disposable PostgreSQL regression (candidate).
B: exact dependency lock, adapter configuration, restricted grants, safe provisioning, real sign-in/out/session HTTP QA.
C: recovery, session abuse/CSRF/throttle tests, AUTH UI integration and final audit. No real sessions or endpoints exposed in A.
DEV-04.3: independent RBAC/Scope enforcement, cross-tenant negative tests. Finance and DEV-TOOLING-01 PAUSED; Figma read-only.

## References

- https://www.better-auth.com/docs/adapters/prisma
- https://www.better-auth.com/docs/integrations/express
- https://www.better-auth.com/docs/concepts/database
- https://www.better-auth.com/docs/authentication/email-password
- https://www.better-auth.com/docs/concepts/security
- https://github.com/better-auth/better-auth/security/advisories

## Package B1 implementation decisions

Use an independent foundation_auth role with read-only IAM/profile/account grants and session read/create/delete only. No verification, credential writes or IAM mutations. DBA must provision role before grants migration for pre-existing databases; fresh Compose init defaults to NOLOGIN if auth password absent. Never deploy test fixtures or use migration owner in runtime. Use fixed eight-hour session lifetime (candidate policy), native secure signed cookie with no cookie cache and application IAM check at issuance and use. B1 is isolated adapter/Fetch-handler QA; no public route or production user provisioning. B2 must enforce exact HTTP allowlist, redacted responses, trusted proxy/origin, persistent throttling and actual Nest HTTP QA before any exposure. Recovery and MFA remain separate gates.

## Package B2 implementation decisions

Allow only application endpoints POST /api/v1/auth/login, GET /api/v1/auth/session and POST /api/v1/auth/logout; canonical HTTPS origin and JSON for mutation, strict body, generic credential denial, cookie-only session and redacted response. Do not expose native handler or arbitrary paths. Use dedicated PostgreSQL login limit table with atomic upserts and DB-clock expiry, 60 attempts/minute globally and 5 per canonical email/10 minutes using HMAC; policy candidate pending deployment sizing, global limit trades availability for protection against abuse. No client-supplied IP/forwarded header trust. Optional controller is explicitly injected in disposable HTTP QA, not mounted in production main. Shared DB tests do not replace real multi-process/edge/TLS/browser validation. Recovery, provisioning, audit and advisory gates remain open.

## Package C1 local-only runtime

Local activation is disabled by default. AUTH_LOCAL_ENABLED=1 is accepted only outside production, with API_HOST=127.0.0.1, canonical HTTPS origin localhost or 127.0.0.1, a dedicated foundation_auth PostgreSQL URL to the same loopback database, distinct password, and a random 64-hex secret. Reject query/hash options; verify database role identity and selected grants before mounting. This is not an HTTPS server; a separately reviewed same-origin TLS reverse proxy is required for genuine browser login. Do not expose port 4000 or use migration credentials. Existing DBs require explicit DBA role provisioning, never reset persistent volumes. No public provisioning/recovery or production activation. C2 UI must reuse DS tokens and RU/KY, with no fake sessions. Recovery delivery requires an approved channel and policies.

## Package C2 login UI candidate

Use /login with the existing DS and locale catalogs; HTTP preview never sends credentials or enables sign-in. Only HTTPS loopback is eligible for this phase; use relative same-origin fetch, no-store, reject redirects, no browser token storage, no client role claims. Confirm login by a fresh session read and show only the authenticated name and logout. No navigation to unsecured preview cabinets. Local test provisioning and reviewed same-origin TLS proxy are subsequent steps; real browser sign-in, sign-out and revocation, Figma/linguistic review, recovery/MFA and production gates remain open.

## Package C3 disposable HTTPS browser integration

Run the optional test:auth:e2e gate only against the isolated database created by scripts/integration.mjs. Generate a fresh synthetic ENG identity and random password with library hash; no public registration and no persistent account provisioning. Route exactly login/logout/session through a disposable same-origin TLS listener on 127.0.0.1, maintain real browser Origin, forward only auth cookie to API and preference cookies to web. No global certificate bypass: Node trusts generated certificate only, temporary Chromium launch exception is limited to its SPKI fingerprint (see Chromium network switches source). Validate real browser anonymous, invalid credential, login, cookie flags, session reload, logout and revoked cookie replay. Preserve default-disabled runtime and production blocking. Build API and web, provide OpenSSL; clean temporary certificate and database. This is a QA harness, not deployment or user management. Persistent provisioning, recovery/MFA, production trusted TLS/edge/rate-limit/security review, visual acceptance and DEV-04.3 remain gated.

## Package C4 account lifecycle/security — approved direction

Owner decision 16.12.2026: account administration belongs to a distinct SystemAdmin assignment, not a business membership role; password recovery uses an administrator-issued one-time code, not email. System administrator authority is limited to identity lifecycle and role assignment; it does not grant business-object/finance access. No default or implicit administrator, role elevation from a client request, or signup. C4 first slice: inactive-by-default SystemAdmin table inaccessible to current runtime roles; only self-service session revocation is exposed. Admin-specific authentication, guarded bootstrap and administration endpoints remain pending; an account without business membership is not yet able to sign in as administrator. Recovery candidate: securely deliver an unpredictable one-time code through an approved operator procedure; store only a keyed digest, use short expiry and persistent attempt limits, consume atomically with password change and revocation, no password disclosure to administrator or codes in logs. Exact procedure and release controls must be verified before exposure.

POST /api/v1/auth/revoke-all: strict empty JSON, exact trusted Origin, verified server-side session and IAM principal; delete only own sessions visible in the transaction statement, with current session existence/expiry rechecked in SQL; a fresh sign-in after the operation may create a new session. Insert the minimal append-only security event in the same transaction, with actor UUID, event type, count and DB time, no session token, email or password. Auth role INSERT only, no audit reads/updates/deletes or system-admin access. If audit insert fails, rollback revocation. Return no-store redacted response and clear cookie only after success. Local-only gate remains, no new admin/recovery endpoint, no runtime credential-write grants. UI uses RU/KY button and existing DS. Verify two own sessions, unrelated tenant session, forged body/Origin, replay, rollback, migration and HTTPS browser regression. Recovery, change password, administrator lifecycle, broader audit, MFA and production hardening remain open.

## C4 identity lifecycle candidate — 17.12.2026

Separate `foundation_identity` role, NOLOGIN by default, with a dedicated admin session table and secure cookie namespace. Only an explicit offline bootstrap using the migration owner may create the first active SystemAdmin; no business memberships, no default credentials, no signup. This internal application facade is deliberately not mounted in Nest or main. It verifies the session and active assignment on every command; normal business sessions cannot administer accounts. A system administrator cannot be a business member through these commands. Bootstrap is an internal function, not a deployed operator UI/CLI.

Create a business user with an unknown random initial credential and one-time activation code. Operator must attest the verified identity/email before provisioning; code delivery procedure remains unapproved. Role assignment replaces a target membership's roles within the selected active organization, revoking the user's existing business sessions. Deactivation is global and removes sessions and pending recovery code. No account reactivation, system-admin takeover/reset, self-service password change, or public HTTP routes in this candidate. Recovery code candidate is 256 random bits, 15 minutes, HMAC digest only, replaced on reissue, persistent throttling, atomic consumption/password hash update/session revocation/audit, no automatic sign-in. An advisory transaction lock shared with the application login path protects credential changes against overlapping login; actual concurrent and load behavior must be verified. Audit records actor/target/tenant/kind/time only, append-only to identity role.

Fresh disposable DB creates the role through init script; for an existing DB a DBA must separately provision the limited role and CONNECT before applying the migration. Never reinitialize a persistent database to create the role. No production grants or route activation until separate HTTPS origin, MFA, recovery delivery, adversarial HTTP/DB and concurrency/load QA, audit review and owner acceptance. Reference: https://better-auth.com/docs/concepts/cookies and https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html.

## C4 administrative HTTP/UI candidate — 17.12.2026

For disposable QA only, expose explicit POST JSON operations under /api/v1/admin-auth: login, session, directory, create-user, set-roles, deactivate, revoke-user, issue-recovery, redeem and logout. Exact Origin, no-store, only the dedicated admin cookie, strict operation schemas, explicit verified/confirmed flags for administrative writes and generic redacted errors. Directory is authenticated, paginated and limited to business identities, organizations and selected organization role metadata; no admin accounts, credentials, recovery digests, object or finance access. Mount through a separate test entry point using the restricted identity database role and disposable loopback database; never mount via main or share the business runtime. QA HTTPS proxy allows only the appropriate API family and web page, and filters cookie forwarding. /admin reuses DS inputs/buttons, RU/KY catalogs and preferences, with HTTP fail-closed and one-time codes held in memory only. No public registration or self-service admin recovery. The operator verifies identity and delivers an opaque code out of band; the production procedure remains unapproved. Browser/DB regression, UI accessibility/visual audit and production security gates remain mandatory.

## C4 self-service business password change candidate — 17.12.2026

Explicit local-only POST /api/v1/auth/change-password accepts only currentPassword and newPassword (12–128 characters, different strings). Exact trusted Origin and JSON, validated business session and current IAM membership; no client actor, email, tenant or role. Separate persistent five-attempt/ten-minute per-account and 60/min global limiter; no weakening of login/recovery limits. Verify and hash with Better Auth crypto helpers under the existing shared nonblocking identity lock. No direct credential UPDATE or recovery-code DELETE grant to foundation_auth. Apply a fixed-schema SECURITY DEFINER function with explicit EXECUTE only for foundation_auth, session_user guard, no dynamic SQL, restricted search_path, shared advisory lock, active IAM and non-admin checks, live session lock and credential hash compare-and-swap. Function replaces the credential, deletes pending recovery code and all business sessions and inserts PASSWORD_CHANGED with actor/count/time atomically. On error nothing commits; on success expire the secure cookie and require a fresh login. The DB role remains trusted for password verification at the application boundary (the function checks hash equality, not plaintext); review this privileged function and deployment ownership/grants before production. System-admin password lifecycle/MFA are separate gated work. RU/KY form shown only after verified business login, confirmation client-side, no credentials persisted in browser state, clear fields on submit, no native error details. References: https://better-auth.com/docs/authentication/email-password and https://better-auth.com/docs/reference/security. No change to remote/production activation, finance or RBAC.

## C4 — security review follow-up and MFA policy (17.12.2026)

Owner approved local development without MFA; system administrator MFA is mandatory before production. Do not treat this local exception as a production waiver. No new MFA plugin or native routes enabled in local QA. Production design must provide verified enrollment, a challenge-bound session only after the second factor, persistent limits, replay resistance, secure secret storage and factor recovery/removal policy, with explicit allowlisted endpoints and real DB/browser tests. TOTP via the Better Auth 2FA plugin is a candidate, not an approved factor/recovery policy; verify against exact locked version before implementation. Reference: https://better-auth.com/docs/plugins/2fa.

Serialize administrative commands and logout for the same authenticated administrator using a nonblocking PostgreSQL transaction advisory lock in a separate namespace, before rechecking active assignment and current session expiry using DB clock. Return BUSY (409) on contention; no mutation or audit commits from the rejected command. A command that acquired the lock first may complete before logout; newly issued sessions after logout are a separate sign-in. External DBA revocation and production MFA transitions must share or otherwise enforce this boundary. Business logout now accepts only strict empty JSON like revoke-all. No migration or grant expansion. Preserve existing local-only routing and testing.

## C4 UI regression gate — 17.12.2026

Use the existing DS typography for login/admin body and headings. HTTP preview must keep both credential forms disabled and send no auth requests; check RU/KY, both themes, 320/390/1440, axe, keyboard, fonts, layout and renderer/console. The disposable HTTPS harness also audits six genuine anonymous/authenticated/recovery/password states, 72 configurations, retaining session isolation and masking sensitive fields in screenshots. No mocked sessions; no production or native Better Auth route exposure. HTTP matrix PASS; owner HTTPS matrix 72/72 configurations PASS on 40ebf95, with eight migrations/no-op, PostgreSQL 1/1 and cleanup. Agent sandbox limitations remain, but do not negate owner runtime evidence; see [QA report](../reviews/DEV-04.2-C4-QA-20261217.md). Exact AUTH-01 visual acceptance and KY terminology remain open.

## Acceptance boundary — 17.12.2026

C4 local technical scope is ready for owner review; this does not close all DEV-04.2 deliverables. Registry still includes AUTH-01–04; separate acceptance evidence for AUTH-03/04 is not established by the C4 login/admin harness. Do not silently defer these requirements or start DEV-04.3. See [final review packet](../reviews/DEV-04.2-C4-final-review-20261217.md). Production and merge remain gated.

## AUTH-01 correction — 18.12.2026

Восстановить desktop split layout и мобильную форму по существующим PNG AUTH-01; общие DS-контролы, Inter, RU/KY и Light/Dark. Действующий контракт входа — email/password. Не добавлять телефонную авторизацию и финансовый scope. HTTP preview fail-closed сохраняется; для ручного входа — `pnpm qa:auth` с одноразовой PostgreSQL и раздельными HTTPS origins сотрудника/администратора. TLS-доверие только конкретным ключам временных сертификатов внутри тестового Chromium, без системного trust и production enablement.

Новый gate: 24 HTTP UI-конфигурации, реальное переключение настроек через HTTPS, семь настоящих HTTPS UI-состояний × 12 конфигураций (84, включая пустые поля/ошибки), существующая auth/security регрессия и отдельный manual-stand smoke с реальными login/logout. Состояние проверки `business-validation` обязано не отправлять login POST. A11y/keyboard/геометрия не заменяют визуальную приёмку. Подробности и ограничения в [отчёте](../reviews/DEV-04.2-AUTH-UI-20261218.md).
