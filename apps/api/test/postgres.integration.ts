import { samplePdf } from "./attachment-fixture.js";
import assert from "node:assert/strict";
import { resolveAttachmentParent } from "../src/modules/attachments/parent.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { createAuthHttp } from "../src/auth/auth-http.js";
import { verifyCommandUpgrade } from "./command-upgrade.integration.js";
import { exerciseAccess } from "./access.integration.js";
import { createLoginLimiter } from "../src/auth/login-limit.js";
import {
  tryAdminCommandLock,
  tryIdentityLock,
} from "../src/auth/identity-lock.js";
import {
  bootstrapSystemAdmin,
  createIdentityLifecycle,
  IdentityDenied,
} from "../src/auth/identity-lifecycle.js";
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
      | "FOUNDATION_TEST_AUTH_DATABASE_URL"
      | "FOUNDATION_TEST_IDENTITY_DATABASE_URL",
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
  const identityDatabase = createDatabase(
    testUrl("FOUNDATION_TEST_IDENTITY_DATABASE_URL"),
    options,
  );
  t.after(async () => {
    await Promise.all([
      owner.close(),
      runtime.close(),
      authDatabase.close(),
      identityDatabase.close(),
    ]);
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
    {
      migration_name: "20261216050000_auth_security_events",
      finished: true,
    },
    {
      migration_name: "20261216060000_identity_lifecycle",
      finished: true,
    },
    {
      migration_name: "20261217000000_self_password_change",
      finished: true,
    },
    { migration_name: "20261218000000_rbac_scope", finished: true },
    { migration_name: "20261218010000_command_infrastructure", finished: true },
    { migration_name: "20261218020000_private_attachments", finished: true },
    {
      migration_name: "20261218030000_attachment_download_grants",
      finished: true,
    },
    { migration_name: "20261219000000_projects", finished: true },
    { migration_name: "20261219010000_project_nodes", finished: true },
    { migration_name: "20261219020000_project_history", finished: true },
    { migration_name: "20261219030000_project_operations", finished: true },
    { migration_name: "20261220000000_work_plans", finished: true },
    { migration_name: "20261220010000_plan_acceptance", finished: true },
    { migration_name: "20261220020000_work_registry", finished: true },
    { migration_name: "20261220030000_brigades", finished: true },
    { migration_name: "20261220040000_assignment_drawings", finished: true },
    { migration_name: "20261220050000_assignment_handover", finished: true },
    { migration_name: "20261222000000_work_submissions", finished: true },
    { migration_name: "20261222010000_work_review", finished: true },
    { migration_name: "20261222020000_defects_extra", finished: true },
    { migration_name: "20261223010000_material_catalog", finished: true },
    { migration_name: "20261223020000_storage", finished: true },
    { migration_name: "20261223030000_inventory_ledger", finished: true },
    { migration_name: "20261223040000_norms", finished: true },
    { migration_name: "20261223050000_material_requests", finished: true },
    { migration_name: "20261223060000_reservations", finished: true },
    { migration_name: "20261223070000_transfers", finished: true },
    { migration_name: "20261223080000_allocations", finished: true },
    { migration_name: "20261223090000_consumption", finished: true },
    { migration_name: "20261223100000_custody_moves", finished: true },
    { migration_name: "20261223110000_stock_cases", finished: true },
    { migration_name: "20261223120000_equipment", finished: true },
    { migration_name: "20261223130000_equipment_maintenance", finished: true },
    { migration_name: "20261223140000_full_count", finished: true },
    { migration_name: "20261223150000_delivery", finished: true },
    { migration_name: "20261223160000_project_closure", finished: true },
    { migration_name: "20261223224500_case_reviewer", finished: true },
    {
      migration_name: "20261230010000_loan_extension_requests",
      finished: true,
    },
    { migration_name: "20261230020000_closure_review", finished: true },
    { migration_name: "20261231070000_stock_case_attachments", finished: true },
    { migration_name: "20261231081000_equipment_returns", finished: true },
    { migration_name: "20261231124000_count_evidence", finished: true },
    { migration_name: "20261231133000_report_size", finished: true },
    { migration_name: "20270101010000_admin_factor", finished: true },
    { migration_name: "20270101070000_catalog_source", finished: true },
    { migration_name: "20270101104500_norm_verification", finished: true },
    { migration_name: "20270101160000_replenishment_draft", finished: true },
    {
      migration_name: "20270101170000_consolidated_replenishment",
      finished: true,
    },
    {
      migration_name: "20270101233000_replenishment_fulfillment",
      finished: true,
    },
    {
      migration_name: "20270102130000_supplier_invoices",
      finished: true,
    },
    {
      migration_name: "20270102140500_supply_partners",
      finished: true,
    },
  ]);

  await verifyCommandUpgrade(testUrl("MIGRATION_DATABASE_URL"));
  t.diagnostic(
    "DEV-04.4: populated upgrade retained receipt and fact without scheduling delivery",
  );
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
  const httpAuth = createAuthHttp(
    authDatabase.prisma,
    {
      origin,
      secret: httpSecret,
    },
    {
      resolve: resolveAttachmentParent,
      maxBytes: 1024 * 1024,
      mediaTypes: ["image/png", "application/pdf"],
    },
  );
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
    const firstLoginAt = performance.now();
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

    const parentId = randomUUID(),
      crewId = randomUUID();
    await owner.prisma.accessResource.create({
      data: {
        tenantId: orgA.id,
        kind: "crew",
        id: crewId,
        label: "HTTP attachment QA",
      },
    });
    await owner.prisma
      .$executeRaw`INSERT INTO attachment_parent VALUES (${orgA.id}::uuid,'submission',${parentId}::uuid,'execute','execute')`;
    await owner.prisma
      .$executeRaw`INSERT INTO attachment_parent_scope VALUES (${orgA.id}::uuid,'submission',${parentId}::uuid,'crew',${crewId}::uuid)`;
    await owner.prisma
      .$executeRaw`INSERT INTO access_assignment(tenant_id,membership_id,role,kind,resource_id,version,active,policies)
      VALUES(${orgA.id}::uuid,${membershipA.id}::uuid,'BRG','crew',${crewId}::uuid,1,true,'[]')`;
    const image = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC",
      "base64",
    );
    const fileHeaders = {
      origin,
      cookie: httpCookie,
      "Content-Type": "image/png",
      "Idempotency-Key": randomUUID(),
      "X-Content-SHA256": createHash("sha256").update(image).digest("hex"),
    };
    const path = (tenant: string) =>
      `${base}/api/v1/auth/attachments/${tenant}/submission/${parentId}`;
    const send = (body: Buffer) =>
      fetch(path(orgA.id), {
        method: "POST",
        headers: fileHeaders,
        body: Uint8Array.from(body),
      });
    assert.equal((await send(Buffer.from("invalid"))).status, 422);
    for (const scopeKind of ["project", "crew"]) {
      const inaccessibleParent = randomUUID(),
        otherScope = randomUUID();
      await owner.prisma.accessResource.create({
        data: {
          tenantId: orgA.id,
          kind: scopeKind,
          id: otherScope,
          label: "Other scope QA",
        },
      });
      await owner.prisma
        .$executeRaw`INSERT INTO attachment_parent VALUES (${orgA.id}::uuid,'submission',${inaccessibleParent}::uuid,'execute','execute')`;
      await owner.prisma
        .$executeRaw`INSERT INTO attachment_parent_scope VALUES (${orgA.id}::uuid,'submission',${inaccessibleParent}::uuid,${scopeKind},${otherScope}::uuid)`;
      const deniedPath = path(orgA.id).replace(parentId, inaccessibleParent);
      const deniedUpload = await fetch(deniedPath, {
        method: "POST",
        headers: fileHeaders,
        body: image,
      });
      assert.equal(deniedUpload.status, 404);
      const deniedDownload: Response = await fetch(
        deniedPath + "/" + randomUUID(),
        {
          headers: { cookie: httpCookie },
        },
      );
      assert.equal(deniedDownload.status, 404);
    }
    const uploaded = await fetch(path(orgA.id.toUpperCase()), {
      method: "POST",
      headers: fileHeaders,
      body: image,
    });
    assert.equal(uploaded.status, 200);
    const file = z
      .object({ id: z.uuid(), state: z.enum(["available", "quarantined"]) })
      .parse(await uploaded.json());
    const getFile = (tenant: string, cookie: string) =>
      fetch(path(tenant) + "/" + file.id, { headers: { cookie } });
    assert.equal((await getFile(orgA.id, "")).status, 401);
    assert.equal((await getFile(orgB.id, httpCookie)).status, 404);
    const received = await getFile(orgA.id, httpCookie);
    if (process.env.ATTACHMENT_REQUIRE_SCAN_TEST === "1")
      assert.equal(file.state, "available");
    if (file.state === "available") {
      assert.equal(received.status, 200);
      assert.equal(received.headers.get("content-disposition"), "attachment");
      assert.deepEqual(Buffer.from(await received.arrayBuffer()), image);
    } else assert.equal(received.status, 404);

    const sample = samplePdf("q".repeat(256 * 1024));
    const sampleHash = createHash("sha256").update(sample).digest("hex");
    const initialRss = process.memoryUsage.rss();
    const started = performance.now();
    const uploads = await Promise.all(
      Array.from({ length: 4 }, async () => {
        const response = await fetch(path(orgA.id), {
          method: "POST",
          headers: {
            ...fileHeaders,
            "Content-Type": "application/pdf",
            "Idempotency-Key": randomUUID(),
            "X-Content-SHA256": sampleHash,
          },
          body: Uint8Array.from(sample),
        });
        assert.equal(response.status, 200);
        return z
          .object({ id: z.uuid(), state: z.enum(["available", "quarantined"]) })
          .parse(await response.json());
      }),
    );
    assert.equal(new Set(uploads.map((item) => item.id)).size, 4);
    t.diagnostic(
      `Attachment HTTP batch: bytes/file=${sample.length} parallel=4 elapsedMs=${Math.round(performance.now() - started)} rssEndMinusStart=${process.memoryUsage.rss() - initialRss}`,
    );
    if (process.env.ATTACHMENT_REQUIRE_SCAN_TEST === "1") {
      await Promise.all(
        uploads.map(async (item) => {
          assert.equal(item.state, "available");
          const result = await fetch(path(orgA.id) + "/" + item.id, {
            headers: { cookie: httpCookie },
          });
          assert.equal(result.status, 200);
          assert.equal(
            createHash("sha256")
              .update(Buffer.from(await result.arrayBuffer()))
              .digest("hex"),
            sampleHash,
          );
        }),
      );
    }
    await owner.prisma
      .$executeRaw`UPDATE access_assignment SET active=false WHERE tenant_id=${orgA.id}::uuid AND resource_id=${crewId}::uuid`;
    assert.equal((await getFile(orgA.id, httpCookie)).status, 404);
    assert.equal((await send(image)).status, 404);

    assert.equal(
      (await http("logout", "POST", {}, httpCookie, "https://other.invalid"))
        .status,
      403,
    );
    assert.equal(await owner.prisma.authSession.count(), 1);
    const malformedLogout = await http(
      "logout",
      "POST",
      { unexpected: true },
      httpCookie,
    );
    assert.equal(malformedLogout.status, 400);
    assert.deepEqual(malformedLogout.headers.getSetCookie(), []);
    assert.equal(await owner.prisma.authSession.count(), 1);
    assert.equal(
      (await http("session", "GET", undefined, httpCookie)).status,
      200,
    );
    await owner.prisma.membership.update({
      where: { id: membershipA.id },
      data: { isActive: false },
    });
    assert.equal(
      (await http("session", "GET", undefined, httpCookie)).status,
      401,
    );
    assert.equal(
      (await http("logout", "POST", { unexpected: true }, httpCookie)).status,
      400,
    );
    assert.equal(await owner.prisma.authSession.count(), 1);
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

    t.diagnostic("stage: system admin isolation and own session revocation");
    const adminEmail = "admin-qa@example.invalid";
    const adminPassword =
      process.env.FOUNDATION_TEST_ADMIN_PASSWORD ??
      randomBytes(24).toString("hex");
    const shared = process.env.FOUNDATION_TEST_SHARED_PASSWORD_MODE === "1";
    assert.ok(
      shared
        ? !process.env.CI &&
            adminPassword.length >= 12 &&
            adminPassword.length <= 128 &&
            !/[\r\n]/.test(adminPassword) &&
            adminPassword === process.env.FOUNDATION_TEST_BROWSER_PASSWORD
        : /^[a-f0-9]{48}$/.test(adminPassword),
      "Invalid QA password",
    );
    const bootstrapInput = {
      email: adminEmail,
      displayName: "System administrator QA",
      password: adminPassword,
    };
    await assert.rejects(
      bootstrapSystemAdmin(identityDatabase.prisma, bootstrapInput),
      { code: "DENIED" },
    );
    const bootstrapped = await bootstrapSystemAdmin(
      owner.prisma,
      bootstrapInput,
    );
    await assert.rejects(bootstrapSystemAdmin(owner.prisma, bootstrapInput), {
      code: "DENIED",
    });
    const admin = await owner.prisma.systemAdmin.create({
      data: { userId: other.id },
    });
    assert.equal(admin.isActive, false);
    const grants = await owner.prisma.$queryRaw`
      SELECT
        has_table_privilege('foundation_auth', 'iam_system_admin', 'SELECT') AS admin_read,
        has_table_privilege('foundation_auth', 'iam_system_admin', 'INSERT') AS admin_write,
        has_table_privilege('foundation_auth', 'auth_security_event', 'INSERT') AS event_insert,
        has_table_privilege('foundation_auth', 'auth_security_event', 'SELECT') AS event_read,
        has_table_privilege('foundation_auth', 'auth_security_event', 'UPDATE') AS event_update,
        has_table_privilege('foundation_auth', 'auth_security_event', 'DELETE') AS event_delete,
        has_table_privilege('foundation_runtime', 'auth_security_event', 'INSERT') AS runtime_insert
    `;
    assert.deepEqual(grants, [
      {
        admin_read: false,
        admin_write: false,
        event_insert: true,
        event_read: false,
        event_update: false,
        event_delete: false,
        runtime_insert: false,
      },
    ]);

    await owner.prisma.membership.update({
      where: { id: membershipA.id },
      data: { isActive: true },
    });
    await owner.prisma.organization.update({
      where: { id: orgB.id },
      data: { isActive: true },
    });
    await owner.prisma.user.update({
      where: { id: other.id },
      data: { isActive: true },
    });
    const otherMembership = await owner.prisma.membership.create({
      data: { tenantId: orgB.id, userId: other.id, isActive: true },
    });
    await owner.prisma.membershipRole.create({
      data: { tenantId: orgB.id, membershipId: otherMembership.id, role: "WH" },
    });
    const otherEmail = "other-qa@example.invalid";
    const otherPassword = randomBytes(24).toString("hex");
    await owner.prisma.authUser.create({
      data: {
        id: other.id,
        name: "Other QA user",
        email: otherEmail,
        emailVerified: true,
      },
    });
    await owner.prisma.authAccount.create({
      data: {
        id: randomUUID(),
        userId: other.id,
        accountId: other.id,
        providerId: "credential",
        password: await hashPassword(otherPassword),
      },
    });

    assert.ok(await resolveIamPrincipal(authDatabase.prisma, user.id));
    assert.ok(await resolveIamPrincipal(authDatabase.prisma, other.id));

    // Better Auth also applies its native three-login/ten-second window.
    // Earlier native/HTTP test logins may share that in-memory bucket.
    // Wait out the window; keep both native and persistent limits enabled.
    await delay(11_000);

    async function signIn(body: object, label: string) {
      const response = await http("login", "POST", body);
      assert.equal(response.status, 200, label);
      const cookie = response.headers.getSetCookie()[0]?.split(";")[0];
      assert.ok(cookie);
      return cookie;
    }
    const first = await signIn(loginBody, "first own session");
    const second = await signIn(loginBody, "second own session");
    const unrelated = await signIn(
      { email: otherEmail, password: otherPassword },
      "unrelated tenant session",
    );

    assert.equal((await http("revoke-all", "POST", {})).status, 401);
    const forbiddenOrigin = await http(
      "revoke-all",
      "POST",
      {},
      first,
      "https://other.invalid",
    );
    assert.equal(forbiddenOrigin.status, 403);
    const forgedActor = await http(
      "revoke-all",
      "POST",
      { userId: other.id },
      first,
    );
    assert.equal(forgedActor.status, 400);
    assert.equal(await owner.prisma.authSecurityEvent.count(), 0);
    assert.equal(await owner.prisma.authSession.count(), 3);

    // The session deletion must roll back if its audit insert cannot commit.
    await owner.prisma
      .$executeRaw`REVOKE INSERT ON "auth_security_event" FROM foundation_auth`;
    try {
      const auditFailure = await http("revoke-all", "POST", {}, first);
      assert.equal(auditFailure.status, 503);
      assert.equal(await owner.prisma.authSession.count(), 3);
      assert.equal(await owner.prisma.authSecurityEvent.count(), 0);
    } finally {
      await owner.prisma
        .$executeRaw`GRANT INSERT ON "auth_security_event" TO foundation_auth`;
    }
    const revoked = await http("revoke-all", "POST", {}, first);
    assert.equal(revoked.status, 200);
    assert.equal(revoked.headers.get("cache-control"), "no-store");
    assert.deepEqual(await revoked.json(), { authenticated: false });
    const cleared = revoked.headers
      .getSetCookie()
      .some((value) => /Max-Age=0/i.test(value));
    assert.ok(cleared);
    const firstAfter = await http("session", "GET", undefined, first);
    const secondAfter = await http("session", "GET", undefined, second);
    const otherAfter = await http("session", "GET", undefined, unrelated);
    assert.equal(firstAfter.status, 401);
    assert.equal(secondAfter.status, 401);
    assert.equal(otherAfter.status, 200);
    assert.equal((await http("revoke-all", "POST", {}, first)).status, 401);
    const events = await owner.prisma.authSecurityEvent.findMany({
      select: { actorId: true, kind: true, sessionCount: true },
    });
    assert.deepEqual(events, [
      { actorId: user.id, kind: "SESSIONS_REVOKED", sessionCount: 2 },
    ]);
    assert.equal((await http("logout", "POST", {}, unrelated)).status, 200);
    assert.equal(await owner.prisma.authSession.count(), 0);

    t.diagnostic("stage: self-service password change");
    const passwordPermissions = await owner.prisma.$queryRaw`
      SELECT
        has_function_privilege('foundation_auth',
          'public.bc_replace_own_password(uuid,text,text,text)', 'EXECUTE') AS auth,
        has_function_privilege('foundation_runtime',
          'public.bc_replace_own_password(uuid,text,text,text)', 'EXECUTE') AS runtime,
        has_function_privilege('foundation_identity',
          'public.bc_replace_own_password(uuid,text,text,text)', 'EXECUTE') AS identity,
        has_any_column_privilege('foundation_auth', 'ba_account', 'UPDATE') AS direct_write,
        has_table_privilege('foundation_auth', 'auth_recovery_code', 'DELETE') AS direct_delete
    `;
    assert.deepEqual(passwordPermissions, [
      {
        auth: true,
        runtime: false,
        identity: false,
        direct_write: false,
        direct_delete: false,
      },
    ]);
    const changeEmail = "password-change-qa@example.invalid";
    const oldPassword = randomBytes(24).toString("hex");
    const replacementPassword = randomBytes(24).toString("hex");
    const changeUser = await owner.prisma.user.create({
      data: { displayName: "Password change QA", isActive: true },
    });
    const changeMembership = await owner.prisma.membership.create({
      data: { tenantId: orgA.id, userId: changeUser.id, isActive: true },
    });
    await owner.prisma.membershipRole.create({
      data: {
        tenantId: orgA.id,
        membershipId: changeMembership.id,
        role: "ENG",
      },
    });
    await owner.prisma.authUser.create({
      data: {
        id: changeUser.id,
        name: "Password change QA",
        email: changeEmail,
        emailVerified: true,
      },
    });
    const oldHash = await hashPassword(oldPassword);
    const changeAccount = await owner.prisma.authAccount.create({
      data: {
        id: randomUUID(),
        userId: changeUser.id,
        accountId: changeUser.id,
        providerId: "credential",
        password: oldHash,
      },
    });
    await owner.prisma.authRecoveryCode.create({
      data: {
        userId: changeUser.id,
        digest: randomBytes(32).toString("hex"),
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    await delay(11_000);
    const changeLogin = { email: changeEmail, password: oldPassword };
    const changeFirst = await signIn(
      changeLogin,
      "password change first session",
    );
    const changeSecond = await signIn(
      changeLogin,
      "password change second session",
    );
    const changeOther = await signIn(
      { email: otherEmail, password: otherPassword },
      "password change unrelated session",
    );
    const changeBody = {
      currentPassword: oldPassword,
      newPassword: replacementPassword,
    };
    const actorSession = await owner.prisma.authSession.findFirstOrThrow({
      where: { userId: changeUser.id },
      select: { id: true },
    });
    const rejectedHash = await hashPassword(replacementPassword);
    assert.deepEqual(
      await authDatabase.prisma.$queryRaw`
      SELECT public.bc_replace_own_password(
        ${other.id}::uuid, ${actorSession.id}::text,
        ${oldHash}::text, ${rejectedHash}::text
      ) AS revoked
    `,
      [{ revoked: 0 }],
    );
    assert.deepEqual(
      await authDatabase.prisma.$queryRaw`
      SELECT public.bc_replace_own_password(
        ${changeUser.id}::uuid, ${actorSession.id}::text,
        ${rejectedHash}::text, ${oldHash}::text
      ) AS revoked
    `,
      [{ revoked: 0 }],
    );
    assert.equal((await http("change-password", "GET")).status, 404);
    assert.equal(
      (await http("change-password", "POST", changeBody)).status,
      401,
    );
    assert.equal(
      (
        await http(
          "change-password",
          "POST",
          changeBody,
          changeFirst,
          "https://other.invalid",
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await http(
          "change-password",
          "POST",
          { ...changeBody, userId: other.id },
          changeFirst,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await http(
          "change-password",
          "POST",
          { ...changeBody, newPassword: oldPassword },
          changeFirst,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await http(
          "change-password",
          "POST",
          { ...changeBody, currentPassword: "incorrect-test-password" },
          changeFirst,
        )
      ).status,
      422,
    );
    // Force the atomic audit insertion to fail, without changing role grants.
    await owner.prisma.$executeRaw`
      ALTER TABLE "auth_security_event" ADD CONSTRAINT "qa_reject_password_event"
      CHECK ("kind" <> 'PASSWORD_CHANGED') NOT VALID
    `;
    try {
      assert.equal(
        (await http("change-password", "POST", changeBody, changeFirst)).status,
        503,
      );
      const unchanged = await owner.prisma.authAccount.findUniqueOrThrow({
        where: { id: changeAccount.id },
      });
      assert.ok(unchanged.password === oldHash, "password rollback");
      assert.equal(await owner.prisma.authSession.count(), 3);
      assert.ok(
        await owner.prisma.authRecoveryCode.findUnique({
          where: { userId: changeUser.id },
        }),
      );
    } finally {
      await owner.prisma.$executeRaw`
        ALTER TABLE "auth_security_event" DROP CONSTRAINT "qa_reject_password_event"
      `;
    }
    const competing = await Promise.all([
      http("change-password", "POST", changeBody, changeFirst),
      http("change-password", "POST", changeBody, changeSecond),
    ]);
    assert.equal(
      competing.filter((response) => response.status === 200).length,
      1,
    );
    assert.ok(
      competing.every(({ status }) => [200, 401, 422, 503].includes(status)),
    );
    const changed = competing.find((response) => response.status === 200);
    assert.ok(changed);
    assert.equal(changed.headers.get("cache-control"), "no-store");
    assert.ok(
      changed.headers.getSetCookie().some((value) => /Max-Age=0/i.test(value)),
    );
    assert.deepEqual(await changed.json(), { authenticated: false });
    assert.equal(
      (await http("session", "GET", undefined, changeFirst)).status,
      401,
    );
    assert.equal(
      (await http("session", "GET", undefined, changeSecond)).status,
      401,
    );
    assert.equal(
      (await http("session", "GET", undefined, changeOther)).status,
      200,
    );
    assert.equal(
      (await http("change-password", "POST", changeBody, changeFirst)).status,
      401,
    );
    assert.equal(
      await owner.prisma.authRecoveryCode.findUnique({
        where: { userId: changeUser.id },
      }),
      null,
    );
    assert.deepEqual(
      await owner.prisma.authSecurityEvent.findMany({
        where: { actorId: changeUser.id },
        select: { kind: true, sessionCount: true },
      }),
      [{ kind: "PASSWORD_CHANGED", sessionCount: 2 }],
    );
    await delay(11_000);
    assert.equal((await http("login", "POST", changeLogin)).status, 401);
    const changedLogin = await signIn(
      { email: changeEmail, password: replacementPassword },
      "new password login",
    );
    // The race may have consumed one or two attempts; exhaust the window.
    let capped = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      const response = await http(
        "change-password",
        "POST",
        {
          currentPassword: "incorrect-test-password",
          newPassword: oldPassword,
        },
        changedLogin,
      );
      if (response.status === 429) {
        capped = true;
        break;
      }
      assert.equal(response.status, 422);
    }
    assert.ok(capped, "persistent password-change limit");
    assert.equal(
      (await http("session", "GET", undefined, changedLogin)).status,
      200,
    );
    assert.equal((await http("logout", "POST", {}, changedLogin)).status, 200);
    assert.equal((await http("logout", "POST", {}, changeOther)).status, 200);
    assert.equal(await owner.prisma.authSession.count(), 0);

    t.diagnostic("stage: isolated identity administration and recovery");
    const settings = {
      origin: "https://127.0.0.1:7443",
      secret: randomBytes(32).toString("hex"),
    };
    // A non-local administrator origin must never enable the QA password flow.
    await assert.rejects(
      createIdentityLifecycle(identityDatabase.prisma, { ...settings, origin }),
      IdentityDenied,
    );
    const lifecycle = await createIdentityLifecycle(
      identityDatabase.prisma,
      settings,
    );
    await assert.rejects(
      createIdentityLifecycle(authDatabase.prisma, settings),
      IdentityDenied,
    );
    const trusted = new Headers({ origin: settings.origin });
    const newEmail = "lifecycle-qa@example.invalid";
    const registration = {
      email: newEmail,
      displayName: "Lifecycle QA",
      tenantId: orgA.id,
      roles: ["ENG"],
    };
    await assert.rejects(lifecycle.createUser(trusted, registration), {
      code: "DENIED",
    });
    // The preceding business logins can share Better Auth's native window.
    // Wait before exercising admin credential denial and successful sign-in.
    await delay(11_000);
    await assert.rejects(
      lifecycle.login(trusted, { email: otherEmail, password: otherPassword }),
      { code: "DENIED" },
    );
    const issuedAdmin = await lifecycle.login(trusted, {
      email: adminEmail,
      password: adminPassword,
    });
    const adminCookie = issuedAdmin.split(";")[0];
    assert.ok(adminCookie);
    const headers = new Headers({
      origin: settings.origin,
      cookie: adminCookie,
    });
    assert.equal(await owner.prisma.authAdminSession.count(), 1);
    assert.equal(await owner.prisma.authSession.count(), 0);
    assert.equal(
      (await http("session", "GET", undefined, adminCookie)).status,
      401,
    );
    await assert.rejects(
      lifecycle.createUser(
        new Headers({ origin: "https://other.invalid", cookie: adminCookie }),
        registration,
      ),
      { code: "DENIED" },
    );
    await assert.rejects(
      lifecycle.setRoles(headers, {
        userId: bootstrapped.userId,
        tenantId: orgA.id,
        roles: ["DIR"],
      }),
      { code: "DENIED" },
    );
    // Hold the administrator command lock from an independent connection.
    // Both a protected mutation and logout must fail closed with no effects.
    const eventsBefore = await owner.prisma.authAdminEvent.count();
    await owner.prisma.$transaction(async (tx) => {
      assert.equal(await tryAdminCommandLock(tx, bootstrapped.userId), true);
      await assert.rejects(lifecycle.createUser(headers, registration), {
        code: "BUSY",
      });
      await assert.rejects(lifecycle.logout(headers), { code: "BUSY" });
    });
    assert.equal(await owner.prisma.authAdminEvent.count(), eventsBefore);
    assert.equal(await owner.prisma.authAdminSession.count(), 1);
    assert.equal(
      await owner.prisma.authUser.findUnique({ where: { email: newEmail } }),
      null,
    );
    const created = await lifecycle.createUser(headers, registration);
    const stored = await owner.prisma.authRecoveryCode.findUniqueOrThrow({
      where: { userId: created.userId },
    });
    assert.match(created.code, /^[a-f0-9]{64}$/);
    assert.notEqual(stored.digest, created.code);
    const replacement = await lifecycle.issueRecovery(headers, {
      userId: created.userId,
    });
    const newPassword = randomBytes(24).toString("hex");
    await assert.rejects(
      lifecycle.redeem(trusted, {
        code: created.code,
        password: newPassword,
      }),
      { code: "DENIED" },
    );
    // Failed append-only audit must roll back recovery.
    await owner.prisma
      .$executeRaw`REVOKE INSERT ON "auth_admin_event" FROM foundation_identity`;
    try {
      await assert.rejects(
        lifecycle.redeem(trusted, {
          code: replacement.code,
          password: newPassword,
        }),
      );
      assert.ok(
        await owner.prisma.authRecoveryCode.findUnique({
          where: { userId: created.userId },
        }),
      );
    } finally {
      await owner.prisma
        .$executeRaw`GRANT INSERT ON "auth_admin_event" TO foundation_identity`;
    }
    const race = await Promise.allSettled(
      [1, 2].map(() =>
        lifecycle.redeem(trusted, {
          code: replacement.code,
          password: newPassword,
        }),
      ),
    );
    assert.equal(
      race.filter((result) => result.status === "fulfilled").length,
      1,
    );
    await assert.rejects(
      lifecycle.redeem(trusted, {
        code: replacement.code,
        password: newPassword,
      }),
      { code: "DENIED" },
    );
    // Fast machines can reach the activation and role-change pair inside
    // the first minute of login traffic. Keep the shorter pause as well.
    const elapsed = performance.now() - firstLoginAt;
    await delay(Math.max(11_000, Math.ceil(61_000 - elapsed)));
    const businessCookie = await signIn(
      { email: newEmail, password: newPassword },
      "activated user",
    );
    await assert.rejects(
      lifecycle.revokeUserSessions(
        new Headers({ origin: settings.origin, cookie: businessCookie }),
        { userId: created.userId },
      ),
      { code: "DENIED" },
    );
    await lifecycle.setRoles(headers, {
      userId: created.userId,
      tenantId: orgA.id,
      roles: ["WH"],
    });
    assert.equal(
      (await http("session", "GET", undefined, businessCookie)).status,
      401,
    );
    // Check revocation immediately above, then isolate the next valid login.
    await delay(11_000);
    const nextCookie = await signIn(
      { email: newEmail, password: newPassword },
      "user after role change",
    );
    await owner.prisma.$transaction(async (tx) => {
      assert.equal(await tryIdentityLock(tx, newEmail), true);
      await assert.rejects(
        lifecycle.issueRecovery(headers, { userId: created.userId }),
        { code: "BUSY" },
      );
    });
    const resetCode = await lifecycle.issueRecovery(headers, {
      userId: created.userId,
    });
    const resetPassword = randomBytes(24).toString("hex");
    await lifecycle.redeem(trusted, {
      code: resetCode.code,
      password: resetPassword,
    });
    assert.equal(
      (await http("session", "GET", undefined, nextCookie)).status,
      401,
    );
    await delay(11_000);
    assert.equal(
      (
        await http("login", "POST", {
          email: newEmail,
          password: newPassword,
        })
      ).status,
      401,
    );
    const resetCookie = await signIn(
      { email: newEmail, password: resetPassword },
      "user after password reset",
    );
    const expired = await lifecycle.issueRecovery(headers, {
      userId: created.userId,
    });
    await owner.prisma.authRecoveryCode.update({
      where: { userId: created.userId },
      data: { expiresAt: new Date(0) },
    });
    await assert.rejects(
      lifecycle.redeem(trusted, {
        code: expired.code,
        password: newPassword,
      }),
      { code: "DENIED" },
    );
    await lifecycle.revokeUserSessions(headers, { userId: created.userId });
    assert.equal(
      (await http("session", "GET", undefined, resetCookie)).status,
      401,
    );
    const pending = await lifecycle.issueRecovery(headers, {
      userId: created.userId,
    });
    await lifecycle.deactivate(headers, { userId: created.userId });
    assert.equal(
      await resolveIamPrincipal(authDatabase.prisma, created.userId),
      null,
    );
    await assert.rejects(
      lifecycle.redeem(trusted, {
        code: pending.code,
        password: newPassword,
      }),
      { code: "DENIED" },
    );
    await lifecycle.logout(headers);
    await assert.rejects(
      lifecycle.issueRecovery(headers, { userId: created.userId }),
      { code: "DENIED" },
    );
    assert.equal(await owner.prisma.authAdminSession.count(), 0);
    assert.equal(await owner.prisma.authSession.count(), 0);
  } finally {
    await app.close();
  }

  // Optional fixture for the disposable HTTPS browser gate only.
  const browserPassword = process.env.FOUNDATION_TEST_BROWSER_PASSWORD;
  if (
    browserPassword !== undefined &&
    process.env.FOUNDATION_TEST_SHARED_PASSWORD_MODE !== "1"
  ) {
    assert.ok(/^[a-f0-9]{48}$/.test(browserPassword), "Invalid QA password");
  }
  await exerciseAccess(
    owner.prisma,
    authDatabase.prisma,
    browserPassword,
    runtime.prisma,
  );
  t.diagnostic(
    "AT-44 concurrent replay, conflict, access revocation and rollback; AT-47 committed fact and idempotent redelivery",
  );
  t.diagnostic(
    "RBAC tenant, scope, four roles, race, retry, rollback, version and revocation PASS",
  );
  if (browserPassword !== undefined) {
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
