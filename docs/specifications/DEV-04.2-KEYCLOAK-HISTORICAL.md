# DEV-04.2 — Authentication & Sessions

Owner approved Keycloak + OpenID Connect. Stacked branch feat/dev-04-2-auth-sessions based on PR #15 c4e4bb81004e94686cc5fdb2a2e9b493798b9def. DEV-04.1 local scoped PASS, remote CI unresolved; PR #14 independent and unmerged. No merge.

## Package A — private session data foundation (candidate)

- Add AuthLoginAttempt: SHA-256 state and browser-binding hashes, independently random nonce and PKCE S256 verifier (256 bits), 5-minute candidate lifetime, atomically consume once before code exchange; no query from unvalidated browser data except canonical token checks. Secrets never logged; binding and state raw values only returned internally.
- Add AuthSession: opaque 256-bit token, only digest stored; reference exact ExternalIdentity. Absolute 8-hour and idle 30-minute candidate defaults, revoke on logout, session resolution filters active user, organization, membership and nonempty roles. Organization/role lists are not business authorization. No claim from Keycloak grants a role. Issue method must be called only after verified OIDC callback; no network entrypoint in A.
- Prisma migration additive, runtime role still denied access. No password, provider token, account bootstrap, endpoint, mock session or implicit grants. Cleanup scheduling for expired login attempts and revoked/expired sessions pending before enabling routes; short-lived PKCE secrets currently protected by DB privilege only.
- Unit and real PostgreSQL tests include malformed token, PKCE, binding mismatch, concurrent replay, expiry, inactive identity/membership, tenant isolation, revoke and absolute/idle expiry. Test fixtures disposable only.

## Package B — provider integration and HTTP

Use maintained OIDC client library (candidate openid-client v6), exact supported pin and lockfile after dependency registry access; no custom JWT verifier. Configure confidential Keycloak client, HTTPS, exact redirect URIs, auth-code flow, PKCE S256, state, nonce, validated signature/issuer/audience/expiry; disable direct password grant, implicit, self-registration. Server owns provider tokens. Production config must fail closed. Separate least-privilege runtime grants, cookie Secure/HttpOnly/SameSite, rotation, same-origin CSRF and throttling, redacted logs, session invalidation on account disable and Keycloak logout, clean-up scheduled. No production exposure before real Keycloak E2E with malicious/wrong token cases. Login/logout/recovery and AUTH-01–04 UI, protected routes and role selection after provider proof. Exact timeout/hosting choices to confirm before production. DEV-04.3 full scope authorization remains later.

Sources: https://www.keycloak.org/securing-apps/oidc-layers ; https://openid.net/specs/openid-connect-core-1_0-errata2.html ; https://github.com/panva/openid-client/blob/main/docs/README.md ; https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet .

## Package B1 — OIDC adapter candidate

Pinned openid-client 6.9.1 (owner-generated pnpm lockfile; jose 6.3.1, oauth4webapi 3.8.9 transitive). HTTPS-only config, exact app callback and logout paths, exact Keycloak realm issuer, same-origin discovered endpoints, confidential client secret basic and explicit RS256 ID token signature verification (enableNonRepudiationChecks). Authorization code, S256 PKCE, state and nonce checked by library. Single audience and expected azp enforced; only verified issuer/subject returned; no provider tokens persisted. Flow consumes login attempt before exchange, rejects duplicate state/code and mismatched callback, issues session only through existing IAM lookup, revokes local session before IdP logout redirect. Keycloak without ID token hint may prompt user for confirmation; actual behavior remains to test. No HTTP route registration, no runtime grant changes, no provider installed. B2: real HTTPS Keycloak dev environment, actual negative token and logout tests, then HTTP/cookie/CSRF/throttling/cleanup and frontend integration. Never bypass TLS to make tests pass.

## B2 — disposable real Keycloak test

Candidate Keycloak 26.8.3 image from official Quay (https://www.keycloak.org/downloads, https://www.keycloak.org/2026/12/keycloak-2683-released). Run pnpm test:keycloak with Docker Desktop, OpenSSL executable on PATH or BC_QA_OPENSSL set to its path. Harness generates temporary cert/key, loopback HTTPS-only port, environment-substituted random test credentials and one disposable realm/client, no administrator bootstrapping or data-bearing mounts. Node child trusts the generated certificate without OS-wide trust changes; never set TLS reject unauthorized to zero. Test-only form fixture follows no external redirects, does not log credentials, checks verified identity, code replay, state/nonce/PKCE rejection and logout URL. Deletes only its own random container and temp files. Not production deployment; real app cookies, browser login/logout, DB privileges, CSRF/throttle and Keycloak back-channel logout remain pending.

## REV-01 historical status

16.12.2026: owner replaced Keycloak/OIDC with Better Auth + NestJS + Prisma and application RBAC/Scope. Original PR #16, HEAD `59fe4fcd7872d098c7a96ca83ab69e3b9e5a8d91`, is preserved without merge. Owner-reported B2 format FAIL; Docker image pulled and Keycloak test started, but no final B2 result reported. Earlier PASS evidence remains scoped to its original commits; it is not evidence for REV-01.
