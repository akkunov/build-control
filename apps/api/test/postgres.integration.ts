import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/common/database.js";
import { createSessionStore } from "../src/auth/session-store.js";
import { pkceChallenge, randomSecret } from "../src/auth/secrets.js";

test("real PostgreSQL migration evidence, interactive rollback and runtime grants", async (t) => {
  const dbName = process.env.FOUNDATION_TEST_DATABASE;
  assert.match(dbName ?? "", /^foundation_test_[a-f0-9]{16}$/);

  function testUrl(name: "MIGRATION_DATABASE_URL" | "DATABASE_URL") {
    const value = process.env[name];
    assert.ok(value, `${name} is required`);
    const url = new URL(value);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, `/${dbName}`);
    return value;
  }

  const owner = createDatabase(testUrl("MIGRATION_DATABASE_URL"));
  const runtime = createDatabase(testUrl("DATABASE_URL"));
  t.after(async () => {
    await Promise.all([owner.close(), runtime.close()]);
  });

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
    { migration_name: "20261216010000_auth_sessions", finished: true },
  ]);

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

  let now = new Date("2026-12-16T00:00:00Z");
  const sessions = createSessionStore(owner.prisma, () => now);
  const first = await sessions.beginLogin();
  const wrongBinding = await sessions.consumeLogin(first.state, randomSecret());
  assert.equal(wrongBinding, null);
  const consumed = await sessions.consumeLogin(first.state, first.binding);
  assert.ok(consumed);
  assert.equal(consumed.nonce, first.nonce);
  assert.equal(pkceChallenge(consumed.verifier), first.challenge);
  assert.equal(await sessions.consumeLogin(first.state, first.binding), null);

  const concurrent = await sessions.beginLogin();
  const outcomes = await Promise.all([
    sessions.consumeLogin(concurrent.state, concurrent.binding),
    sessions.consumeLogin(concurrent.state, concurrent.binding),
  ]);
  assert.equal(outcomes.filter(Boolean).length, 1);
  const expired = await sessions.beginLogin();
  now = new Date(now.getTime() + 5 * 60 * 1000);
  assert.equal(
    await sessions.consumeLogin(expired.state, expired.binding),
    null,
  );

  assert.equal(
    await sessions.issueForVerifiedIdentity(identity.issuer, identity.subject),
    null,
  );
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

  const issue = () =>
    sessions.issueForVerifiedIdentity(identity.issuer, identity.subject);
  const session = await issue();
  assert.ok(session);
  const current = await sessions.resolve(session.token);
  assert.ok(current);
  assert.equal(current.id, user.id);
  assert.deepEqual(
    current.memberships.map((item) => item.tenantId),
    [orgA.id],
  );
  assert.equal(await sessions.resolve(randomSecret()), null);
  await sessions.revoke(session.token);
  assert.equal(await sessions.resolve(session.token), null);

  const idle = await issue();
  assert.ok(idle);
  now = new Date(now.getTime() + 30 * 60 * 1000);
  assert.equal(await sessions.resolve(idle.token), null);

  const absolute = await issue();
  assert.ok(absolute);
  for (let interval = 0; interval < 31; interval++) {
    now = new Date(now.getTime() + 15 * 60 * 1000);
    assert.ok(await sessions.resolve(absolute.token));
  }
  now = new Date(now.getTime() + 15 * 60 * 1000);
  assert.equal(await sessions.resolve(absolute.token), null);

  const disabled = await issue();
  assert.ok(disabled);
  await owner.prisma.membership.update({
    where: { id: membershipA.id },
    data: { isActive: false },
  });
  assert.equal(await sessions.resolve(disabled.token), null);
  assert.equal(await issue(), null);

  const authGrants = await owner.prisma.$queryRaw`
    SELECT has_table_privilege('foundation_runtime', 'auth_session', 'SELECT') AS allowed
  `;
  assert.deepEqual(authGrants, [{ allowed: false }]);
});
