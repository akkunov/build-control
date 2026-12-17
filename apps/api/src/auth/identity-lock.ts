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
