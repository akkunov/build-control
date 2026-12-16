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
