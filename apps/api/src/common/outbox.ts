import type { PrismaClient } from "../generated/prisma/client.js";

type Delivery = {
  eventId: string;
  tenantId: string;
  operation: string;
  factId: string;
  version: number;
};

// The handler must deduplicate its effect by eventId, including after a crash
// between delivery and acknowledgement. No connection is held while it runs.
export async function deliverNext(
  db: PrismaClient,
  operation: string,
  deliver: (event: Delivery) => Promise<void>,
) {
  const [claimed] = await db.$queryRaw<(Delivery & { token: string })[]>`
    WITH candidate AS (
      SELECT q.event_id FROM command_outbox q JOIN command_audit a ON a.id=q.event_id
      WHERE a.operation=${operation} AND q.delivered_at IS NULL AND q.available_at <= clock_timestamp()
      ORDER BY q.available_at,q.event_id LIMIT 1 FOR UPDATE OF q SKIP LOCKED
    ), claim AS (
      UPDATE command_outbox q SET attempts=attempts+1,lease_token=gen_random_uuid(),
        available_at=clock_timestamp()+interval '30 seconds'
      FROM candidate WHERE q.event_id=candidate.event_id RETURNING q.event_id,q.lease_token)
    SELECT a.id AS "eventId",a.tenant_id AS "tenantId",a.operation,a.fact_id AS "factId",a.version,c.lease_token AS token
    FROM claim c JOIN command_audit a ON a.id=c.event_id`;
  if (!claimed) return "empty";
  const { token, ...event } = claimed;
  await deliver(event);
  const acknowledged = await db.$executeRaw`
    UPDATE command_outbox SET delivered_at=clock_timestamp(),lease_token=NULL
    WHERE event_id=${event.eventId}::uuid AND lease_token=${token}::uuid AND delivered_at IS NULL`;
  return acknowledged === 1 ? "delivered" : "lease_lost";
}
