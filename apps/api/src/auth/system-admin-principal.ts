import { z } from "zod";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";

export async function resolveSystemAdmin(
  db: PrismaClient | Prisma.TransactionClient,
  userId: string,
) {
  if (!z.uuid().safeParse(userId).success) return null;
  return db.systemAdmin.findFirst({
    where: {
      userId,
      isActive: true,
      user: {
        isActive: true,
        authProfile: { is: { emailVerified: true } },
        memberships: { none: {} },
      },
    },
    select: { userId: true },
  });
}
