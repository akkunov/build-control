import { readCounts, writeCount } from "./counts.js";
import { inventorySnapshot } from "../inventory/read.js";
import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  storageCommand,
  storagePage,
  storageQuery,
  storageReceipt,
} from "@build-control/contracts/access";
import {
  memberships,
  lockActors,
  projectDirector,
  type Identity,
} from "../access/service.js";
import {
  executeCommand,
  checkVersion,
  CommandError,
} from "../../common/command.js";

function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function denied(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function missing(): never {
  throw new CommandError(404, "TARGET_UNAVAILABLE");
}
function blocked(): never {
  throw new CommandError(409, "NODE_IN_USE");
}

// Access follows the current assignment, including after a revocation.
function scoped(member: string, role?: string) {
  return Prisma.sql`EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=l.tenant_id
AND a.membership_id=${member}::uuid AND a.active AND (${role ?? null}::text IS NULL OR a.role::text=${role ?? null}::text) AND
((l.brigade_id IS NULL AND a.role='WH' AND a.kind='warehouse' AND a.resource_id=l.warehouse_id)
OR (l.brigade_id IS NOT NULL AND a.role='BRG' AND a.kind='crew' AND a.resource_id=l.brigade_id)))`;
}
export async function readStorage(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const parsed = storageQuery.safeParse(input);
  if (!parsed.success) invalid();
  const t = parsed.data.tenantId;
  return db.$transaction(
    async (tx) => {
      const role = parsed.data.viewRole,
        roles = (await memberships(tx, identity, t)).filter(
          (m) => !role || role === m.role,
        ),
        director = roles.some((r) => r.role === "DIR"),
        membershipId = roles[0]?.id;
      if (!membershipId) denied();
      if (parsed.data.countDetails && role !== "WH" && role !== "DIR") denied();
      if (
        parsed.data.countProbe &&
        (!parsed.data.countDetails || role !== "WH")
      )
        denied();
      if (!director && !roles.some((r) => r.role === "BRG" || r.role === "WH"))
        denied();
      const allowed = director ? Prisma.sql`TRUE` : scoped(membershipId, role);
      const projects = director
        ? await tx.$queryRaw`SELECT id,name FROM project WHERE tenant_id=${t}::uuid AND status='ACTIVE' ORDER BY name,id`
        : [];
      const people = director
        ? await tx.$queryRaw`SELECT m.id,u.display_name AS name,r.role::text AS role FROM iam_membership m JOIN iam_user u ON u.id=m.user_id JOIN iam_membership_role r ON r.tenant_id=m.tenant_id AND r.membership_id=m.id WHERE m.tenant_id=${t}::uuid AND m.is_active AND u.is_active AND r.role IN ('WH','BRG') ORDER BY name,m.id`
        : [];
      const crews = director
        ? await tx.$queryRaw`SELECT DISTINCT b.id,b.label AS name,b.leader_id AS "leaderId",a.project_id AS "projectId" FROM project_brigade b JOIN project_assignment a ON a.tenant_id=b.tenant_id AND a.brigade_id=b.id WHERE b.tenant_id=${t}::uuid ORDER BY name,b.id`
        : [];
      const warehouses =
        await tx.$queryRaw`SELECT w.id,w.name,w.project_id AS "projectId",p.name AS "projectName",u.display_name AS manager
FROM storage_warehouse w LEFT JOIN project p ON p.tenant_id=w.tenant_id AND p.id=w.project_id
JOIN iam_membership m ON m.tenant_id=w.tenant_id AND m.id=w.manager_id JOIN iam_user u ON u.id=m.user_id
WHERE w.tenant_id=${t}::uuid AND (${director} OR EXISTS(SELECT 1 FROM stock_location l WHERE l.tenant_id=w.tenant_id AND l.warehouse_id=w.id AND ${allowed}) OR EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=w.tenant_id AND a.resource_id=w.id AND a.kind='warehouse' AND a.active AND a.role='WH' AND a.membership_id=${membershipId}::uuid)) ORDER BY w.name,w.id`;
      // The blind counting sheet never receives the general balance snapshot.
      if (role === "WH" && parsed.data.countDetails) {
        return storagePage.parse({
          ...(await readCounts(
            tx,
            t,
            identity.actorId,
            membershipId,
            false,
            true,
            true,
            parsed.data.countProbe,
          )),
          director,
          membershipId,
          warehouses,
          projects,
          people,
          crews,
          balances: [],
          movements: [],
          locations: [],
          history: [],
        });
      }
      const locations =
        await tx.$queryRaw`SELECT l.id,l.version,l.warehouse_id AS "warehouseId",l.kind AS type,l.name,l.active,l.holder_id AS "holderId",u.display_name AS holder,l.successor_id AS "successorId",s.display_name AS successor,l.document,
l.reason,ARRAY(SELECT DISTINCT b.kind FROM storage_blocker b WHERE b.tenant_id=l.tenant_id AND b.location_id=l.id) AS blockers,
ARRAY(SELECT a.membership_id FROM access_assignment a WHERE ${director} AND a.tenant_id=l.tenant_id AND a.active AND a.membership_id<>l.holder_id AND ((l.brigade_id IS NULL AND a.kind='warehouse' AND a.role='WH' AND a.resource_id=l.warehouse_id) OR (a.kind='crew' AND a.role='BRG' AND a.resource_id=l.brigade_id))) AS candidates
FROM stock_location l JOIN iam_membership m ON m.tenant_id=l.tenant_id AND m.id=l.holder_id JOIN iam_user u ON u.id=m.user_id
LEFT JOIN iam_membership n ON n.tenant_id=l.tenant_id AND n.id=l.successor_id LEFT JOIN iam_user s ON s.id=n.user_id
WHERE l.tenant_id=${t}::uuid AND ${allowed} ORDER BY l.active DESC,l.name,l.id`;
      const history =
        await tx.$queryRaw`SELECT e.target_id AS "targetId",e.version,e.kind,u.display_name AS holder,s.display_name AS successor,e.document,e.reason,to_char(e.occurred_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI') AS at
FROM storage_event e JOIN stock_location l ON l.tenant_id=e.tenant_id AND l.id=e.target_id
JOIN iam_membership m ON m.tenant_id=e.tenant_id AND m.id=e.holder_id JOIN iam_user u ON u.id=m.user_id
LEFT JOIN iam_membership n ON n.tenant_id=e.tenant_id AND n.id=e.successor_id LEFT JOIN iam_user s ON s.id=n.user_id
WHERE e.tenant_id=${t}::uuid AND ${allowed} ORDER BY e.version DESC`;
      // The warehouse picker exposes no administrative catalog controls.
      const catalog =
        role === "WH"
          ? await tx.$queryRaw`SELECT m.id,m.name,m.unit_id AS "unitId",u.symbol AS unit,u.scale,c.name AS category,
 m.tracking_mode='INDIVIDUAL' AS individual,m.usage_type='RETURNABLE' AS returnable,m.active
 FROM catalog_material m JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 JOIN catalog_category c ON c.tenant_id=m.tenant_id AND c.id=m.category_id
 WHERE m.tenant_id=${t}::uuid AND EXISTS(SELECT 1 FROM access_assignment a JOIN storage_warehouse w ON w.tenant_id=a.tenant_id AND w.id=a.resource_id
 WHERE a.tenant_id=m.tenant_id AND a.kind='warehouse' AND a.role='WH' AND a.active AND a.membership_id=${membershipId}::uuid) ORDER BY m.name,m.id`
          : undefined;
      return storagePage.parse({
        ...(catalog ? { catalog } : {}),
        ...(await readCounts(
          tx,
          t,
          identity.actorId,
          membershipId,
          director,
          roles.some((m) => m.role === "WH"),
          parsed.data.countDetails,
        )),
        ...(await inventorySnapshot(tx, t, allowed)),
        director,
        membershipId,
        projects,
        people,
        crews,
        warehouses,
        locations,
        history,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}

type Location = {
  version: number;
  active: boolean;
  holder_id: string;
  successor_id: string | null;
  document: string | null;
  reason: string | null;
  brigade_id: string | null;
  warehouse_id: string;
};
export async function writeStorage(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = storageCommand.safeParse(input);
  if (!parsed.success) invalid();
  const c = parsed.data;
  if (
    c.kind === "PLAN_COUNT" ||
    c.kind === "START_COUNT" ||
    c.kind === "LOCK_ZONE" ||
    c.kind === "COUNT_ZONE" ||
    c.kind === "INTERRUPT_ZONE" ||
    c.kind === "ABORT_COUNT" ||
    c.kind === "CONFIRM_COUNT"
  )
    return writeCount(db, identity, c, correlationId);
  const t = c.tenantId,
    id = "id" in c ? c.id : randomUUID();
  let receiver = "";
  return executeCommand(db, {
    tenantId: t,
    actorId: identity.actorId,
    scopeId: id,
    correlationId,
    operation: "storage.write",
    commandKey: c.commandKey,
    payload: c,
    parseResult: (v) => storageReceipt.parse(v),
    authorize: async (tx) => {
      if (c.kind !== "ACCEPT") {
        await projectDirector(
          tx,
          identity,
          t,
          "holderId" in c ? c.holderId : null,
        );
        return "DIR";
      }
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [identity.actorId]);
      receiver = (await memberships(tx, identity, t))[0]!.id;
      const [row] = await tx.$queryRaw<
        { brigade_id: string | null }[]
      >`SELECT l.brigade_id FROM stock_location l WHERE l.tenant_id=${t}::uuid AND l.id=${id}::uuid AND (l.successor_id=${receiver}::uuid OR l.holder_id=${receiver}::uuid) AND ${scoped(receiver)}`;
      if (!row) denied();
      return row.brigade_id ? "BRG" : "WH";
    },
    apply: async (tx) => {
      let version = 1,
        holder: string,
        successor: string | null = null,
        document: string | null = null,
        reason: string | null = null;
      async function member(mid: string, role: "WH" | "BRG") {
        const [m] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT m.id FROM iam_membership m JOIN iam_user u ON u.id=m.user_id JOIN iam_membership_role r ON r.tenant_id=m.tenant_id AND r.membership_id=m.id WHERE m.tenant_id=${t}::uuid AND m.id=${mid}::uuid AND m.is_active AND u.is_active AND r.role::text=${role}`;
        if (!m) missing();
      }
      if (c.kind === "WAREHOUSE") {
        holder = c.holderId;
        await member(holder, "WH");
        if (
          c.projectId &&
          !(
            await tx.$queryRaw<
              unknown[]
            >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${c.projectId}::uuid AND status='ACTIVE'`
          ).length
        )
          missing();
        if (
          (
            await tx.$queryRaw<
              unknown[]
            >`SELECT id FROM storage_warehouse WHERE tenant_id=${t}::uuid AND project_id IS NOT DISTINCT FROM ${c.projectId}::uuid AND lower(btrim(name))=lower(btrim(${c.name}))`
          ).length
        )
          invalid();
        if (
          (await tx.$executeRaw`INSERT INTO storage_warehouse(tenant_id,id,name,project_id,manager_id) VALUES(${t}::uuid,${id}::uuid,${c.name},${c.projectId}::uuid,${holder}::uuid) ON CONFLICT DO NOTHING`) ===
          0
        )
          invalid();
      } else if (c.kind === "LOCATION") {
        const [w] = await tx.$queryRaw<
          { project_id: string | null }[]
        >`SELECT project_id FROM storage_warehouse WHERE tenant_id=${t}::uuid AND id=${c.warehouseId}::uuid`;
        if (!w) missing();
        holder = c.holderId;
        if ((c.type === "BRIGADE") !== Boolean(c.brigadeId)) invalid();
        await member(holder, c.brigadeId ? "BRG" : "WH");
        if (
          c.brigadeId &&
          !(
            await tx.$queryRaw<
              unknown[]
            >`SELECT b.id FROM project_brigade b JOIN project_assignment a ON a.tenant_id=b.tenant_id AND a.brigade_id=b.id JOIN access_assignment s ON s.tenant_id=b.tenant_id AND s.kind='crew' AND s.resource_id=b.id AND s.active AND s.role='BRG' AND s.membership_id=b.leader_id WHERE b.tenant_id=${t}::uuid AND b.id=${c.brigadeId}::uuid AND b.leader_id=${holder}::uuid AND a.project_id=${w.project_id}::uuid`
          ).length
        )
          missing();
        if (
          (await tx.$executeRaw`INSERT INTO stock_location(tenant_id,id,warehouse_id,project_id,name,kind,brigade_id,holder_id) VALUES(${t}::uuid,${id}::uuid,${c.warehouseId}::uuid,${w.project_id}::uuid,${c.name},${c.type},${c.brigadeId}::uuid,${holder}::uuid) ON CONFLICT DO NOTHING`) ===
          0
        ) {
          if (
            c.brigadeId &&
            (
              await tx.$queryRaw<
                { id: string }[]
              >`SELECT id FROM stock_location WHERE tenant_id=${t}::uuid AND project_id=${w.project_id}::uuid AND brigade_id=${c.brigadeId}::uuid`
            ).length
          )
            blocked();
          invalid();
        }
      } else {
        const [l] = await tx.$queryRaw<
          Location[]
        >`SELECT version,active,holder_id,successor_id,document,reason,brigade_id,warehouse_id FROM stock_location WHERE tenant_id=${t}::uuid AND id=${id}::uuid FOR UPDATE`;
        if (!l) missing();
        checkVersion(l.version, c.expectedVersion);
        version = l.version + 1;
        if (!l.active) invalid();
        const [count] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM count_zone WHERE tenant_id=${t}::uuid AND location_id=${id}::uuid AND (step='LOCK_ZONE' OR ${c.kind === "CLOSE"})`;
        if (count) blocked();
        holder = l.holder_id;
        successor = l.successor_id;
        document = l.document;
        reason = l.reason;
        if (
          (
            await tx.$queryRaw<
              unknown[]
            >`SELECT 1 FROM storage_blocker WHERE tenant_id=${t}::uuid AND location_id=${id}::uuid AND kind='TRANSFER'`
          ).length
        )
          blocked();
        if (c.kind === "PROPOSE") {
          if (successor || holder === c.holderId) invalid();
          await member(c.holderId, l.brigade_id ? "BRG" : "WH");
          if (
            !(
              await tx.$queryRaw<
                unknown[]
              >`SELECT id FROM stock_location l WHERE l.tenant_id=${t}::uuid AND l.id=${id}::uuid AND ${scoped(c.holderId)}`
            ).length
          )
            missing();
          successor = c.holderId;
          document = c.document;
          reason = c.reason;
        } else if (c.kind === "CLOSE") {
          if (
            successor ||
            l.brigade_id ||
            (
              await tx.$queryRaw<
                unknown[]
              >`SELECT 1 FROM storage_blocker WHERE tenant_id=${t}::uuid AND location_id=${id}::uuid`
            ).length
          )
            blocked();
        } else {
          if (!successor) invalid();
          if (c.kind === "ACCEPT" && successor !== receiver) denied();
        }
        await tx.$executeRaw`UPDATE stock_location SET version=${version},active=${c.kind !== "CLOSE"},holder_id=${c.kind === "ACCEPT" ? receiver : holder}::uuid,successor_id=${c.kind === "PROPOSE" ? successor : null}::uuid,reason=${c.kind === "PROPOSE" ? reason : null},document=${c.kind === "PROPOSE" ? document : null} WHERE tenant_id=${t}::uuid AND id=${id}::uuid`;
      }
      const factId = randomUUID();
      await tx.$executeRaw`INSERT INTO storage_event(tenant_id,id,target_id,version,kind,actor_id,holder_id,successor_id,document,reason) VALUES(${t}::uuid,${factId}::uuid,${id}::uuid,${version},${c.kind},${identity.actorId}::uuid,${holder}::uuid,${successor}::uuid,${document},${reason})`;
      return { factId, result: { id, version } };
    },
  });
}
