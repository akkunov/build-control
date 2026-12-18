import type { PrismaClient } from "../generated/prisma/client.js";

const activeMembership = {
  isActive: true,
  organization: { isActive: true },
  roles: { some: {} },
} as const;

// Call only with a user ID from a validated server-side auth session.
// Returned memberships are candidates, never a business-object grant.
export async function resolveIamPrincipal(db: PrismaClient, userId: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      userId,
    )
  ) {
    return null;
  }
  const profile = await db.authUser.findFirst({
    where: {
      id: userId,
      emailVerified: true,
      iamUser: {
        isActive: true,
        memberships: { some: activeMembership },
      },
    },
    select: {
      iamUser: {
        select: {
          id: true,
          displayName: true,
          memberships: {
            where: activeMembership,
            select: {
              id: true,
              tenantId: true,
              roles: { select: { role: true } },
            },
          },
        },
      },
    },
  });
  if (!profile || profile.iamUser.memberships.length === 0) return null;
  return profile.iamUser;
}
