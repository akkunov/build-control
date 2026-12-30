import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { applicable, withinLimits, type Demand } from "./delegation.js";
import { tryIdentityLock } from "../../auth/identity-lock.js";
import {
  revision,
  decimal,
  accessPolicy,
  type Assignment,
  type Delegation,
} from "@build-control/contracts/access";
import {
  permits,
  type Role,
  type Scope,
  type Action,
  type Intent,
  type AccessFacts,
} from "./matrix.js";
import { z } from "zod";

import { randomUUID } from "node:crypto";
import {
  executeCommand,
  checkVersion,
  CommandError as AccessError,
} from "../../common/command.js";
export { AccessError };
export type Identity = { actorId: string; sessionId: string };
type Tx = Prisma.TransactionClient;
const policyList = z.array(accessPolicy);
export async function memberships(tx: Tx, id: Identity, tenant: string) {
  const result = await tx.$queryRaw<{ id: string; role: Role }[]>`
    SELECT m.id,r.role FROM iam_membership m
    JOIN iam_organization o ON o.id=m.tenant_id AND o.is_active
    JOIN iam_user u ON u.id=m.user_id AND u.is_active
    JOIN ba_user b ON b.id=u.id AND b.email_verified
    JOIN ba_session s ON s.user_id=b.id AND s.id=${id.sessionId} AND s.expires_at>clock_timestamp()
    JOIN iam_membership_role r ON (r.tenant_id,r.membership_id)=(m.tenant_id,m.id)
    WHERE m.user_id=${id.actorId}::uuid AND m.tenant_id=${tenant}::uuid AND m.is_active`;
  if (!result.length) throw new AccessError(403, "FORBIDDEN");
  return result;
}
export async function lockActors(tx: Tx, actorIds: string[]) {
  const profiles = await tx.authUser.findMany({
    where: { id: { in: actorIds } },
    select: { email: true },
    orderBy: { email: "asc" },
  });
  for (const { email } of profiles)
    if (!(await tryIdentityLock(tx, email)))
      throw new AccessError(409, "IDENTITY_BUSY");
}
async function director(tx: Tx, id: Identity, tenant: string) {
  if (!(await memberships(tx, id, tenant)).some((r) => r.role === "DIR"))
    throw new AccessError(403, "FORBIDDEN");
}
export async function projectViewer(tx: Tx, id: Identity, tenant: string) {
  const roles = await memberships(tx, id, tenant);
  return {
    membershipId: roles[0]!.id,
    director: roles.some((r) => r.role === "DIR"),
  };
}
export async function projectDirector(
  tx: Tx,
  id: Identity,
  tenant: string,
  target: string | null,
) {
  await director(tx, id, tenant);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${tenant}::uuid::text,67812))`;
  const member = target
    ? await tx.membership.findFirst({
        where: { tenantId: tenant, id: target },
        select: { userId: true },
      })
    : null;
  await lockActors(tx, member ? [id.actorId, member.userId] : [id.actorId]);
  const dir = (await memberships(tx, id, tenant)).find((r) => r.role === "DIR");
  if (!dir) throw new AccessError(403, "FORBIDDEN");
  return {
    membershipId: dir.id,
    tenantId: tenant,
    active: true,
    roles: ["DIR"],
  };
}
export async function directory(
  db: PrismaClient,
  id: Identity,
  tenant: string,
  page = 0,
) {
  return db.$transaction(
    async (tx) => {
      await director(tx, id, tenant);
      const offset = 50 * page;
      const members = await tx.$queryRaw<
        { id: string; label: string; role: Role; active: boolean }[]
      >`
      SELECT m.id,u.display_name AS label,r.role,(m.is_active AND u.is_active) AS active FROM iam_membership m JOIN iam_user u ON m.user_id=u.id
      JOIN iam_membership_role r ON (r.tenant_id,r.membership_id)=(m.tenant_id,m.id)
      WHERE m.tenant_id=${tenant}::uuid ORDER BY u.display_name,m.id,r.role LIMIT 51 OFFSET ${offset}`;
      const resources = await tx.$queryRaw<
        ScopeRow[]
      >`SELECT kind,id,label FROM access_resource WHERE tenant_id=${tenant}::uuid ORDER BY kind,label,id LIMIT 51 OFFSET ${offset}`;
      const assignments = await tx.$queryRaw<
        AssignmentRow[]
      >`SELECT membership_id AS "membershipId",role,kind,resource_id AS "resourceId",active,version,generation,policies FROM access_assignment WHERE tenant_id=${tenant}::uuid ORDER BY membership_id,role,kind,resource_id LIMIT 51 OFFSET ${offset}`;
      const history = await tx.$queryRaw<
        {
          membershipId: string;
          role: Role;
          resourceId: string;
          version: number;
          active: boolean;
          reason: string;
          policies: Assignment["policies"];
          at: Date;
        }[]
      >`SELECT membership_id AS "membershipId",role,resource_id AS "resourceId",version,(payload->>'active')::boolean AS active,payload->>'reason' AS reason,payload->'policies' AS policies,occurred_at AS at FROM access_event WHERE tenant_id=${tenant}::uuid ORDER BY occurred_at DESC,id DESC LIMIT 51 OFFSET ${offset}`;
      return {
        nextPage: [members, resources, assignments, history].some(
          (rows) => rows.length > 50,
        )
          ? page + 1
          : null,
        members: members.slice(0, 50),
        resources: resources.slice(0, 50),
        assignments: assignments.slice(0, 50),
        history: history
          .slice(0, 50)
          .map((row) => ({ ...row, at: row.at.toISOString() })),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
// Filter before ordering and limiting. An inaccessible detail and an absent one
// have the same response. Downstream files/exports must resolve their own parent.
export async function scopedResources(
  db: PrismaClient,
  id: Identity,
  tenant: string,
  kind: Scope["kind"],
  resourceId?: string,
  after?: string,
) {
  return db.$transaction(
    async (tx) => {
      const roles = await memberships(tx, id, tenant);
      const rows = await tx.$queryRaw<
        ScopeRow[]
      >`SELECT s.kind,s.id,s.label FROM access_resource s
      WHERE s.tenant_id=${tenant}::uuid AND s.kind=${kind}
      AND (${resourceId ?? null}::uuid IS NULL OR s.id=${resourceId ?? null}::uuid)
      AND (${after ?? null}::uuid IS NULL OR s.id>${after ?? null}::uuid)
      AND (${roles.some((r) => r.role === "DIR")} OR EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=s.tenant_id AND a.kind=s.kind AND a.resource_id=s.id AND a.membership_id=${roles[0]!.id}::uuid AND a.active)
        OR (s.kind='project' AND EXISTS (SELECT 1 FROM project_foreman f WHERE f.tenant_id=s.tenant_id AND f.project_id=s.id AND f.membership_id=${roles[0]!.id}::uuid)))
      ORDER BY s.id LIMIT 51`;
      if (resourceId && !rows.length)
        throw new AccessError(404, "TARGET_UNAVAILABLE");
      return {
        resources: rows.slice(0, 50),
        next: rows.length > 50 ? rows[49]!.id : null,
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
type ScopeRow = { kind: Scope["kind"]; id: string; label: string };
type AssignmentRow = Pick<
  Assignment,
  "membershipId" | "role" | "kind" | "resourceId" | "active" | "policies"
> & { version: number; generation: string };

export async function changeAssignment(
  db: PrismaClient,
  id: Identity,
  data: Assignment,
  correlationId: string = randomUUID(),
) {
  return executeCommand(db, {
    ...data,
    actorId: id.actorId,
    scopeId: data.resourceId,
    operation: "access.assignment",
    correlationId,
    payload: data,
    parseResult: (value) => revision.parse(value),
    authorize: async (tx) => {
      await director(tx, id, data.tenantId);
      // Recheck after locking because IAM may change while waiting for another writer.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${data.tenantId}::uuid::text,67812))`;
      const membership = await tx.membership.findFirst({
        where: { tenantId: data.tenantId, id: data.membershipId },
        select: { userId: true },
      });
      await lockActors(
        tx,
        membership ? [id.actorId, membership.userId] : [id.actorId],
      );
      await director(tx, id, data.tenantId);
      const target = await tx.membershipRole.findFirst({
        where: {
          tenantId: data.tenantId,
          membershipId: data.membershipId,
          role: data.role,
          membership: { isActive: true, user: { isActive: true } },
        },
      });
      const resource = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM access_resource WHERE tenant_id=${data.tenantId}::uuid AND kind=${data.kind} AND id=${data.resourceId}::uuid`;
      if (!target || !resource.length)
        throw new AccessError(404, "TARGET_UNAVAILABLE");
      return "DIR";
    },
    apply: async (tx) => {
      const payload = JSON.stringify(data);
      const selector = Prisma.sql`tenant_id=${data.tenantId}::uuid AND membership_id=${data.membershipId}::uuid AND role=${data.role}::"IamRole" AND kind=${data.kind} AND resource_id=${data.resourceId}::uuid`;
      const current = await tx.$queryRaw<
        { version: number; generation: string }[]
      >`SELECT version,generation FROM access_assignment WHERE ${selector} FOR UPDATE`;
      checkVersion(current[0]?.version ?? 0, data.expectedVersion);
      if ((current[0]?.generation ?? null) !== data.generation)
        throw new AccessError(409, "VERSION_CONFLICT");
      if (!data.active && !current.length)
        throw new AccessError(404, "TARGET_UNAVAILABLE");
      const [next] = await tx.$queryRaw<
        { version: number; generation: string }[]
      >`INSERT INTO access_assignment(tenant_id,membership_id,role,kind,resource_id,active,version,policies)
      VALUES(${data.tenantId}::uuid,${data.membershipId}::uuid,${data.role}::"IamRole",${data.kind},${data.resourceId}::uuid,${data.active},1,${JSON.stringify(data.policies)}::jsonb)
      ON CONFLICT(tenant_id,membership_id,role,kind,resource_id) DO UPDATE SET active=EXCLUDED.active,version=access_assignment.version+1,policies=EXCLUDED.policies RETURNING version,generation`;
      if (!next) throw new Error("Missing assignment version");
      const [fact] = await tx.$queryRaw<
        { id: string }[]
      >`INSERT INTO access_event(tenant_id,actor_id,command_key,membership_id,role,kind,resource_id,generation,version,payload) VALUES
      (${data.tenantId}::uuid,${id.actorId}::uuid,${data.commandKey}::uuid,${data.membershipId}::uuid,${data.role}::"IamRole",${data.kind},${data.resourceId}::uuid,${next.generation}::uuid,${next.version},${payload}::jsonb) RETURNING id`;
      if (!fact) throw new Error("Missing assignment fact");
      return { factId: fact.id, result: next };
    },
  });
}

// Called by resource owners inside their command transaction. The caller loads
// scope, demand, conflict parties and baseline from its own persisted aggregate.
async function evaluate(
  tx: Tx,
  id: Identity,
  action: Action,
  intent: Intent,
  facts: Omit<AccessFacts, "policyAllows">,
  demand?: Demand,
  replayId?: string,
  requireDelegation = false,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${facts.tenantId}::uuid::text,67812))`;
  await lockActors(tx, [id.actorId]);
  const roles = await memberships(tx, id, facts.tenantId);
  const active = await tx.$queryRaw<
    AssignmentRow[]
  >`SELECT role,kind,resource_id AS "resourceId",policies,generation,version FROM access_assignment WHERE tenant_id=${facts.tenantId}::uuid AND membership_id=${roles[0]!.id}::uuid AND active
    UNION ALL SELECT role,'project',project_id,'[]'::jsonb,generation,1 FROM project_foreman
    WHERE tenant_id=${facts.tenantId}::uuid AND membership_id=${roles[0]!.id}::uuid`;
  const [clock] = await tx.$queryRaw<
    { now: Date }[]
  >`SELECT clock_timestamp() AS now`;
  if (!clock || (demand && demand.action !== action))
    throw new AccessError(403, "FORBIDDEN");
  const allowed = new Map<AssignmentRow, boolean>();
  for (const assignment of active.filter((a) =>
    facts.scopes.some((s) => s.id === a.resourceId && s.kind === a.kind),
  )) {
    let valid = false;
    for (const policy of policyList.parse(assignment.policies)) {
      if (policy.subject === "scope") {
        if (
          policy.action !== action ||
          clock.now.getTime() < Date.parse(policy.from) ||
          clock.now.getTime() >= Date.parse(policy.until)
        )
          continue;
        if (policy.effect === "deny")
          throw new AccessError(403, "POLICY_DENIED");
        if (!demand) valid = true;
      } else if (demand && applicable(policy, demand, clock.now)) {
        if (!(await available(tx, facts.tenantId, policy, demand, replayId)))
          throw new AccessError(403, "POLICY_DENIED");
        valid = true;
      }
    }
    allowed.set(assignment, valid);
  }
  for (const { role } of roles) {
    const grants = active.filter((a) => a.role === role);
    const policyAllows =
      facts.scopes.length > 0 &&
      facts.scopes.every((s) =>
        grants.some(
          (a) => a.kind === s.kind && a.resourceId === s.id && allowed.get(a),
        ),
      );
    if (requireDelegation && (role !== "ENG" || !policyAllows)) continue;
    if (
      permits(
        {
          tenantId: facts.tenantId,
          actorId: id.actorId,
          role,
          scopes: grants.map((a) => ({
            tenantId: facts.tenantId,
            kind: a.kind,
            id: a.resourceId,
          })),
        },
        action,
        intent,
        { ...facts, policyAllows },
      )
    ) {
      const versions = [...allowed.keys()]
        .map((a) => ({ generation: a.generation, version: a.version }))
        .sort((a, b) => a.generation.localeCompare(b.generation));
      return { role, versions, checkedAt: clock.now };
    }
  }
  throw new AccessError(403, "FORBIDDEN");
}
async function available(
  tx: Tx,
  tenant: string,
  p: Delegation,
  d: Demand,
  replayId?: string,
) {
  return withinLimits(
    p,
    d,
    await committedQuantity(tx, tenant, p, d, replayId),
  );
}
export async function committedQuantity(
  tx: Tx,
  tenant: string,
  p: Delegation,
  d: Demand,
  replayId?: string,
) {
  const [used] = await tx.$queryRaw<
    { quantity: string }[]
  >`SELECT COALESCE(sum(quantity),0)::text AS quantity FROM access_commitment WHERE tenant_id=${tenant}::uuid AND basis=${d.basis}::uuid AND ${p.subject === "category" ? Prisma.sql`category` : Prisma.sql`material`}=${p.material}::uuid AND operation_id IS DISTINCT FROM ${replayId ?? null}::uuid AND unit=${d.unit} AND action=${d.action} AND occurred_at>=${p.periodStart}::timestamptz AND occurred_at<${p.periodEnd}::timestamptz`;
  if (!used) throw new AccessError(403, "FORBIDDEN");
  return used.quantity;
}
type Facts = Omit<AccessFacts, "policyAllows">;
export async function authorizeRole(
  tx: Tx,
  id: Identity,
  action: Action,
  intent: Intent,
  facts: Facts,
) {
  return (await evaluate(tx, id, action, intent, facts)).role;
}
export async function authorize(
  tx: Tx,
  id: Identity,
  action: Action,
  intent: Intent,
  facts: Facts,
  demand?: Demand,
) {
  return (await evaluate(tx, id, action, intent, facts, demand)).versions;
}
// Ordinary supply decisions require a live quantitative grant even for an ENG.
export async function commitDemand(
  tx: Tx,
  id: Identity,
  facts: Facts,
  demand: Demand,
  operationId: string,
) {
  const { versions } = await evaluate(
    tx,
    id,
    "approveDemand",
    "execute",
    facts,
    demand,
    operationId,
    true,
  );
  await reserveAuthority(tx, id, facts, demand, operationId, versions);
}
export async function reserveAuthority(
  tx: Tx,
  id: Identity,
  facts: Facts,
  demand: Demand,
  operationId: string,
  expected: readonly { generation: string; version: number }[],
) {
  if (
    !decimal.safeParse(demand.quantity).success ||
    !decimal.safeParse(demand.baseline).success ||
    !/[1-9]/.test(demand.quantity)
  )
    throw new AccessError(422, "INVALID_QUANTITY");
  const { versions, checkedAt } = await evaluate(
    tx,
    id,
    demand.action,
    "execute",
    facts,
    demand,
    operationId,
  );
  const ordered = [...expected].sort((a, b) =>
    a.generation.localeCompare(b.generation),
  );
  if (
    versions.length !== ordered.length ||
    versions.some(
      (v, i) =>
        v.version !== ordered[i]?.version ||
        v.generation !== ordered[i]?.generation,
    )
  )
    throw new AccessError(409, "VERSION_CONFLICT");
  const command = JSON.stringify({
    demand,
    scopes: facts.scopes.map((s) => s.kind + ":" + s.id).sort(),
    expected: ordered,
  });
  const [prior] = await tx.$queryRaw<
    { same: boolean }[]
  >`SELECT actor_id=${id.actorId}::uuid AND command=${command}::jsonb AS same FROM access_commitment WHERE tenant_id=${facts.tenantId}::uuid AND operation_id=${operationId}::uuid`;
  if (prior) {
    if (!prior.same) throw new AccessError(409, "KEY_CONFLICT");
    return "REPLAY";
  }
  await tx.$executeRaw`INSERT INTO access_commitment(tenant_id,actor_id,operation_id,action,basis,material,category,unit,quantity,command,policies,occurred_at) VALUES(${facts.tenantId}::uuid,${id.actorId}::uuid,${operationId}::uuid,${demand.action},${demand.basis}::uuid,${demand.material}::uuid,${demand.category ?? null}::uuid,${demand.unit},${demand.quantity}::numeric,${command}::jsonb,${JSON.stringify(versions)}::jsonb,${checkedAt})`;
  return "RESERVED";
}
