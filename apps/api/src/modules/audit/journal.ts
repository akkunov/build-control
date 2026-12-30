import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  AccessError,
  projectViewer,
  type Identity,
} from "../access/service.js";
import type { Role } from "../access/matrix.js";

type JournalEntry = {
  id: string;
  occurredAt: Date;
  operation: string;
  actor: string;
  actorRole: Role;
  membershipId: string;
  scopeId: string;
  factId: string;
  version: number;
};

export function directorJournal(
  db: PrismaClient,
  identity: Identity,
  tenant: string,
  after: string | null = null,
  limit = 25,
) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new RangeError("Invalid journal page size");
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, identity, tenant)).director)
        throw new AccessError(403, "FORBIDDEN");
      // Keep microsecond precision in PostgreSQL even when JS dates coincide.
      const cursor =
        after === null
          ? Prisma.empty
          : Prisma.sql`
        AND (a.occurred_at,a.id) < (
          SELECT occurred_at,id FROM command_audit
          WHERE tenant_id=${tenant}::uuid AND id=${after}::uuid
        )`;
      const rows = await tx.$queryRaw<JournalEntry[]>`
        SELECT a.id,a.occurred_at AS "occurredAt",a.operation,
               u.display_name AS actor,a.actor_role AS "actorRole",
               m.id AS "membershipId",a.scope_id AS "scopeId",
               a.fact_id AS "factId",a.version
        FROM command_audit a
        JOIN iam_membership m ON (m.tenant_id,m.user_id)=(a.tenant_id,a.actor_id)
        JOIN iam_user u ON u.id=m.user_id
        WHERE a.tenant_id=${tenant}::uuid ${cursor}
        ORDER BY a.occurred_at DESC,a.id DESC LIMIT ${limit + 1}`;
      const events = rows.slice(0, limit);
      return {
        events,
        next: rows.length > limit ? (events.at(-1)?.id ?? null) : null,
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
