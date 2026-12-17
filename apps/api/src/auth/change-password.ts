import { hashPassword, verifyPassword } from "better-auth/crypto";
import type { PrismaClient } from "../generated/prisma/client.js";
import { tryIdentityLock } from "./identity-lock.js";

type PasswordChangeResult = "CHANGED" | "DENIED" | "INVALID_CURRENT" | "BUSY";

// Actor and session are obtained exclusively from a validated business session.
export async function changeOwnPassword(
  db: PrismaClient,
  actorId: string,
  sessionId: string,
  email: string,
  currentPassword: string,
  newPassword: string,
): Promise<PasswordChangeResult> {
  return db.$transaction(async (tx) => {
    if (!(await tryIdentityLock(tx, email))) return "BUSY";
    const credential = await tx.authAccount.findFirst({
      where: {
        userId: actorId,
        accountId: actorId,
        providerId: "credential",
      },
      select: { password: true },
    });
    if (!credential?.password) return "DENIED";
    if (
      !(await verifyPassword({
        hash: credential.password,
        password: currentPassword,
      }))
    ) {
      return "INVALID_CURRENT";
    }

    const replacement = await hashPassword(newPassword);
    const result = await tx.$queryRaw<{ revoked: number }[]>`
      SELECT public.bc_replace_own_password(
        ${actorId}::uuid, ${sessionId}::text,
        ${credential.password}::text, ${replacement}::text
      ) AS revoked
    `;
    return (result[0]?.revoked ?? 0) > 0 ? "CHANGED" : "DENIED";
  });
}
