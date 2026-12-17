import type { Prisma } from "../generated/prisma/client.js";

// Shared nonblocking lock for normal login and identity lifecycle.
export async function tryIdentityLock(
  tx: Prisma.TransactionClient,
  canonicalEmail: string,
) {
  const rows = await tx.$queryRaw<{ locked: boolean }[]>`
    SELECT pg_try_advisory_xact_lock(
      hashtextextended(${canonicalEmail}, 172934)
    ) AS locked
  `;
  return rows[0]?.locked === true;
}

// Serialize all commands of one administrator, including logout. Separate
// namespace from the business credential lock; never wait on a busy actor.
export async function tryAdminCommandLock(
  tx: Prisma.TransactionClient,
  actorId: string,
) {
  const rows = await tx.$queryRaw<{ locked: boolean }[]>`
    SELECT pg_try_advisory_xact_lock(
      hashtextextended(${actorId}, 172935)
    ) AS locked
  `;
  return rows[0]?.locked === true;
}
