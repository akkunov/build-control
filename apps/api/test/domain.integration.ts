import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { createDatabase } from "../src/common/database.js";
import {
  createAdminFactor,
  manageAdminFactor,
  newFactorSecret,
} from "../src/auth/admin-factor.js";
import {
  createIdentityLifecycle,
  bootstrapPilot,
  IdentityDenied,
  bootstrapSystemAdmin,
} from "../src/auth/identity-lifecycle.js";
import { readDomainEnvironment } from "../src/auth/domain-environment.js";
import { readEnvironment } from "../src/common/environment.js";

const key = () => randomBytes(32).toString("hex");
const origin = "https://admin.build.test";
const recoveryOrigin = "https://team.build.test";
function connect(name: string) {
  const db = process.env.FOUNDATION_TEST_DATABASE;
  const url = process.env[name];
  assert.ok(db && /^foundation_test_[a-f0-9]{16}$/.test(db) && url);
  const parsed = new URL(url);
  assert.ok(parsed.hostname === "127.0.0.1" && parsed.pathname === "/" + db);
  return createDatabase(url, { connectionTimeoutMillis: 5000 });
}

test("domain auth is opt-in and rejects unsafe or incomplete configuration", () => {
  const env = readEnvironment(process.env);
  const config = {
    BC_AUTH_MODE: "admin",
    BC_BUSINESS_ORIGIN: recoveryOrigin,
    BC_ADMIN_ORIGIN: origin,
    BC_AUTH_SECRET: key(),
    BC_ADMIN_MFA_KEY: key(),
    BC_AUTH_DATABASE_URL: process.env.FOUNDATION_TEST_IDENTITY_DATABASE_URL,
  };
  assert.equal(readDomainEnvironment({}, env), undefined);
  assert.equal(readDomainEnvironment(config, env)?.mode, "admin");
  for (const value of [
    "",
    "http://admin.build.test",
    "https://127.0.0.1",
    "https://foo.localhost",
    origin + "/x",
    origin + "/",
    recoveryOrigin + ":8443",
    "https://*.build.test",
    origin + "?test",
    "https://user@admin.build.test",
  ]) {
    assert.throws(() =>
      readDomainEnvironment({ ...config, BC_ADMIN_ORIGIN: value }, env),
    );
  }
  for (const override of [
    { BC_AUTH_MODE: "business" },
    { BC_AUTH_MODE: "" },
    { AUTH_LOCAL_ENABLED: "1" },
    { ADMIN_QA_ENABLED: "1" },
    { BC_ADMIN_MFA_KEY: "" },
    { BC_AUTH_SECRET: config.BC_ADMIN_MFA_KEY },
    { BC_AUTH_DATABASE_URL: process.env.MIGRATION_DATABASE_URL },
  ]) {
    assert.throws(() => readDomainEnvironment({ ...config, ...override }, env));
  }
  assert.throws(() =>
    readDomainEnvironment(config, { ...env, API_HOST: "0.0.0.0" }),
  );
});

test("administrator proof, shared limits, concurrent consumption, rollback, device replacement and personal handoff", async (t) => {
  const owner = connect("MIGRATION_DATABASE_URL");
  const identity = connect("FOUNDATION_TEST_IDENTITY_DATABASE_URL");
  const db = owner.prisma;
  t.after(() =>
    Promise.all([owner.close(), identity.close()]).then(() => undefined),
  );
  const email = "operator@build.test";
  const password = process.env.BC_TEST_ADMIN_PASSWORD;
  const factorKey = process.env.BC_TEST_FACTOR_KEY;
  const device = process.env.BC_TEST_DEVICE;
  assert.ok(password && factorKey && device);
  const login = { email, password };
  const initial = {
    ...login,
    displayName: "QA Admin",
    organization: " Учебная организация ",
  };
  const forbidden = { code: "DENIED" };
  await assert.rejects(bootstrapSystemAdmin(db, initial), { code: "INVALID" });
  await assert.rejects(bootstrapPilot(identity.prisma, initial), forbidden);
  for (const organization of [" ", "A\nB", "X".repeat(121)]) {
    await assert.rejects(bootstrapPilot(db, { ...initial, organization }), {
      code: "INVALID",
    });
  }
  const inactive = await db.organization.create({ data: { name: "Existing" } });
  await assert.rejects(bootstrapPilot(db, initial), forbidden);
  await db.organization.delete({ where: { id: inactive.id } });
  await db.$executeRaw`ALTER TABLE auth_admin_event ADD CONSTRAINT qa_fail_bootstrap CHECK (kind <> 'ADMIN_BOOTSTRAPPED')`;
  try {
    await assert.rejects(bootstrapPilot(db, initial), /qa_fail_bootstrap/);
    assert.equal(await db.organization.count(), 0);
    assert.equal(await db.systemAdmin.count(), 0);
    assert.equal(await db.user.count(), 0);
  } finally {
    await db.$executeRaw`ALTER TABLE auth_admin_event DROP CONSTRAINT qa_fail_bootstrap`;
  }
  const attempts = await Promise.allSettled([
    bootstrapPilot(db, initial),
    bootstrapPilot(db, initial),
  ]);
  const winners = attempts.filter((result) => result.status === "fulfilled");
  assert.equal(winners.length, 1);
  assert.ok(
    attempts.some(
      (result) =>
        result.status === "rejected" &&
        result.reason instanceof IdentityDenied &&
        ["DENIED", "BUSY"].includes(result.reason.code),
    ),
  );
  await assert.rejects(bootstrapPilot(db, initial), forbidden);
  const winner = winners[0];
  assert.ok(winner?.value.tenantId);
  const { userId, tenantId } = winner.value;
  const org = await db.organization.findFirstOrThrow();
  assert.equal(org.id, tenantId);
  assert.equal(org.name, "Учебная организация");
  assert.equal(org.isActive, true);
  assert.equal(await db.organization.count(), 1);
  assert.equal(await db.systemAdmin.count(), 1);
  assert.equal(await db.membership.count(), 0);
  assert.equal(
    await db.authAdminEvent.count({
      where: {
        actorId: userId,
        targetId: userId,
        kind: "ADMIN_BOOTSTRAPPED",
        tenantId: org.id,
      },
    }),
    1,
  );
  const settings = { origin, recoveryOrigin, secret: key(), factorKey };
  const factor = await createAdminFactor(identity.prisma, settings);
  const second = await createAdminFactor(identity.prisma, settings);
  const lifecycle = await createIdentityLifecycle(identity.prisma, settings);
  const denied = { code: "DENIED" };
  const invalid = { code: "INVALID" };
  const header = (value: string) =>
    new Headers({ origin, cookie: value.split(";")[0] ?? "" });
  const time = async () => {
    const [current] = await db.$queryRaw<
      { step: bigint }[]
    >`SELECT floor(extract(epoch FROM clock_timestamp())/30)::bigint AS step`;
    assert.ok(current);
    return Number(current.step);
  };
  const code = async (secret: string, offset = 0) =>
    createOTP(base32.decode(secret)).hotp((await time()) + offset);
  const bind = async (kind: "enroll" | "replace", secret: string) =>
    manageAdminFactor(db, email, password, {
      kind,
      secret,
      factorKey,
      code: await code(secret, -1),
    });
  await assert.rejects(createAdminFactor(db, settings), denied);
  await assert.rejects(
    manageAdminFactor(identity.prisma, email, password, { kind: "revoke" }),
    denied,
  );
  await assert.rejects(lifecycle.login(new Headers({ origin }), login), denied);
  await assert.rejects(factor.begin(login), denied);
  const seed = newFactorSecret();
  await bind("enroll", seed);
  await assert.rejects(bind("enroll", seed), denied);
  const [stored] = await db.$queryRaw<
    { sealed: string }[]
  >`SELECT sealed FROM auth_admin_factor`;
  assert.ok(stored?.sealed && !stored.sealed.includes(seed));
  await assert.rejects(factor.begin({ ...login, password: key() }), denied);
  const first = header(await factor.begin(login));
  const other = header(await second.begin(login));
  await assert.rejects(lifecycle.session(first), denied);
  assert.equal(await db.authAdminSession.count(), 0);
  const proof = { code: await code(seed) };
  await assert.rejects(factor.finish(first, { ...proof, userId }), invalid);
  await assert.rejects(factor.finish(new Headers(), proof), denied);
  await db.$executeRaw`REVOKE INSERT ON auth_admin_event FROM foundation_identity`;
  try {
    await assert.rejects(factor.finish(first, proof), { code: "P2010" });
  } finally {
    await db.$executeRaw`GRANT INSERT ON auth_admin_event TO foundation_identity`;
  }
  assert.equal(await db.authAdminSession.count(), 0);
  const results = await Promise.allSettled([
    factor.finish(first, proof),
    second.finish(other, proof),
  ]);
  const success = results.find((result) => result.status === "fulfilled");
  assert.ok(
    success &&
      results.filter((result) => result.status === "rejected").length === 1,
  );
  const session = header(success.value);
  assert.equal(await db.authAdminSession.count(), 1);
  assert.equal((await lifecycle.session(session)).userId, userId);
  await db.systemAdmin.update({ where: { userId }, data: { isActive: false } });
  await assert.rejects(lifecycle.session(session), denied);
  await db.systemAdmin.update({ where: { userId }, data: { isActive: true } });
  const remaining = results[0]?.status === "fulfilled" ? other : first;
  await assert.rejects(second.finish(remaining, proof), denied);
  await assert.rejects(factor.finish(remaining, proof), denied);
  await assert.rejects(second.finish(remaining, proof), { code: "LIMITED" });
  const worker = await lifecycle.createUser(session, {
    email: "other@build.test",
    displayName: "Other",
    tenantId: org.id,
    roles: ["DIR"],
  });
  await assert.rejects(
    lifecycle.issueRecovery(session, { userId: worker.userId }),
    invalid,
  );
  const employee = new Headers({ origin: recoveryOrigin });
  await assert.rejects(
    db.$executeRaw`UPDATE ba_admin_session SET user_id=${worker.userId}::uuid`,
    { code: "P2010" },
  );
  await assert.rejects(
    lifecycle.issueRecovery(session, { userId, verified: true }),
    denied,
  );
  const next = { code: worker.code, password: key() };
  await assert.rejects(lifecycle.redeem(session, next), denied);
  const races = await Promise.allSettled([
    lifecycle.redeem(employee, next),
    lifecycle.redeem(employee, next),
  ]);
  assert.equal(
    races.filter((result) => result.status === "fulfilled").length,
    1,
  );
  await assert.rejects(lifecycle.redeem(employee, next), denied);
  await assert.rejects(
    factor.begin({ email: "other@build.test", password: next.password }),
    denied,
  );
  const expired = await lifecycle.issueRecovery(session, {
    userId: worker.userId,
    verified: true,
  });
  await db.$executeRaw`UPDATE auth_recovery_code SET expires_at=clock_timestamp()-interval '1 second'`;
  await assert.rejects(
    lifecycle.redeem(employee, { ...expired, password: key() }),
    denied,
  );
  const old = header(await factor.begin(login));
  await db.$executeRaw`UPDATE auth_admin_challenge SET expires_at=clock_timestamp()-interval '1 second'`;
  await assert.rejects(factor.finish(old, proof), denied);
  await assert.rejects(factor.begin(login), { code: "LIMITED" });
  await assert.rejects(
    manageAdminFactor(db, email, password, {
      kind: "replace",
      secret: seed,
      factorKey,
      code: "invalid",
    }),
    denied,
  );
  assert.equal((await lifecycle.session(session)).userId, userId);
  await bind("replace", newFactorSecret());
  await assert.rejects(lifecycle.session(session), denied);
  assert.equal(await db.authAdminSession.count(), 0);
  const [left] = await db.$queryRaw<
    { n: number }[]
  >`SELECT count(*)::int n FROM auth_admin_challenge`;
  assert.equal(left?.n, 0);
  await manageAdminFactor(db, email, password, { kind: "revoke" });
  await assert.rejects(
    (
      await createAdminFactor(identity.prisma, { ...settings, secret: key() })
    ).begin(login),
    denied,
  );
  await bind("enroll", device);
});
