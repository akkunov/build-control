import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  type countCommand,
  storageReceipt,
} from "@build-control/contracts/access";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  executeCommand,
  checkVersion,
  CommandError,
} from "../../common/command.js";
import { memberships, lockActors, type Identity } from "../access/service.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";
import { recordInventory, inventoryDocument } from "../inventory/ledger.js";
type Tx = Prisma.TransactionClient;
type Command = z.infer<typeof countCommand>;
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function assigned(member: string) {
  return Prisma.sql`EXISTS(SELECT 1 FROM access_assignment x WHERE x.tenant_id=s.tenant_id AND x.resource_id=s.warehouse_id AND x.active AND x.kind='warehouse' AND x.role='WH' AND x.membership_id=${member}::uuid)`;
}
// Inventory values belong to a recorded attempt, never to the blank counting sheet.
function sheet(tenant: Prisma.Sql, event: Prisma.Sql) {
  return Prisma.sql`coalesce((SELECT jsonb_agg(jsonb_build_object(
    'materialId',x.material_id,'assetId',x.asset_id,'number',a.inventory_number,'name',c.name,'unit',u.symbol,'scale',u.scale,
    'kit',a.kit,'checkedNumber',x.checked_number,'findingNote',x.finding_note,
    'reserved',CASE WHEN x.actual IS NOT NULL THEN trim_scale(x.held)::text END,
    'free',CASE WHEN x.actual IS NOT NULL THEN trim_scale(x.expected-x.held)::text END,
    'stockVersion',CASE WHEN x.actual IS NOT NULL THEN x.stock_version END,
    'caseDocument',sc.document,
    'expected',CASE WHEN x.actual IS NOT NULL THEN x.expected::text END,'actual',x.actual::text,
    'pending',CASE WHEN x.actual IS NOT NULL THEN x.pending::text END,'difference',trim_scale(x.actual-x.expected)::text)
    ORDER BY c.name,x.material_id,x.asset_id)
    FROM count_line x JOIN catalog_material c ON c.tenant_id=x.tenant_id AND c.id=x.material_id
    JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id
    LEFT JOIN equipment_asset a ON a.tenant_id=x.tenant_id AND a.material_id=x.material_id AND a.asset_id=x.asset_id
    LEFT JOIN stock_case sc ON sc.tenant_id=x.tenant_id AND sc.measurement_id=x.event_id
      AND sc.material_id=x.material_id AND sc.asset_id IS NOT DISTINCT FROM x.asset_id
    WHERE x.tenant_id=${tenant} AND x.event_id=${event}),'[]')`;
}
// Show only the local leg. The counterpart may belong to another warehouse.
// Version checks, not these display timestamps, determine whether a recount is due.
function changes() {
  return Prisma.sql`coalesce((SELECT jsonb_agg(jsonb_build_object(
    'locationId',z.location_id,'location',z.name,'material',m.name,'unit',u.symbol,
    'number',a.inventory_number,'document',d.reference,
    'at',to_char(d.posted_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI'),
    'physical',trim_scale(g.physical)::text,'held',trim_scale(g.held)::text)
    ORDER BY d.posted_at DESC,g.id,z.location_id)
    FROM count_zone z
    JOIN LATERAL (SELECT e.created_at FROM count_event e WHERE e.tenant_id=z.tenant_id
      AND e.session_id=z.session_id AND e.location_id=z.location_id AND e.kind='LOCK_ZONE'
      ORDER BY e.version LIMIT 1) first_lock ON true
    JOIN inventory_legs g ON g.tenant_id=z.tenant_id AND g.location_id=z.location_id
    JOIN inventory_fact f ON f.tenant_id=g.tenant_id AND f.id=g.id
    JOIN inventory_document d ON d.tenant_id=f.tenant_id AND d.id=f.document_id AND d.posted_at>first_lock.created_at
    JOIN catalog_material m ON m.tenant_id=g.tenant_id AND m.id=g.material_id
    JOIN catalog_measurement_unit u ON u.tenant_id=f.tenant_id AND u.id=f.unit_id
    LEFT JOIN equipment_asset a ON a.tenant_id=g.tenant_id AND a.asset_id=g.asset_id AND a.material_id=g.material_id
    WHERE z.tenant_id=s.tenant_id AND z.session_id=s.session_id AND z.stage<>'COUNTING'),'[]')`;
}
export async function readCounts(
  tx: Tx,
  t: string,
  actor: string,
  member: string,
  dir: boolean,
  wh: boolean,
  details = false,
  probe?: { warehouseId: string; commandKey: string },
) {
  if (!dir && !wh) return { counts: [], countMaterials: [] };
  const worker = Prisma.sql`(${wh} AND ${assigned(member)})`;
  const recorded = probe
    ? Prisma.sql`(SELECT a.version FROM command_audit a
    WHERE a.tenant_id=s.tenant_id AND a.actor_id=${actor}::uuid AND a.scope_id=s.warehouse_id
      AND s.warehouse_id=${probe.warehouseId}::uuid AND a.operation='storage.COUNT_ZONE'
      AND a.command_key=${probe.commandKey}::uuid)`
    : Prisma.sql`NULL`;
  const summary = details
    ? Prisma.sql`jsonb_build_object(
    'recordedVersion',${recorded},'changes',${changes()},
    'cases',coalesce((SELECT jsonb_agg(jsonb_build_object('document',c.document,'location',l.name,
      'material',m.name,'category',c.category) ORDER BY c.created_at DESC,c.id)
      FROM stock_case_state c JOIN stock_location l ON l.tenant_id=c.tenant_id AND l.id=c.location_id
      JOIN catalog_material m ON m.tenant_id=c.tenant_id AND m.id=c.material_id
      WHERE c.tenant_id=s.tenant_id AND l.warehouse_id=s.warehouse_id AND c.stage NOT IN ('RESOLVED','CLOSED')),'[]'),
    'active',EXISTS(SELECT 1 FROM storage_warehouse w LEFT JOIN project p ON p.tenant_id=w.tenant_id AND p.id=w.project_id
      WHERE w.tenant_id=s.tenant_id AND w.id=s.warehouse_id AND (w.project_id IS NULL OR p.status='ACTIVE')),
    'places',(SELECT count(*) FROM stock_location l WHERE l.tenant_id=s.tenant_id AND l.warehouse_id=s.warehouse_id AND l.active),
    'canOpen',NOT EXISTS(SELECT 1 FROM inventory_balance b JOIN stock_location l ON l.tenant_id=b.tenant_id AND l.id=b.location_id
      WHERE b.tenant_id=s.tenant_id AND l.warehouse_id=s.warehouse_id)
      AND NOT EXISTS(SELECT 1 FROM count_event e JOIN count_event a ON a.tenant_id=e.tenant_id AND a.id=e.session_id
        WHERE e.tenant_id=s.tenant_id AND e.warehouse_id=s.warehouse_id AND e.kind='CONFIRM_COUNT' AND a.mode='OPENING'),
    'unresolved',(SELECT count(*) FROM stock_case_state c JOIN stock_location l ON l.tenant_id=c.tenant_id AND l.id=c.location_id
      WHERE c.tenant_id=s.tenant_id AND l.warehouse_id=s.warehouse_id AND c.stage NOT IN ('RESOLVED','CLOSED'))
    ) AS details,`
    : Prisma.empty;
  const attempts = details
    ? Prisma.sql`,'lines',CASE WHEN e.kind='COUNT_ZONE' THEN ${sheet(Prisma.sql`e.tenant_id`, Prisma.sql`e.id`)} ELSE '[]'::jsonb END,
      'closureCurrent', CASE WHEN e.kind='CONFIRM_COUNT' THEN (
        SELECT CASE WHEN EXISTS(SELECT 1 FROM count_event later WHERE later.tenant_id=e.tenant_id
          AND later.warehouse_id=e.warehouse_id AND later.kind='START_COUNT' AND later.version>e.version)
          THEN false ELSE NOT EXISTS(SELECT 1 FROM project_blockers(w.tenant_id,w.project_id) b
            WHERE b.category='COUNT' AND b.source=w.id) END
        FROM storage_warehouse w JOIN count_event started ON started.tenant_id=w.tenant_id
          AND started.warehouse_id=w.id AND started.id=e.session_id AND started.mode='CLOSURE'
        WHERE w.tenant_id=e.tenant_id AND w.id=e.warehouse_id AND w.project_id IS NOT NULL)
      END`
    : Prisma.empty;
  const counts = await tx.$queryRaw<
    { canCount: boolean; warehouseId: string }[]
  >`SELECT s.warehouse_id AS "warehouseId",s.version,s.session_id AS "sessionId",s.mode,s.document,s.due::text,s.interval_days AS "intervalDays",${worker} AS "canCount",
 (${dir} AND s.session_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM count_event e WHERE e.tenant_id=s.tenant_id AND e.session_id=s.session_id AND e.actor_id=${actor}::uuid AND e.kind IN ('START_COUNT','COUNT_ZONE'))
 AND NOT EXISTS(SELECT 1 FROM stock_location l JOIN iam_membership m ON m.tenant_id=l.tenant_id AND m.id=l.holder_id WHERE l.tenant_id=s.tenant_id AND l.warehouse_id=s.warehouse_id AND l.active AND m.user_id=${actor}::uuid)) AS "canConfirm",
 ${summary}
 coalesce((SELECT jsonb_agg(jsonb_build_object('locationId',z.location_id,'name',z.name,'type',z.kind,'stage',z.stage,
 'measurementId',CASE WHEN z.step='COUNT_ZONE' THEN z.event_id END,
 'lines',${sheet(Prisma.sql`z.tenant_id`, Prisma.sql`z.event_id`)}) ORDER BY z.name,z.location_id)
 FROM count_zone z WHERE z.tenant_id=s.tenant_id AND z.session_id=s.session_id),'[]') AS zones,
 coalesce((SELECT jsonb_agg(jsonb_build_object('version',e.version,'locationId',e.location_id,'sessionId',e.session_id,'mode',e.mode,'kind',e.kind,'actor',u.display_name,'document',e.document,'location',l.name,'reason',e.reason,'at',to_char(e.created_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI') ${attempts}) ORDER BY e.version DESC)
 FROM count_event e JOIN iam_user u ON u.id=e.actor_id LEFT JOIN stock_location l ON l.tenant_id=e.tenant_id AND l.id=e.location_id WHERE e.tenant_id=s.tenant_id AND e.warehouse_id=s.warehouse_id),'[]') AS history
 FROM count_state s WHERE s.tenant_id=${t}::uuid AND (${dir} OR ${worker}) ORDER BY s.warehouse_id`;
  if (
    probe &&
    !counts.some((x) => x.canCount && x.warehouseId === probe.warehouseId)
  )
    deny();
  const countMaterials = counts.some((x) => x.canCount)
    ? await tx.$queryRaw`SELECT c.id,c.name,u.symbol AS unit,u.scale,c.tracking_mode='INDIVIDUAL' AS individual FROM catalog_material c JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id WHERE c.tenant_id=${t}::uuid AND c.active ORDER BY c.name,c.id`
    : [];
  return { counts, countMaterials };
}
type Zone = { location_id: string; stage: string; event_id: string | null };
export function writeCount(
  db: PrismaClient,
  actor: Identity,
  d: Command,
  correlationId: string,
) {
  const t = d.tenantId,
    w = d.warehouseId,
    user = actor.actorId;
  return executeCommand(db, {
    tenantId: t,
    actorId: user,
    operation: "storage." + d.kind,
    scopeId: w,
    correlationId,
    commandKey: d.commandKey,
    payload: d,
    parseResult: (v) => storageReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [user]);
      const roles = await memberships(tx, actor, t);
      const dir = d.kind === "PLAN_COUNT" || d.kind === "CONFIRM_COUNT";
      const role = roles.find((m) => m.role === (dir ? "DIR" : "WH"));
      if (!role) deny();
      const [valid] = await tx.$queryRaw<
        unknown[]
      >`SELECT 1 FROM count_state s WHERE s.tenant_id=${t}::uuid AND s.warehouse_id=${w}::uuid AND (${dir} OR ${assigned(role.id)})`;
      if (!valid) deny();
      return role.role;
    },
    apply: async (tx) => {
      // Storage changes already share the tenant advisory lock. The warehouse is immutable.
      const [warehouse] = await tx.$queryRaw<
        unknown[]
      >`SELECT 1 FROM storage_warehouse w WHERE w.tenant_id=${t}::uuid AND w.id=${w}::uuid AND (w.project_id IS NULL OR EXISTS(SELECT 1 FROM project p WHERE p.tenant_id=w.tenant_id AND p.id=w.project_id AND p.status='ACTIVE'))`;
      if (!warehouse) conflict();
      const [s] = await tx.$queryRaw<
        { version: number; session_id: string | null; mode: string | null }[]
      >`SELECT version,session_id,mode FROM count_state WHERE tenant_id=${t}::uuid AND warehouse_id=${w}::uuid`;
      if (!s) conflict();
      checkVersion(s.version, d.expectedVersion);
      const id = randomUUID(),
        version = s.version + 1,
        session = d.kind === "START_COUNT" ? id : s.session_id;
      const location = "locationId" in d ? d.locationId : null;
      if (d.kind === "PLAN_COUNT" || d.kind === "START_COUNT") {
        if (s.session_id) conflict();
      } else if (!session) conflict();
      const places = await tx.$queryRaw<
        { id: string; own: boolean }[]
      >`SELECT l.id,m.user_id=${user}::uuid AS own FROM stock_location l JOIN iam_membership m ON m.tenant_id=l.tenant_id AND m.id=l.holder_id WHERE l.tenant_id=${t}::uuid AND l.warehouse_id=${w}::uuid AND l.active AND (${location}::uuid IS NULL OR l.id=${location}::uuid) ORDER BY l.id FOR UPDATE OF l`;
      if (!places.length) invalid();
      const zones = await tx.$queryRaw<
        Zone[]
      >`SELECT location_id,stage,event_id FROM count_zone WHERE tenant_id=${t}::uuid AND warehouse_id=${w}::uuid`;
      const zone = zones.find((z) => z.location_id === location);
      if (
        d.kind === "LOCK_ZONE" &&
        (!zone || zones.some((z) => z.stage === "COUNTING"))
      )
        conflict();
      if (
        (d.kind === "COUNT_ZONE" || d.kind === "INTERRUPT_ZONE") &&
        zone?.stage !== "COUNTING"
      )
        conflict();
      if (
        (d.kind === "START_COUNT" && d.mode === "OPENING") ||
        (d.kind === "CONFIRM_COUNT" && s.mode === "OPENING")
      ) {
        const [existing] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM inventory_balance b JOIN stock_location l ON l.tenant_id=b.tenant_id AND l.id=b.location_id WHERE l.tenant_id=${t}::uuid AND l.warehouse_id=${w}::uuid
 UNION ALL SELECT 1 FROM count_event e JOIN count_event a ON a.tenant_id=e.tenant_id AND a.id=e.session_id WHERE e.tenant_id=${t}::uuid AND e.warehouse_id=${w}::uuid AND e.kind='CONFIRM_COUNT' AND a.mode='OPENING' LIMIT 1`;
        if (existing) conflict();
      }
      if (d.kind === "CONFIRM_COUNT") {
        if (
          zones.length !== places.length ||
          zones.some((z) => z.stage !== "COUNTED")
        )
          conflict();
        const [own] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM count_event WHERE tenant_id=${t}::uuid AND session_id=${session}::uuid AND actor_id=${user}::uuid AND kind IN ('START_COUNT','COUNT_ZONE')`;
        if (own || places.some((x) => x.own)) deny();
        const [open] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM stock_case_state c JOIN stock_location l ON l.tenant_id=c.tenant_id AND l.id=c.location_id WHERE c.tenant_id=${t}::uuid AND l.warehouse_id=${w}::uuid AND c.stage NOT IN ('RESOLVED','CLOSED') LIMIT 1`;
        if (open) conflict();
        if (s.mode === "OPENING")
          await openInventory(tx, actor, d, id, correlationId);
      }
      await tx.$executeRaw`INSERT INTO count_event(tenant_id,warehouse_id,id,version,session_id,location_id,actor_id,kind,mode,document,reason,first_due,interval_days)
 VALUES(${t}::uuid,${w}::uuid,${id}::uuid,${version}::int,${session}::uuid,${location}::uuid,${user}::uuid,${d.kind},${d.kind === "START_COUNT" ? d.mode : null},${d.document},${d.reason},${d.kind === "PLAN_COUNT" ? d.firstDue : null}::date,${d.kind === "PLAN_COUNT" ? d.intervalDays : null}::int)`;
      if (d.kind === "LOCK_ZONE") {
        await tx.$executeRaw`INSERT INTO count_line(tenant_id,event_id,material_id,asset_id,stock_version,expected,held,pending)
 SELECT b.tenant_id,${id}::uuid,b.material_id,b.asset_id,b.version,b.physical,b.held,
 coalesce((SELECT sum(a.remaining) FROM brigade_segment a WHERE a.tenant_id=b.tenant_id AND a.location_id=b.location_id AND a.material_id=b.material_id AND a.asset_id IS NOT DISTINCT FROM b.asset_id AND a.kind='EXPENSE'),0)
 FROM inventory_balance b WHERE b.tenant_id=${t}::uuid AND b.location_id=${location}::uuid`;
      }
      if (d.kind === "COUNT_ZONE" && zone?.event_id)
        await saveLines(tx, d, id, zone.event_id);
      return { factId: id, result: { id, version } };
    },
  });
}

async function saveLines(
  tx: Tx,
  d: Extract<Command, { kind: "COUNT_ZONE" }>,
  id: string,
  snapshot: string,
) {
  const t = d.tenantId,
    lines = JSON.stringify(d.lines);
  const values = Prisma.sql`(SELECT q."materialId",coalesce(q."assetId",a.asset_id) AS "assetId",
   q.actual,q."findingNote",q."checkedNumber",q."foundNumber"
   FROM jsonb_to_recordset(${lines}::jsonb) AS q("materialId" uuid,"assetId" uuid,actual text,"findingNote" text,"checkedNumber" text,"foundNumber" text)
   LEFT JOIN equipment_asset a ON q."assetId" IS NULL AND a.tenant_id=${t}::uuid AND a.material_id=q."materialId"
    AND lower(btrim(a.inventory_number))=lower(q."foundNumber") AND EXISTS(
     SELECT 1 FROM inventory_balance b JOIN stock_location l ON l.tenant_id=b.tenant_id AND l.id=b.location_id
     WHERE b.tenant_id=a.tenant_id AND b.asset_id=a.asset_id AND b.material_id=a.material_id
       AND b.physical>0 AND l.warehouse_id=${d.warehouseId}::uuid)) v`;
  if (d.lines.some((line) => line.foundNumber && line.assetId)) invalid();
  const [missing] = await tx.$queryRaw<
    unknown[]
  >`SELECT 1 FROM count_line x WHERE x.tenant_id=${t}::uuid AND x.event_id=${snapshot}::uuid AND NOT EXISTS(SELECT 1 FROM ${values} WHERE v."materialId"=x.material_id AND v."assetId" IS NOT DISTINCT FROM x.asset_id)`;
  if (missing) conflict();
  const valid = await tx.$queryRaw<
    (Basis & { asset: string | null; actual: string; known: boolean })[]
  >`SELECT v.actual,v."assetId" AS asset,u.symbol,u.scale,m.tracking_mode AS "trackingMode",x.event_id IS NOT NULL AS known FROM ${values}
 JOIN catalog_material m ON m.tenant_id=${t}::uuid AND m.id=v."materialId"
 JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 LEFT JOIN count_line x ON x.tenant_id=m.tenant_id AND x.event_id=${snapshot}::uuid AND x.material_id=m.id AND v."assetId" IS NOT DISTINCT FROM x.asset_id
 LEFT JOIN equipment_asset eq ON eq.tenant_id=m.tenant_id AND eq.asset_id=v."assetId" AND eq.material_id=m.id
 WHERE (m.active OR x.event_id IS NOT NULL)
   AND (v."findingNote" IS NULL OR x.event_id IS NULL)
   AND (v."foundNumber" IS NULL OR (eq.asset_id IS NOT NULL AND x.event_id IS NULL))
   AND (v."checkedNumber" IS NULL OR (x.event_id IS NOT NULL AND lower(btrim(eq.inventory_number))=lower(v."checkedNumber") AND v.actual ~ '^1([.]0+)?$'))
   AND (x.event_id IS NOT NULL OR v."assetId" IS NULL OR v."foundNumber" IS NOT NULL
     OR NOT EXISTS (SELECT 1 FROM inventory_balance b WHERE b.tenant_id=m.tenant_id AND b.asset_id=v."assetId")
     OR EXISTS (SELECT 1 FROM inventory_balance b JOIN stock_location l ON l.tenant_id=b.tenant_id AND l.id=b.location_id
       WHERE b.tenant_id=m.tenant_id AND b.asset_id=v."assetId" AND b.material_id=m.id AND b.physical>0 AND l.warehouse_id=${d.warehouseId}::uuid))`;
  if (
    valid.length !== d.lines.length ||
    valid.some(
      (x) =>
        !validQuantity(x.actual, x) ||
        (x.trackingMode === "INDIVIDUAL") !== !!x.asset ||
        (x.asset && !/^[01](\.0+)?$/.test(x.actual)) ||
        (!x.known && !/[1-9]/.test(x.actual)),
    )
  )
    invalid();
  const n =
    await tx.$executeRaw`INSERT INTO count_line(tenant_id,event_id,material_id,asset_id,stock_version,expected,pending,actual,held,finding_note,checked_number)
 SELECT ${t}::uuid,${id}::uuid,v."materialId",v."assetId",coalesce(x.stock_version,0),coalesce(x.expected,0),coalesce(x.pending,0),v.actual::numeric,
 CASE WHEN x.event_id IS NULL THEN 0 ELSE x.held END,v."findingNote",v."checkedNumber" FROM ${values}
 LEFT JOIN count_line x ON x.tenant_id=${t}::uuid AND x.event_id=${snapshot}::uuid AND x.material_id=v."materialId" AND v."assetId" IS NOT DISTINCT FROM x.asset_id ON CONFLICT DO NOTHING`;
  if (n !== d.lines.length) conflict();
  if (d.lines.some((line) => line.assetId || line.foundNumber)) {
    const [duplicate] = await tx.$queryRaw<unknown[]>`SELECT 1 FROM count_zone z
      JOIN count_line old ON old.tenant_id=z.tenant_id AND old.event_id=z.event_id
      JOIN count_line fresh ON fresh.tenant_id=old.tenant_id AND fresh.asset_id=old.asset_id
      WHERE z.tenant_id=${t}::uuid AND z.warehouse_id=${d.warehouseId}::uuid
        AND z.location_id<>${d.locationId}::uuid AND z.stage IN ('COUNTED','RECONCILING')
        AND fresh.event_id=${id}::uuid AND fresh.actual>0 AND old.actual>0 LIMIT 1`;
    if (duplicate) conflict();
  }
}
async function openInventory(
  tx: Tx,
  actor: Identity,
  d: Command,
  id: string,
  correlationId: string,
) {
  const items = await tx.$queryRaw<
    {
      materialId: string;
      assetId: string | null;
      unitId: string;
      quantity: string;
      to: string;
    }[]
  >`SELECT x.material_id AS "materialId",x.asset_id AS "assetId",m.unit_id AS "unitId",x.actual::text AS quantity,z.location_id AS "to" FROM count_zone z JOIN count_line x ON x.tenant_id=z.tenant_id AND x.event_id=z.event_id JOIN catalog_material m ON m.tenant_id=x.tenant_id AND m.id=x.material_id WHERE z.tenant_id=${d.tenantId}::uuid AND z.warehouse_id=${d.warehouseId}::uuid AND x.actual>0 ORDER BY z.location_id,m.id,x.asset_id`;
  if (!items.length) return;
  const assets = items.flatMap((x) => (x.assetId ? [x.assetId] : []));
  if (new Set(assets).size !== assets.length) conflict();
  const doc = inventoryDocument.parse({
    tenantId: d.tenantId,
    commandKey: d.commandKey,
    sourceId: id,
    reference: d.document,
    effectiveAt: new Date().toISOString(),
    lines: items.map((x) => ({
      ...x,
      lineId: randomUUID(),
      kind: "OPENING",
      from: null,
      fromVersion: 0,
      toVersion: 0,
      reason: d.reason,
    })),
  });
  await recordInventory(tx, actor, doc, correlationId);
}
