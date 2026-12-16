import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client.js";

// Internal application command. The actor and session ID must come from a
// validated server-side session, never from the request body.
export async function revokeOwnSessions(
  db: PrismaClient,
  actorId: string,
  sessionId: string,
) {
  return db.$transaction(async (tx) => {
    // The currently authenticated session must still exist at the statement
    // snapshot. An already revoked cookie cannot initiate a second command.
    // Only sessions visible to this statement are removed; new sign-ins may
    // create sessions after it commits.
    const deleted = await tx.$executeRaw`
      DELETE FROM "ba_session" AS target
      WHERE target."user_id" = ${actorId}::uuid
        AND EXISTS (
          SELECT 1 FROM "ba_session" AS actor_session
          WHERE actor_session."id" = ${sessionId}
            AND actor_session."user_id" = ${actorId}::uuid
            AND actor_session."expires_at" > CURRENT_TIMESTAMP
        )
    `;
    if (deleted === 0) return false;

    await tx.$executeRaw`
      INSERT INTO "auth_security_event" ("id", "actor_id", "kind", "session_count")
      VALUES (${randomUUID()}::uuid, ${actorId}::uuid, 'SESSIONS_REVOKED', ${deleted})
    `;
    return true;
  });
}
