import type { PrismaClient } from "../generated/prisma/client.js";
import { hashSecret, pkceChallenge, randomSecret } from "./secrets.js";

const LOGIN_MS = 5 * 60 * 1000;
const IDLE_MS = 30 * 60 * 1000;
const SESSION_MS = 8 * 60 * 60 * 1000;

function digest(secret: string) {
  const hash = hashSecret(secret);
  if (!hash) throw new Error("Invalid generated secret");
  return hash;
}

const activeMembership = {
  isActive: true,
  organization: { isActive: true },
  roles: { some: {} },
} as const;

// Server-only persistence. Do not expose these methods as HTTP endpoints.
// The caller must validate the OIDC response before issuing a session.
export function createSessionStore(
  db: PrismaClient,
  clock: () => Date = () => new Date(),
) {
  return {
    async beginLogin() {
      const state = randomSecret();
      const binding = randomSecret();
      const nonce = randomSecret();
      const verifier = randomSecret();
      await db.authLoginAttempt.create({
        data: {
          stateHash: digest(state),
          bindingHash: digest(binding),
          nonce,
          verifier,
          expiresAt: new Date(clock().getTime() + LOGIN_MS),
        },
      });
      return { state, binding, nonce, challenge: pkceChallenge(verifier) };
    },

    async consumeLogin(state: string, binding: string) {
      const stateHash = hashSecret(state);
      const bindingHash = hashSecret(binding);
      if (!stateHash || !bindingHash) return null;
      const where = {
        stateHash,
        bindingHash,
        expiresAt: { gt: clock() },
      };
      return db.$transaction(async (tx) => {
        const attempt = await tx.authLoginAttempt.findFirst({ where });
        if (!attempt) return null;
        const deleted = await tx.authLoginAttempt.deleteMany({ where });
        if (deleted.count !== 1) return null;
        return { nonce: attempt.nonce, verifier: attempt.verifier };
      });
    },

    async issueForVerifiedIdentity(issuer: string, subject: string) {
      const now = clock();
      const identity = await db.externalIdentity.findFirst({
        where: {
          issuer,
          subject,
          user: {
            isActive: true,
            memberships: { some: activeMembership },
          },
        },
        select: { id: true },
      });
      if (!identity) return null;
      const token = randomSecret();
      const expiresAt = new Date(now.getTime() + SESSION_MS);
      await db.authSession.create({
        data: {
          tokenHash: digest(token),
          identityId: identity.id,
          createdAt: now,
          expiresAt,
          idleExpiresAt: new Date(now.getTime() + IDLE_MS),
        },
      });
      return { token, expiresAt };
    },

    async resolve(token: string) {
      const tokenHash = hashSecret(token);
      if (!tokenHash) return null;
      const now = clock();
      const where = {
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
        idleExpiresAt: { gt: now },
        identity: {
          user: {
            isActive: true,
            memberships: { some: activeMembership },
          },
        },
      };
      const found = await db.authSession.findFirst({
        where,
        select: {
          expiresAt: true,
          identity: {
            select: {
              user: {
                select: {
                  id: true,
                  displayName: true,
                  memberships: {
                    where: activeMembership,
                    select: {
                      tenantId: true,
                      id: true,
                      roles: { select: { role: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (!found || found.identity.user.memberships.length === 0) return null;
      const idleExpiresAt = new Date(
        Math.min(found.expiresAt.getTime(), now.getTime() + IDLE_MS),
      );
      const updated = await db.authSession.updateMany({
        where,
        data: { idleExpiresAt },
      });
      return updated.count === 1 ? found.identity.user : null;
    },

    async revoke(token: string) {
      const tokenHash = hashSecret(token);
      if (!tokenHash) return;
      await db.authSession.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: clock() },
      });
    },
  };
}
