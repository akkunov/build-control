import {
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { createOTP } from "@better-auth/utils/otp";
import { base32 } from "@better-auth/utils/base32";
import {
  hashPassword,
  makeSignature,
  symmetricDecrypt,
  symmetricEncrypt,
  verifyPassword,
} from "better-auth/crypto";
import { adminLogin, secondFactor } from "@build-control/contracts/auth";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { tryAdminCommandLock } from "./identity-lock.js";
import { resolveSystemAdmin } from "./system-admin-principal.js";
import { IdentityDenied } from "./identity-lifecycle.js";
import { createLoginLimiter } from "./login-limit.js";

type Tx = Prisma.TransactionClient;
type Factor = {
  user_id: string;
  generation: string;
  sealed: string;
  last_step: bigint;
};
const challengeName = "__Host-bc-admin-challenge";
const attributes = "; Path=/; Secure; HttpOnly; SameSite=Strict";
export const clearChallenge = challengeName + "=; Max-Age=0" + attributes;
function tag(key: string, purpose: string, value: string) {
  return createHmac("sha256", key)
    .update("bc-admin:" + purpose + ":v1:")
    .update(value)
    .digest("hex");
}
function deny(): never {
  throw new IdentityDenied("DENIED");
}
async function lockedAdmin(tx: Tx, id: string) {
  if (!(await tryAdminCommandLock(tx, id))) throw new IdentityDenied("BUSY");
  if (!(await resolveSystemAdmin(tx, id))) deny();
}
async function counter(tx: Tx) {
  const [row] = await tx.$queryRaw<
    { step: bigint }[]
  >`SELECT floor(extract(epoch FROM clock_timestamp())/30)::bigint AS step`;
  if (!row) deny();
  return row.step;
}
async function matchStep(secret: string, code: string, now: bigint) {
  if (!/^[0-9]{6}$/.test(code)) deny();
  const otp = createOTP(base32.decode(secret));
  // Use PostgreSQL time across instances. Never accept a future interval.
  let found: bigint | undefined;
  for (const step of [now - 1n, now]) {
    const value = await otp.hotp(Number(step));
    if (timingSafeEqual(Buffer.from(value), Buffer.from(code))) found = step;
  }
  return found ?? deny();
}
async function audit(tx: Tx, user: string, kind: string) {
  await tx.$executeRaw`INSERT INTO auth_admin_event(id,actor_id,target_id,kind)
 VALUES(${randomUUID()}::uuid,${user}::uuid,${user}::uuid,${kind})`;
}
async function credentials(db: Tx, email: string) {
  const profile = await db.authUser.findFirst({
    where: {
      email,
      emailVerified: true,
      iamUser: {
        isActive: true,
        systemAdmin: { is: { isActive: true } },
        memberships: { none: {} },
      },
    },
    select: {
      id: true,
      accounts: {
        where: { providerId: "credential" },
        select: { accountId: true, password: true },
      },
    },
  });
  const hash = profile?.accounts.find(
    (a) => a.accountId === profile.id,
  )?.password;
  return profile && hash ? { userId: profile.id, hash } : null;
}
export function newFactorSecret() {
  return base32.encode(randomBytes(20), { padding: false });
}

// Offline only. Neither web server has grants to enroll, remove or replace a factor.
export async function manageAdminFactor(
  db: PrismaClient,
  email: string,
  password: string,
  operation:
    | {
        kind: "enroll" | "replace";
        factorKey: string;
        secret: string;
        code: string;
      }
    | { kind: "revoke" },
) {
  const [role] = await db.$queryRaw<
    { ok: boolean }[]
  >`SELECT current_user='foundation_migrate' AND session_user=current_user AS ok`;
  if (!role?.ok) deny();
  const account = await credentials(db, email);
  if (!account || !(await verifyPassword({ password, hash: account.hash })))
    deny();
  const id = account.userId;
  return db.$transaction(async (tx) => {
    await lockedAdmin(tx, id);
    if ((await credentials(tx, email))?.hash !== account.hash) deny();
    const [old] = await tx.$queryRaw<
      Factor[]
    >`SELECT * FROM auth_admin_factor WHERE user_id=${id}::uuid`;
    if (operation.kind === "enroll" ? old : !old) deny();
    await tx.authAdminSession.deleteMany({ where: { userId: id } });
    if (old)
      await tx.$executeRaw`DELETE FROM auth_admin_factor WHERE user_id=${id}::uuid`;
    if (operation.kind === "revoke") {
      await audit(tx, id, "FACTOR_REVOKED");
      return;
    }
    const { secret, code, factorKey } = operation;
    if (!/^[A-Z2-7]{32}$/.test(secret) || !/^[a-f0-9]{64}$/.test(factorKey))
      deny();
    const step = await matchStep(secret, code, await counter(tx));
    const generation = randomUUID();
    const sealed = await symmetricEncrypt({
      key: tag(factorKey, "factor", id + ":" + generation),
      data: secret,
    });
    await tx.$executeRaw`INSERT INTO auth_admin_factor(user_id,generation,sealed,last_step)
   VALUES(${id}::uuid,${generation}::uuid,${sealed},${step})`;
    await audit(tx, id, old ? "FACTOR_REPLACED" : "FACTOR_ENROLLED");
  });
}

export async function createAdminFactor(
  db: PrismaClient,
  settings: { secret: string; factorKey: string; origin: string },
) {
  const [grant] = await db.$queryRaw<
    { ok: boolean }[]
  >`SELECT current_user='foundation_identity'
 AND session_user=current_user
 AND has_table_privilege(current_user,'auth_admin_factor','SELECT')
 AND has_column_privilege(current_user,'auth_admin_factor','last_step','UPDATE')
 AND NOT has_column_privilege(current_user,'auth_admin_factor','sealed','UPDATE')
 AND NOT has_table_privilege(current_user,'auth_admin_factor','INSERT')
 AND NOT has_table_privilege(current_user,'auth_admin_factor','DELETE') AS ok`;
  if (!grant?.ok) deny();
  const allowLogin = createLoginLimiter(db, settings.secret, "admin");
  const allowCode = createLoginLimiter(db, settings.secret, "totp");
  const dummy = await hashPassword(randomBytes(32).toString("hex"));
  const digest = (raw: string) =>
    tag(settings.secret, "challenge", settings.origin + "|" + raw);
  const credentialTag = (hash: string) =>
    tag(settings.secret, "credential", hash);
  return {
    async begin(input: unknown) {
      const parsed = adminLogin.safeParse(input);
      if (!parsed.success) throw new IdentityDenied("INVALID");
      const { email, password } = parsed.data;
      if (!(await allowLogin(email))) throw new IdentityDenied("LIMITED");
      const account = await credentials(db, email);
      if (
        !(await verifyPassword({ hash: account?.hash ?? dummy, password })) ||
        !account
      )
        deny();
      const id = account.userId;
      const raw = randomBytes(32).toString("hex");
      await db.$transaction(async (tx) => {
        await lockedAdmin(tx, id);
        await tx.$executeRaw`DELETE FROM auth_admin_challenge WHERE expires_at<=clock_timestamp()`;
        const created =
          await tx.$executeRaw`INSERT INTO auth_admin_challenge(digest,credential_tag,generation,expires_at)
         SELECT ${digest(raw)},${credentialTag(account.hash)},generation,clock_timestamp()+interval '3 minutes'
         FROM auth_admin_factor WHERE user_id=${id}::uuid`;
        if (created !== 1) deny();
      });
      return challengeName + "=" + raw + "; Max-Age=180" + attributes;
    },
    async finish(headers: Headers, input: unknown) {
      const parsed = secondFactor.safeParse(input);
      if (!parsed.success) throw new IdentityDenied("INVALID");
      const cookies = (headers.get("cookie") ?? "")
        .split(";")
        .map((c) => c.trim())
        .filter((c) => c.startsWith(challengeName + "="));
      const raw = cookies[0]?.slice(challengeName.length + 1);
      if (cookies.length !== 1 || !raw || !/^[a-f0-9]{64}$/.test(raw)) deny();
      const key = digest(raw);
      const [actor] = await db.$queryRaw<
        { user_id: string }[]
      >`SELECT f.user_id FROM auth_admin_challenge c JOIN auth_admin_factor f USING(generation)
       WHERE c.digest=${key} AND c.expires_at>clock_timestamp()`;
      if (!actor) deny();
      const id = actor.user_id;
      if (!(await allowCode(id))) throw new IdentityDenied("LIMITED");
      return db.$transaction(async (tx) => {
        await lockedAdmin(tx, id);
        const [factor] = await tx.$queryRaw<
          (Factor & { credential_tag: string; password: string })[]
        >`
         SELECT f.*,c.credential_tag,a.password FROM auth_admin_challenge c
         JOIN auth_admin_factor f USING(generation)
         JOIN ba_account a ON a.user_id=f.user_id AND a.provider_id='credential' AND a.account_id=f.user_id::text
         WHERE f.user_id=${id}::uuid AND c.digest=${key} AND c.expires_at>clock_timestamp()`;
        if (!factor || credentialTag(factor.password) !== factor.credential_tag)
          deny();
        const secret = await symmetricDecrypt({
          key: tag(settings.factorKey, "factor", id + ":" + factor.generation),
          data: factor.sealed,
        });
        const step = await matchStep(
          secret,
          parsed.data.code,
          await counter(tx),
        );
        if (step <= factor.last_step) deny();
        const consumed =
          await tx.$executeRaw`DELETE FROM auth_admin_challenge WHERE digest=${key} AND expires_at>clock_timestamp()`;
        const advanced =
          await tx.$executeRaw`UPDATE auth_admin_factor SET last_step=${step} WHERE generation=${factor.generation}::uuid AND last_step<${step}`;
        if (consumed !== 1 || advanced !== 1) deny();
        const token = randomBytes(32).toString("hex");
        const signature = await makeSignature(token, settings.secret);
        await tx.$executeRaw`INSERT INTO ba_admin_session(id,user_id,token,expires_at,updated_at,factor_generation)
       VALUES(${randomUUID()},${id}::uuid,${token},clock_timestamp()+interval '30 minutes',clock_timestamp(),${factor.generation}::uuid)`;
        await audit(tx, id, "ADMIN_MFA_LOGIN");
        return (
          "__Secure-build-control-admin.session_token=" +
          encodeURIComponent(token + "." + signature) +
          attributes
        );
      });
    },
  };
}
