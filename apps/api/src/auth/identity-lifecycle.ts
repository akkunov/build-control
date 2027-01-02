import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { redeemCode } from "@build-control/contracts/auth";
import { z } from "zod";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { createBetterAuth } from "./better-auth.js";
import { tryAdminCommandLock, tryIdentityLock } from "./identity-lock.js";
import { createLoginLimiter } from "./login-limit.js";
import { resolveSystemAdmin } from "./system-admin-principal.js";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(12).max(128);
const displayName = z.string().trim().min(1).max(120);
const roles = z
  .array(z.enum(["DIR", "ENG", "BRG", "WH"]))
  .min(1)
  .max(4)
  .refine((items) => new Set(items).size === items.length);
const target = z.strictObject({ userId: z.uuid() });
const assignment = target.extend({ tenantId: z.uuid(), roles });
const registration = z.strictObject({
  email,
  displayName,
  tenantId: z.uuid(),
  roles,
});
type Tx = Prisma.TransactionClient;

export class IdentityDenied extends Error {
  constructor(readonly code: "DENIED" | "INVALID" | "BUSY" | "LIMITED") {
    super(code);
  }
}
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new IdentityDenied("INVALID");
  return result.data;
}
async function audit(
  tx: Tx,
  actor: string,
  targetId: string,
  kind: string,
  tenant: string | null = null,
) {
  await tx.$executeRaw`
    INSERT INTO "auth_admin_event" ("id", "actor_id", "target_id", "kind", "tenant_id")
    VALUES (${randomUUID()}::uuid, ${actor}::uuid, ${targetId}::uuid,
      ${kind}, ${tenant}::uuid)
  `;
}
async function createProfile(
  tx: Tx,
  data: { email: string; displayName: string },
  hashed: string,
) {
  const user = await tx.user.create({
    data: { displayName: data.displayName, isActive: true },
  });
  await tx.authUser.create({
    data: {
      id: user.id,
      name: data.displayName,
      email: data.email,
      emailVerified: true,
    },
  });
  await tx.authAccount.create({
    data: {
      id: randomUUID(),
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: hashed,
    },
  });
  return user.id;
}

// Explicit offline DBA operation. Never import into the HTTP bootstrap.
// Email verification here is an operator attestation, not email delivery.
const administrator = z.strictObject({ email, displayName, password });
const pilot = administrator.extend({
  organization: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^\p{Cc}]+$/u),
});

export async function bootstrapSystemAdmin(db: PrismaClient, input: unknown) {
  const { userId } = await initialize(db, parse(administrator, input));
  return { userId };
}

export async function bootstrapPilot(db: PrismaClient, input: unknown) {
  const { organization, ...admin } = parse(pilot, input);
  return initialize(db, admin, organization);
}

async function initialize(
  db: PrismaClient,
  data: z.infer<typeof administrator>,
  organization?: string,
) {
  const role = await db.$queryRaw<{ allowed: boolean }[]>`
    SELECT current_user = 'foundation_migrate'
      AND session_user = current_user AS allowed
  `;
  if (role[0]?.allowed !== true) throw new IdentityDenied("DENIED");
  const hashed = await hashPassword(data.password);
  return db.$transaction(async (tx) => {
    const lock = await tx.$queryRaw<{ locked: boolean }[]>`
      SELECT pg_try_advisory_xact_lock(6420261216) AS locked
    `;
    if (lock[0]?.locked !== true) throw new IdentityDenied("BUSY");
    if ((await tx.systemAdmin.count()) !== 0)
      throw new IdentityDenied("DENIED");
    let tenantId: string | null = null;
    if (organization !== undefined) {
      await tx.$executeRaw`LOCK TABLE "iam_organization" IN SHARE ROW EXCLUSIVE MODE NOWAIT`;
      if ((await tx.organization.count()) !== 0)
        throw new IdentityDenied("DENIED");
      const tenant = await tx.organization.create({
        data: { name: organization, isActive: true },
      });
      tenantId = tenant.id;
    }
    const userId = await createProfile(tx, data, hashed);
    await tx.systemAdmin.create({ data: { userId, isActive: true } });
    await audit(tx, userId, userId, "ADMIN_BOOTSTRAPPED", tenantId);
    return { userId, tenantId };
  });
}

async function verifyIdentityRole(db: PrismaClient) {
  const role = await db.$queryRaw<{ allowed: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM pg_roles WHERE rolname = current_user
        AND session_user = current_user AND rolname = 'foundation_identity'
        AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
    )
    AND has_table_privilege(current_user, 'iam_system_admin', 'SELECT')
    AND NOT has_table_privilege(current_user, 'iam_system_admin', 'INSERT')
    AND NOT has_any_column_privilege(current_user, 'iam_system_admin', 'UPDATE')
    AND NOT has_table_privilege(current_user, 'iam_system_admin', 'DELETE')
    AND has_table_privilege(current_user, 'auth_admin_event', 'INSERT')
    AND NOT has_any_column_privilege(current_user, 'auth_admin_event', 'SELECT')
    AND NOT has_any_column_privilege(current_user, 'auth_admin_event', 'UPDATE')
    AND NOT has_table_privilege(current_user, 'auth_admin_event', 'DELETE')
    AS allowed
  `;
  if (role[0]?.allowed !== true) throw new IdentityDenied("DENIED");
}
async function lockedTarget(tx: Tx, userId: string) {
  const where = {
    id: userId,
    emailVerified: true,
    iamUser: { isActive: true, systemAdmin: { is: null } },
    accounts: { some: { providerId: "credential", accountId: userId } },
  };
  const profile = await tx.authUser.findFirst({
    where,
    select: { email: true },
  });
  if (!profile) throw new IdentityDenied("DENIED");
  if (!(await tryIdentityLock(tx, profile.email))) {
    throw new IdentityDenied("BUSY");
  }
  if (!(await tx.authUser.findFirst({ where }))) {
    throw new IdentityDenied("DENIED");
  }
}
async function assign(tx: Tx, data: z.infer<typeof assignment>) {
  if (
    !(await tx.organization.findFirst({
      where: { id: data.tenantId, isActive: true },
    }))
  ) {
    throw new IdentityDenied("DENIED");
  }
  const membership = await tx.membership.upsert({
    where: {
      tenantId_userId: { tenantId: data.tenantId, userId: data.userId },
    },
    create: { tenantId: data.tenantId, userId: data.userId, isActive: true },
    update: { isActive: true },
  });
  await tx.membershipRole.deleteMany({
    where: {
      tenantId: data.tenantId,
      membershipId: membership.id,
      role: { notIn: data.roles },
    },
  });
  await tx.membershipRole.createMany({
    skipDuplicates: true,
    data: data.roles.map((role) => ({
      tenantId: data.tenantId,
      membershipId: membership.id,
      role,
    })),
  });
  await tx.authSession.deleteMany({ where: { userId: data.userId } });
}
function digest(secret: string, code: string) {
  return createHmac("sha256", secret)
    .update("build-control-recovery:v1:")
    .update(code)
    .digest("hex");
}
async function issueCode(tx: Tx, secret: string, userId: string) {
  const code = randomBytes(32).toString("hex");
  await tx.authRecoveryCode.deleteMany({ where: { userId } });
  await tx.$executeRaw`
    INSERT INTO "auth_recovery_code" ("user_id", "digest", "expires_at")
    VALUES (${userId}::uuid, ${digest(secret, code)},
      CURRENT_TIMESTAMP + INTERVAL '15 minutes')
  `;
  return code;
}

// Only the disposable loopback fixture may use password-only administration.
export async function createIdentityLifecycle(
  db: PrismaClient,
  settings: { origin: string; secret: string; recoveryOrigin?: string },
) {
  if (
    !settings.recoveryOrigin &&
    !["localhost", "127.0.0.1"].includes(new URL(settings.origin).hostname)
  )
    throw new IdentityDenied("DENIED");
  await verifyIdentityRole(db);
  const auth = createBetterAuth(db, { ...settings, admin: true });
  const allowLogin = createLoginLimiter(db, settings.secret, "admin");
  const allowRecovery = createLoginLimiter(db, settings.secret, "recovery");
  const cookieName = "__Secure-build-control-admin.session_token";

  function trusted(headers: Headers) {
    if (headers.get("origin") !== settings.origin) {
      throw new IdentityDenied("DENIED");
    }
  }

  async function command<T>(
    headers: Headers,
    operation: (tx: Tx, actor: string) => Promise<T>,
  ) {
    trusted(headers);
    const cookies = (headers.get("cookie") ?? "")
      .split(";")
      .map((part) => part.trim())
      .filter((part) => part.startsWith(cookieName + "="));
    const cookie = cookies[0];
    if (cookies.length !== 1 || !cookie || cookie.length > 4096) {
      throw new IdentityDenied("DENIED");
    }
    const current = await auth.api.getSession({
      headers: new Headers({ cookie }),
      query: { disableCookieCache: true },
    });
    if (!current) throw new IdentityDenied("DENIED");
    return db.$transaction(async (tx) => {
      // A command and logout must not pass the live-session check concurrently.
      if (!(await tryAdminCommandLock(tx, current.user.id))) {
        throw new IdentityDenied("BUSY");
      }
      const admin = await resolveSystemAdmin(tx, current.user.id);
      const valid = await tx.$queryRaw<{ valid: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM "ba_admin_session"
          WHERE "id" = ${current.session.id}
            AND "user_id" = ${current.user.id}::uuid
            AND (${Boolean(settings.recoveryOrigin)} = false OR EXISTS (
              SELECT 1 FROM auth_admin_factor f WHERE f.generation=ba_admin_session.factor_generation AND f.user_id=ba_admin_session.user_id
            ))
            AND "expires_at" > clock_timestamp()) AS valid
      `;
      if (!admin || valid[0]?.valid !== true)
        throw new IdentityDenied("DENIED");
      return operation(tx, admin.userId);
    });
  }
  return {
    async session(headers: Headers) {
      return command(headers, async (_tx, actor) => ({ userId: actor }));
    },
    async directory(headers: Headers, input: unknown) {
      const data = parse(
        z.strictObject({
          after: z.uuid().optional(),
          organizationAfter: z.uuid().optional(),
          tenantId: z.uuid().optional(),
        }),
        input,
      );
      return command(headers, async (tx) => {
        const organizations = await tx.organization.findMany({
          where: {
            isActive: true,
            ...(data.organizationAfter
              ? { id: { gt: data.organizationAfter } }
              : {}),
          },
          orderBy: { id: "asc" },
          take: 51,
          select: { id: true, name: true },
        });
        const users = await tx.user.findMany({
          where: {
            systemAdmin: { is: null },
            authProfile: { isNot: null },
            ...(data.after ? { id: { gt: data.after } } : {}),
          },
          orderBy: { id: "asc" },
          take: 51,
          select: {
            id: true,
            displayName: true,
            isActive: true,
            authProfile: { select: { email: true } },
            memberships: {
              where: {
                tenantId:
                  data.tenantId ?? "00000000-0000-0000-0000-000000000000",
                isActive: true,
              },
              select: { roles: { select: { role: true } } },
            },
          },
        });
        return {
          users: users.slice(0, 50).map((user) => ({
            id: user.id,
            name: user.displayName,
            email: user.authProfile?.email ?? "",
            active: user.isActive,
            roles: data.tenantId
              ? (user.memberships[0]?.roles.map(({ role }) => role) ?? [])
              : [],
          })),
          organizations: organizations.slice(0, 50),
          nextUser: users.length > 50 ? (users[49]?.id ?? null) : null,
          nextOrganization:
            organizations.length > 50 ? (organizations[49]?.id ?? null) : null,
        };
      });
    },
    async login(headers: Headers, input: unknown) {
      trusted(headers);
      if (settings.recoveryOrigin) throw new IdentityDenied("DENIED");
      const data = parse(z.strictObject({ email, password }), input);
      if (!(await allowLogin(data.email))) throw new IdentityDenied("LIMITED");
      const response = await auth.handler(
        new Request(settings.origin + "/api/v1/admin-auth/sign-in/email", {
          method: "POST",
          headers: {
            origin: settings.origin,
            "content-type": "application/json",
          },
          body: JSON.stringify({ ...data, rememberMe: false }),
        }),
      );
      if (response.status === 429) throw new IdentityDenied("LIMITED");
      if (!response.ok) throw new IdentityDenied("DENIED");
      const cookies = response.headers
        .getSetCookie()
        .filter((value) => value.startsWith(cookieName + "="));
      const cookie = cookies[0];
      if (
        cookies.length !== 1 ||
        !cookie ||
        !/;\s*HttpOnly\b/i.test(cookie) ||
        !/;\s*Secure\b/i.test(cookie) ||
        !/;\s*Path=\/(?:;|$)/i.test(cookie) ||
        !/;\s*SameSite=(?:Lax|Strict)(?:;|$)/i.test(cookie) ||
        /;\s*Domain=/i.test(cookie)
      ) {
        throw new IdentityDenied("DENIED");
      }
      return cookie;
    },
    async createUser(headers: Headers, input: unknown) {
      const data = parse(registration, input);
      return command(headers, async (tx, actor) => {
        const initial = await hashPassword(randomBytes(32).toString("hex"));
        if (!(await tryIdentityLock(tx, data.email))) {
          throw new IdentityDenied("BUSY");
        }
        const userId = await createProfile(tx, data, initial);
        await assign(tx, { ...data, userId });
        const code = await issueCode(tx, settings.secret, userId);
        await audit(tx, actor, userId, "USER_CREATED", data.tenantId);
        if (settings.recoveryOrigin)
          await audit(tx, actor, userId, "PERSONAL_RECOVERY_ISSUED");
        return { userId, code };
      });
    },
    async setRoles(headers: Headers, input: unknown) {
      const data = parse(assignment, input);
      return command(headers, async (tx, actor) => {
        await lockedTarget(tx, data.userId);
        await assign(tx, data);
        await audit(tx, actor, data.userId, "ROLES_ASSIGNED", data.tenantId);
      });
    },
    async deactivate(headers: Headers, input: unknown) {
      const data = parse(target, input);
      return command(headers, async (tx, actor) => {
        await lockedTarget(tx, data.userId);
        await tx.user.update({
          where: { id: data.userId },
          data: { isActive: false },
        });
        await tx.authSession.deleteMany({ where: { userId: data.userId } });
        await tx.authRecoveryCode.deleteMany({
          where: { userId: data.userId },
        });
        await audit(tx, actor, data.userId, "USER_DEACTIVATED");
      });
    },
    async revokeUserSessions(headers: Headers, input: unknown) {
      const data = parse(target, input);
      return command(headers, async (tx, actor) => {
        await lockedTarget(tx, data.userId);
        await tx.authSession.deleteMany({ where: { userId: data.userId } });
        await audit(tx, actor, data.userId, "USER_SESSIONS_REVOKED");
      });
    },
    async issueRecovery(headers: Headers, input: unknown) {
      const data = settings.recoveryOrigin
        ? parse(target.extend({ verified: z.literal(true) }), input)
        : parse(target, input);
      return command(headers, async (tx, actor) => {
        await lockedTarget(tx, data.userId);
        const code = await issueCode(tx, settings.secret, data.userId);
        await audit(
          tx,
          actor,
          data.userId,
          settings.recoveryOrigin
            ? "PERSONAL_RECOVERY_ISSUED"
            : "RECOVERY_ISSUED",
        );
        return { code };
      });
    },
    async redeem(headers: Headers, input: unknown) {
      if (
        headers.get("origin") !== (settings.recoveryOrigin ?? settings.origin)
      )
        throw new IdentityDenied("DENIED");
      const data = parse(redeemCode, input);
      const key = digest(settings.secret, data.code);
      if (!(await allowRecovery(key))) throw new IdentityDenied("LIMITED");
      const hashed = await hashPassword(data.password);
      return db.$transaction(async (tx) => {
        const candidate = await tx.authRecoveryCode.findUnique({
          where: { digest: key },
          select: { userId: true },
        });
        if (!candidate) throw new IdentityDenied("DENIED");
        await lockedTarget(tx, candidate.userId);
        const consumed = await tx.$queryRaw<{ user_id: string }[]>`
          DELETE FROM "auth_recovery_code"
          WHERE "digest" = ${key}
            AND "user_id" = ${candidate.userId}::uuid
            AND "expires_at" > clock_timestamp()
          RETURNING "user_id"
        `;
        if (consumed.length !== 1) throw new IdentityDenied("DENIED");
        const updated = await tx.authAccount.updateMany({
          where: {
            userId: candidate.userId,
            providerId: "credential",
            accountId: candidate.userId,
          },
          data: { password: hashed },
        });
        if (updated.count !== 1) throw new IdentityDenied("DENIED");
        await tx.authSession.deleteMany({
          where: { userId: candidate.userId },
        });
        await audit(tx, candidate.userId, candidate.userId, "PASSWORD_RESET");
      });
    },
    async logout(headers: Headers) {
      return command(headers, async (tx, actor) => {
        if (settings.recoveryOrigin)
          await tx.$executeRaw`DELETE FROM auth_admin_challenge WHERE generation IN (SELECT generation FROM auth_admin_factor WHERE user_id=${actor}::uuid)`;
        await tx.authAdminSession.deleteMany({ where: { userId: actor } });
        await audit(tx, actor, actor, "ADMIN_SESSIONS_REVOKED");
      });
    },
  };
}
