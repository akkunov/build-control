import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { createAuthHttp } from "../src/auth/auth-http.js";
import { createLoginLimiter } from "../src/auth/login-limit.js";
import { verifyLocalAuthRoles } from "../src/auth/local-auth-runtime.js";
import { createApplication } from "../src/bootstrap/application.js";
import {
  createBetterAuth,
  getAuthenticatedPrincipal,
} from "../src/auth/better-auth.js";
import { resolveIamPrincipal } from "../src/auth/iam-principal.js";
import { createDatabase } from "../src/common/database.js";

test("real PostgreSQL migration evidence, interactive rollback and runtime grants", async (t) => {
  const dbName = process.env.FOUNDATION_TEST_DATABASE;
  assert.match(dbName ?? "", /^foundation_test_[a-f0-9]{16}$/);

  function testUrl(
    name:
      | "MIGRATION_DATABASE_URL"
      | "DATABASE_URL"
      | "FOUNDATION_TEST_AUTH_DATABASE_URL",
  ) {
    const value = process.env[name];
    assert.ok(value, `${name} is required`);
    const url = new URL(value);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, `/${dbName}`);
    return value;
  }

  // Windows Docker connection startup may exceed the production 1-second budget.
  // Only the disposable test pools receive this allowance; query limits stay unchanged.
  const options = { connectionTimeoutMillis: 5000 };
  const owner = createDatabase(testUrl("MIGRATION_DATABASE_URL"), options);
  const runtime = createDatabase(testUrl("DATABASE_URL"), options);
  const authDatabase = createDatabase(
    testUrl("FOUNDATION_TEST_AUTH_DATABASE_URL"),
    options,
  );
  t.after(async () => {
    await Promise.all([owner.close(), runtime.close(), authDatabase.close()]);
  });

  t.diagnostic("stage: owner connection and migration inventory");
  const version = await owner.prisma.$queryRaw<
    { version: string }[]
  >`SELECT current_setting('server_version_num') AS version`;
  assert.deepEqual(version, [{ version: "180007" }]);
  const migrations = await owner.prisma.$queryRaw<
    { migration_name: string; finished: boolean }[]
  >`
    SELECT migration_name, finished_at IS NOT NULL AS finished FROM "_prisma_migrations"
    ORDER BY migration_name
  `;
  assert.deepEqual(migrations, [
    { migration_name: "20261210000000_foundation_probe", finished: true },
    { migration_name: "20261216000000_iam_foundation", finished: true },
    { migration_name: "20261216020000_better_auth_foundation", finished: true },
    { migration_name: "20261216030000_better_auth_runtime", finished: true },
    {
      migration_name: "20261216040000_better_auth_login_limit",
      finished: true,
    },
  ]);

  t.diagnostic("stage: interactive transaction rollback");
  const id = randomUUID();
  const abort = new Error("Rollback sentinel");
  await assert.rejects(
    owner.prisma.$transaction(async (tx) => {
      await tx.foundationProbe.create({ data: { id } });
      assert.deepEqual(await tx.foundationProbe.findUnique({ where: { id } }), {
        id,
      });
      throw abort;
    }),
    (error) => error === abort,
  );
  assert.equal(
    await owner.prisma.foundationProbe.findUnique({ where: { id } }),
    null,
  );

  t.diagnostic("stage: runtime connection and denied write");
  assert.deepEqual(
    await runtime.prisma.$queryRaw`SELECT current_user AS role`,
    [{ role: "foundation_runtime" }],
  );
  await assert.rejects(
    runtime.prisma.foundationProbe.create({ data: { id } }),
    (error: unknown) =>
      error instanceof Error &&
      typeof error.cause === "object" &&
      error.cause !== null &&
      "originalCode" in error.cause &&
      error.cause.originalCode === "42501",
  );

  // Owner connection is used only in the isolated disposable test database.
  t.diagnostic("stage: IAM constraints and roles");
  const orgA = await owner.prisma.organization.create({
    data: { name: "Test organization A" },
  });
  const orgB = await owner.prisma.organization.create({
    data: { name: "Test organization B" },
  });
  const user = await owner.prisma.user.create({
    data: { displayName: "Test user" },
  });
  assert.equal(orgA.isActive, false);
  assert.equal(user.isActive, false);
  const membershipA = await owner.prisma.membership.create({
    data: { tenantId: orgA.id, userId: user.id },
  });
  const membershipB = await owner.prisma.membership.create({
    data: { tenantId: orgB.id, userId: user.id },
  });
  assert.equal(membershipA.isActive, false);
  assert.notEqual(membershipA.id, membershipB.id);

  await assert.rejects(
    owner.prisma.membership.create({
      data: { tenantId: orgA.id, userId: user.id },
    }),
    { code: "P2002" },
  );

  await owner.prisma.membershipRole.create({
    data: { tenantId: orgA.id, membershipId: membershipA.id, role: "ENG" },
  });
  await owner.prisma.membershipRole.create({
    data: { tenantId: orgA.id, membershipId: membershipA.id, role: "BRG" },
  });
  await assert.rejects(
    owner.prisma.membershipRole.create({
      data: { tenantId: orgA.id, membershipId: membershipA.id, role: "ENG" },
    }),
    { code: "P2002" },
  );
  await assert.rejects(
    owner.prisma.membershipRole.create({
      data: { tenantId: orgB.id, membershipId: membershipA.id, role: "DIR" },
    }),
    { code: "P2003" },
  );
  const roleCount = await owner.prisma.membershipRole.count({
    where: { tenantId: orgB.id },
  });
  assert.equal(roleCount, 0);

  const identity = {
    issuer: "https://example.invalid/test",
    subject: "test-subject",
    userId: user.id,
  };
  await owner.prisma.externalIdentity.create({ data: identity });
  const other = await owner.prisma.user.create({
    data: { displayName: "Other test user" },
  });
  await assert.rejects(
    owner.prisma.externalIdentity.create({
      data: { ...identity, userId: other.id },
    }),
    { code: "P2002" },
  );
  const restrictedIdentityFk = "iam_external_identity_user_id_fkey";
  await assert.rejects(
    owner.prisma.user.delete({ where: { id: user.id } }),
    (error: unknown) =>
      error instanceof Error &&
      typeof error.cause === "object" &&
      error.cause !== null &&
      "originalCode" in error.cause &&
      error.cause.originalCode === "23001" &&
      "originalMessage" in error.cause &&
      typeof error.cause.originalMessage === "string" &&
      error.cause.originalMessage.includes(restrictedIdentityFk),
  );

  const retainedUser = await owner.prisma.user.findUnique({
    where: { id: user.id },
  });
  assert.deepEqual(retainedUser, user);
  const retainedIdentity = await owner.prisma.externalIdentity.count({
    where: identity,
  });
  assert.equal(retainedIdentity, 1);

  const grants = await owner.prisma.$queryRaw`
    SELECT has_table_privilege('foundation_runtime', 'iam_membership', 'SELECT') AS allowed
  `;
  assert.deepEqual(grants, [{ allowed: false }]);

  t.diagnostic("stage: Better Auth profile constraints and IAM resolution");
  const profile = await owner.prisma.authUser.create({
    data: {
      id: user.id,
      name: "Test login profile",
      email: "qa@example.invalid",
    },
  });
  assert.equal(profile.emailVerified, false);
  assert.equal(await resolveIamPrincipal(owner.prisma, user.id), null);
  await assert.rejects(
    owner.prisma.authUser.create({
      data: {
        id: randomUUID(),
        name: "Unlinked",
        email: "unlinked@example.invalid",
      },
    }),
    { code: "P2003" },
  );
  await assert.rejects(
    owner.prisma.authUser.create({
      data: { id: other.id, name: "Duplicate", email: profile.email },
    }),
    { code: "P2002" },
  );
  await owner.prisma.authUser.update({
    where: { id: user.id },
    data: { emailVerified: true },
  });
  assert.equal(await resolveIamPrincipal(owner.prisma, user.id), null);
  await owner.prisma.user.update({
    where: { id: user.id },
    data: { isActive: true },
  });
  await owner.prisma.organization.update({
    where: { id: orgA.id },
    data: { isActive: true },
  });
  await owner.prisma.membership.update({
    where: { id: membershipA.id },
    data: { isActive: true },
  });
  const principal = await resolveIamPrincipal(owner.prisma, user.id);
  assert.ok(principal);
  assert.equal(principal.id, user.id);
  assert.equal(principal.displayName, user.displayName);
  assert.equal(principal.memberships.length, 1);
  assert.equal(principal.memberships[0]?.tenantId, orgA.id);
  assert.deepEqual(
    principal.memberships[0]?.roles.map(({ role }) => role).sort(),
    ["BRG", "ENG"],
  );
  await owner.prisma.membership.update({
    where: { id: membershipA.id },
    data: { isActive: false },
  });
  assert.equal(await resolveIamPrincipal(owner.prisma, user.id), null);
  assert.equal(await resolveIamPrincipal(owner.prisma, "invalid"), null);
  t.diagnostic("stage: Better Auth runtime grants");
  const authGrants = await owner.prisma.$queryRaw`
    SELECT bool_or(has_table_privilege('foundation_runtime', name, 'SELECT')) AS allowed
    FROM (VALUES ('ba_user'), ('ba_account'), ('ba_session'), ('ba_verification'), ('ba_login_limit')) AS tables(name)
  `;
  assert.deepEqual(authGrants, [{ allowed: false }]);

  t.diagnostic("stage: dedicated auth role and real Better Auth sessions");
  assert.deepEqual(
    await authDatabase.prisma.$queryRaw`SELECT current_user AS role`,
    [{ role: "foundation_auth" }],
  );
  const authPermissions = await authDatabase.prisma.$queryRaw`
    SELECT
      has_table_privilege(current_user, 'iam_user', 'UPDATE') AS iam_write,
      has_table_privilege(current_user, 'ba_account', 'UPDATE') AS account_write,
      has_table_privilege(current_user, 'ba_verification', 'SELECT') AS verification_read,
      has_table_privilege(current_user, 'ba_session', 'INSERT') AS session_insert
  `;
  assert.deepEqual(authPermissions, [
    {
      iam_write: false,
      account_write: false,
      verification_read: false,
      session_insert: true,
    },
  ]);
  const password = randomBytes(24).toString("hex");
  await owner.prisma.authAccount.create({
    data: {
      id: randomUUID(),
      providerId: "credential",
      accountId: user.id,
      userId: user.id,
      password: await hashPassword(password),
    },
  });
  const origin = "https://build-control.invalid";
  const auth = createBetterAuth(authDatabase.prisma, {
    origin,
    secret: randomBytes(32).toString("hex"),
  });

  const loginBody = { email: profile.email, password };
  async function authRequest(
    path: string,
    method: "GET" | "POST",
    body?: object,
    cookie?: string,
  ) {
    const headers = new Headers({ origin });
    if (body) headers.set("content-type", "application/json");
    if (cookie) headers.set("cookie", cookie);
    return auth.handler(
      new Request(`${origin}/api/v1/auth/${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : null,
      }),
    );
  }

  const denied = await authRequest("sign-in/email", "POST", loginBody);
  assert.equal(denied.ok, false);
  assert.equal(await owner.prisma.authSession.count(), 0);

  await owner.prisma.membership.update({
    where: { id: membershipA.id },
    data: { isActive: true },
  });
  const login = await authRequest("sign-in/email", "POST", loginBody);
  assert.equal(login.status, 200);
  const cookiePrefix = "__Secure-build-control.session_token=";
  const issuedCookie = login.headers
    .getSetCookie()
    .find((value) => value.startsWith(cookiePrefix));
  assert.ok(issuedCookie, "expected secure session cookie");
  assert.ok(/;\s*HttpOnly\b/i.test(issuedCookie));
  assert.ok(/;\s*Secure\b/i.test(issuedCookie));
  const cookie = issuedCookie.split(";")[0];
  assert.ok(cookie);
  const headers = new Headers({ cookie });
  assert.equal(
    (await getAuthenticatedPrincipal(auth, authDatabase.prisma, headers))?.id,
    user.id,
  );
  assert.equal(await owner.prisma.authSession.count(), 1);

  await owner.prisma.membership.update({
    where: { id: membershipA.id },
    data: { isActive: false },
  });
  assert.equal(
    await getAuthenticatedPrincipal(auth, authDatabase.prisma, headers),
    null,
  );
  const logout = await authRequest("sign-out", "POST", {}, cookie);
  assert.equal(logout.status, 200);
  assert.equal(await owner.prisma.authSession.count(), 0);
  assert.equal(
    await getAuthenticatedPrincipal(auth, authDatabase.prisma, headers),
    null,
  );
  const signup = await authRequest("sign-up/email", "POST", {
    name: "Blocked signup",
    email: "new@example.invalid",
    password,
  });
  assert.equal(signup.ok, false);
  assert.equal(await owner.prisma.authUser.count(), 1);

  t.diagnostic("stage: explicit Nest auth HTTP and persistent login limits");
  await verifyLocalAuthRoles(runtime.prisma, authDatabase.prisma);
  await assert.rejects(
    verifyLocalAuthRoles(runtime.prisma, owner.prisma),
    /Local auth database role rejected/,
  );
  await owner.prisma.membership.update({
    where: { id: membershipA.id },
    data: { isActive: true },
  });
  const httpSecret = randomBytes(32).toString("hex");
  const httpAuth = createAuthHttp(authDatabase.prisma, {
    origin,
    secret: httpSecret,
  });
  const app = await createApplication(
    async () => {},
    async () => {},
    httpAuth,
  );
  try {
    await app.listen(0, "127.0.0.1");
    const base = await app.getUrl();
    async function http(
      path: string,
      method: "POST" | "GET",
      body?: object,
      sessionCookie?: string,
      requestOrigin = origin,
    ) {
      const headers = new Headers({ origin: requestOrigin });
      if (body) headers.set("content-type", "application/json");
      if (sessionCookie) headers.set("cookie", sessionCookie);
      return fetch(`${base}/api/v1/auth/${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : null,
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
      });
    }
    assert.equal((await http("session", "GET")).status, 401);
    assert.equal(
      (await http("login", "POST", loginBody, undefined, "")).status,
      403,
    );
    assert.equal((await http("login", "GET")).status, 404);
    assert.equal(
      (
        await http(
          "login",
          "POST",
          loginBody,
          undefined,
          "https://other.invalid",
        )
      ).status,
      403,
    );
    assert.equal(
      (await http("login", "POST", { ...loginBody, role: "DIR" })).status,
      400,
    );
    assert.equal((await http("sign-up/email", "POST", loginBody)).status, 404);
    assert.equal((await http("sign-in/email", "POST", loginBody)).status, 404);
    assert.equal(await owner.prisma.authSession.count(), 0);

    const authenticated = await http("login", "POST", loginBody);
    assert.equal(authenticated.status, 200);
    assert.equal(authenticated.headers.get("cache-control"), "no-store");
    const publicLogin = z.strictObject({ authenticated: z.literal(true) });
    assert.equal(
      publicLogin.safeParse(await authenticated.json()).success,
      true,
    );
    const issued = authenticated.headers.getSetCookie()[0];
    assert.ok(issued, "expected filtered session cookie");
    const httpCookie = issued.split(";")[0];
    assert.ok(httpCookie);
    assert.equal(
      (await http("session", "GET", undefined, `${httpCookie}tampered`)).status,
      401,
    );
    const current = await http("session", "GET", undefined, httpCookie);
    assert.equal(current.status, 200);
    const publicSession = z.strictObject({
      principal: z.strictObject({
        id: z.string(),
        displayName: z.string(),
        memberships: z.array(
          z.strictObject({
            id: z.string(),
            tenantId: z.string(),
            roles: z.array(z.strictObject({ role: z.string() })),
          }),
        ),
      }),
    });
    const parsedSession = publicSession.safeParse(await current.json());
    assert.ok(parsedSession.success, "expected redacted principal response");
    assert.equal(parsedSession.data.principal.id, user.id);

    assert.equal(
      (await http("logout", "POST", {}, httpCookie, "https://other.invalid"))
        .status,
      403,
    );
    assert.equal(await owner.prisma.authSession.count(), 1);
    await owner.prisma.membership.update({
      where: { id: membershipA.id },
      data: { isActive: false },
    });
    assert.equal(
      (await http("session", "GET", undefined, httpCookie)).status,
      401,
    );
    assert.equal((await http("logout", "POST", {}, httpCookie)).status, 200);
    assert.equal(await owner.prisma.authSession.count(), 0);
    assert.equal(
      (await http("session", "GET", undefined, httpCookie)).status,
      401,
    );

    const limitedEmail = "limit@example.invalid";
    const attempt = { email: limitedEmail, password };
    const limiterPeer = createLoginLimiter(authDatabase.prisma, httpSecret);
    const parallel = await Promise.all(
      Array.from({ length: 5 }, () => limiterPeer(limitedEmail)),
    );
    assert.equal(parallel.filter(Boolean).length, 5);
    const blocked = await http("login", "POST", attempt);
    assert.equal(blocked.status, 429);
    assert.equal(await owner.prisma.authSession.count(), 0);
  } finally {
    await app.close();
  }

  // Optional fixture for the disposable HTTPS browser gate only.
  const browserPassword = process.env.FOUNDATION_TEST_BROWSER_PASSWORD;
  if (browserPassword !== undefined) {
    assert.ok(/^[a-f0-9]{48}$/.test(browserPassword), "Invalid QA password");
    const passwordHash = await hashPassword(browserPassword);
    await owner.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: { name: "Browser QA organization", isActive: true },
      });
      const browserUser = await tx.user.create({
        data: { displayName: "Browser QA user", isActive: true },
      });
      const membership = await tx.membership.create({
        data: {
          tenantId: organization.id,
          userId: browserUser.id,
          isActive: true,
        },
      });
      await tx.membershipRole.create({
        data: {
          tenantId: organization.id,
          membershipId: membership.id,
          role: "ENG",
        },
      });
      await tx.authUser.create({
        data: {
          id: browserUser.id,
          name: "Browser QA user",
          email: "e2e@example.invalid",
          emailVerified: true,
        },
      });
      await tx.authAccount.create({
        data: {
          id: randomUUID(),
          userId: browserUser.id,
          accountId: browserUser.id,
          providerId: "credential",
          password: passwordHash,
        },
      });
    });
    t.diagnostic("stage: disposable HTTPS browser fixture provisioned");
  }
});
