import { randomUUID } from "node:crypto";
import {
  supplierDirectoryQuery,
  supplierCommand,
  supplierPage,
  supplierReceipt,
} from "@build-control/contracts/access";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import {
  CommandError,
  checkVersion,
  executeCommand,
} from "../../common/command.js";
import { memberships, lockActors, type Identity } from "../access/service.js";

type Tx = Prisma.TransactionClient;
function denied(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}

async function access(tx: Tx, actor: Identity, t: string, role: "WH" | "DIR") {
  const member = (await memberships(tx, actor, t)).find((m) => m.role === role);
  if (!member) denied();
  if (role === "DIR") return null;
  const rows = await tx.$queryRaw<{ id: string }[]>`
 SELECT w.id FROM access_assignment a JOIN storage_warehouse w ON (w.tenant_id,w.id)=(a.tenant_id,a.resource_id)
 WHERE a.tenant_id=${t}::uuid AND a.membership_id=${member.id}::uuid
 AND a.active AND a.kind='warehouse' AND a.role='WH' ORDER BY w.id`;
  if (!rows.length) denied();
  return rows.map((w) => w.id);
}

// Company profiles are shared. A name known only from receipts is visible to the receiving warehouses until published.
export async function checkSupplier(
  tx: Tx,
  actor: Identity,
  t: string,
  choice: { id: string; version: number },
  name: string,
) {
  const stores = await access(tx, actor, t, "WH");
  const [p] = await tx.$queryRaw<{ version: number }[]>`
 SELECT coalesce(r.version,0) AS version FROM supply_partner p LEFT JOIN LATERAL
 (SELECT max(version) AS version FROM supply_partner_profile WHERE tenant_id=p.tenant_id AND partner_id=p.id) r ON true
 WHERE p.tenant_id=${t}::uuid AND p.id=${choice.id}::uuid AND p.name=${name}
 AND (r.version IS NOT NULL OR EXISTS(SELECT 1 FROM supply_partner_position x
 WHERE x.tenant_id=p.tenant_id AND x.partner_id=p.id AND x.warehouse_id=ANY(${stores}::uuid[])))`;
  if (!p) conflict();
  checkVersion(p.version, choice.version);
}

export async function writeSupplier(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = supplierCommand.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    t = d.tenantId;
  const role = d.kind === "PARTNER" ? "DIR" : "WH";
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    operation: "transfer." + d.kind,
    commandKey: d.commandKey,
    scopeId: d.kind === "PARTNER" ? (d.partnerId ?? t) : d.externalId,
    exclusiveTenant: true,
    correlationId,
    payload: d,
    parseResult: (v) => supplierReceipt.parse(v),
    authorize: async (tx) => {
      await lockActors(tx, [actor.actorId]);
      const stores = await access(tx, actor, t, role);
      if (d.kind !== "PARTNER") {
        const [source] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM supply_partner_position
      WHERE tenant_id=${t}::uuid AND external_id=${d.externalId}::uuid AND material_id=${d.materialId}::uuid
       AND warehouse_id=ANY(${stores}::uuid[])`;
        if (!source) denied();
      }
      return role;
    },
    apply: async (tx) => {
      const version = d.expectedVersion + 1;
      if (d.kind === "PARTNER") {
        const id = d.partnerId ?? randomUUID();
        if (d.partnerId) {
          const [prev] = await tx.$queryRaw<{ version: number }[]>`
         SELECT coalesce((SELECT max(version) FROM supply_partner_profile r WHERE (r.tenant_id,r.partner_id)=(p.tenant_id,p.id)),0) AS version
         FROM supply_partner p WHERE tenant_id=${t}::uuid AND id=${id}::uuid AND name=${d.name}`;
          if (!prev) conflict();
          checkVersion(prev.version, d.expectedVersion);
        } else {
          checkVersion(0, d.expectedVersion);
          if (
            !(await tx.$executeRaw`INSERT INTO supply_partner(tenant_id,id,name) VALUES(${t}::uuid,${id}::uuid,${d.name}) ON CONFLICT DO NOTHING`)
          )
            conflict();
        }
        if (new Set(d.materialIds).size !== d.materialIds.length) invalid();
        await tx.$executeRaw`INSERT INTO supply_partner_profile(tenant_id,partner_id,version,legal_name,registration,address,contact,phone,email)
      VALUES(${t}::uuid,${id}::uuid,${version},${d.legalName},${d.registration},${d.address},${d.contact},${d.phone},${d.email})`;
        if (d.materialIds.length) {
          const added =
            await tx.$executeRaw`INSERT INTO supply_partner_material(tenant_id,partner_id,version,material_id)
        SELECT m.tenant_id,${id}::uuid,${version},m.id FROM catalog_material m
        WHERE m.tenant_id=${t}::uuid AND m.active AND m.id=ANY(${d.materialIds}::uuid[]) ORDER BY m.id FOR SHARE OF m`;
          if (added !== d.materialIds.length) invalid();
        }
        return { factId: id, result: { id, version } };
      }
      const [source] = await tx.$queryRaw<{ version: number }[]>`
       SELECT version FROM supply_partner_review WHERE tenant_id=${t}::uuid AND external_id=${d.externalId}::uuid
       AND material_id=${d.materialId}::uuid AND remaining>0`;
      if (!source) conflict();
      checkVersion(source.version, d.expectedVersion);
      if (d.kind === "PROMISE") {
        if (d.due.startsWith("0000")) invalid();
        await tx.$executeRaw`INSERT INTO supply_followup(tenant_id,external_id,material_id,version,due)
       VALUES(${t}::uuid,${d.externalId}::uuid,${d.materialId}::uuid,${version},${d.due}::date)`;
      } else {
        // Match only a later, independently posted line. Recheck the exact quantity shown to the operator.
        const saved = await tx.$executeRaw`
       INSERT INTO supply_followup(tenant_id,external_id,material_id,version,delivery_id,quantity)
       SELECT tenant_id,external_id,material_id,${version},delivery_id,amount FROM supply_makeup_option
       WHERE tenant_id=${t}::uuid AND external_id=${d.externalId}::uuid AND material_id=${d.materialId}::uuid
       AND delivery_id=${d.deliveryId}::uuid AND amount=${d.quantity}::numeric ON CONFLICT DO NOTHING`;
        if (!saved) conflict();
      }
      return { factId: d.externalId, result: { id: d.externalId, version } };
    },
  });
}

const size = 12;
export async function readSuppliers(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const parsed = supplierDirectoryQuery.safeParse(input);
  if (!parsed.success) invalid();
  const {
    tenantId: t,
    viewRole,
    partnerId,
    materialIds = [],
    search,
    page,
    openOnly = false,
  } = parsed.data;
  return db.$transaction(
    async (tx) => {
      const stores = await access(tx, actor, t, viewRole);
      const dir = stores === null,
        offset = page * size;
      const [clock] = await tx.$queryRaw<
        { today: string }[]
      >`SELECT (current_timestamp AT TIME ZONE 'Asia/Bishkek')::date::text AS today`;
      if (!clock) invalid();
      const cards = await tx.$queryRaw<unknown[]>`
    WITH scoped AS MATERIALIZED (
      SELECT v.* FROM supply_partner_review v WHERE v.tenant_id=${t}::uuid
       AND (${partnerId ?? null}::uuid IS NULL OR v.partner_id=${partnerId ?? null}::uuid)
       AND (${dir} OR v.warehouse_id=ANY(${stores ?? []}::uuid[]))
    ), per_doc AS (
      SELECT partner_id,external_id,bool_and(declared IS NOT NULL) AS compared,bool_and(declared=received) AS matched,
        count(*) FILTER(WHERE remaining>0) AS pending,count(*) FILTER(WHERE remaining>0 AND due<${clock.today}::date) AS overdue,
        count(*) FILTER(WHERE due IS NOT NULL AND remaining=0) AS timed,
        count(*) FILTER(WHERE remaining=0 AND (delivered AT TIME ZONE 'Asia/Bishkek')::date<=due) AS punctual
      FROM scoped GROUP BY partner_id,external_id
    ), totals AS (
      SELECT partner_id,count(*)::int AS documents,count(*) FILTER(WHERE compared)::int AS compared,
        count(*) FILTER(WHERE compared AND matched)::int AS matched,sum(pending)::int AS pending,
        sum(overdue)::int AS overdue,sum(timed)::int AS timed,sum(punctual)::int AS punctual
      FROM per_doc GROUP BY partner_id
    )
    SELECT p.id,p.name,coalesce(r.version,0) AS version,r.legal_name AS "legalName",r.registration,r.address,r.contact,r.phone,r.email,
      coalesce(s.documents,0) AS documents,coalesce(s.compared,0) AS compared,coalesce(s.matched,0) AS matched,
      coalesce(s.pending,0) AS open,coalesce(s.overdue,0) AS overdue,coalesce(s.timed,0) AS timed,coalesce(s.punctual,0) AS "onTime",
      coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'unit',u.symbol,'active',m.active) ORDER BY m.name,m.id)
       FROM supply_partner_material a JOIN catalog_material m ON (m.tenant_id,m.id)=(a.tenant_id,a.material_id)
       JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(m.tenant_id,m.unit_id)
       WHERE (a.tenant_id,a.partner_id,a.version)=(p.tenant_id,p.id,r.version)),'[]') AS materials
    FROM supply_partner p LEFT JOIN totals s ON s.partner_id=p.id
    LEFT JOIN LATERAL (SELECT * FROM supply_partner_profile WHERE tenant_id=p.tenant_id AND partner_id=p.id ORDER BY version DESC LIMIT 1) r ON true
    WHERE p.tenant_id=${t}::uuid AND (${dir} OR r.version IS NOT NULL OR s.documents>0)
     AND (${partnerId ?? null}::uuid IS NULL OR p.id=${partnerId ?? null}::uuid)
     AND (NOT ${openOnly && !partnerId} OR s.pending>0)
     AND strpos(lower(concat_ws(' ',p.name,r.legal_name,r.registration,r.contact)),lower(${search}))>0
     AND NOT EXISTS (SELECT FROM unnest(${materialIds}::uuid[]) req(mid)
        WHERE NOT EXISTS(SELECT FROM supply_partner_material a JOIN catalog_material m
          ON (m.tenant_id,m.id)=(a.tenant_id,a.material_id) AND m.active
          WHERE (a.tenant_id,a.partner_id,a.version,a.material_id)=(p.tenant_id,p.id,r.version,req.mid)))
    ORDER BY coalesce(s.overdue,0) DESC,coalesce(s.pending,0) DESC,lower(p.name),p.id LIMIT ${size + 1} OFFSET ${partnerId ? 0 : offset}`;
      if (partnerId && !cards.length) denied();
      const differences = partnerId
        ? await tx.$queryRaw<unknown[]>`
     SELECT v.external_id AS "externalId",v.material_id AS "materialId",m.name AS material,u.symbol AS unit,
       w.name AS warehouse,v.document,(v.posted_at AT TIME ZONE 'Asia/Bishkek')::date::text AS date,
       trim_scale(v.declared)::text AS declared,trim_scale(v.received)::text AS received,v.note,
       trim_scale(v.remaining)::text AS remaining,trim_scale(v.credited)::text AS credited,v.version,v.due::text,
       (v.delivered AT TIME ZONE 'Asia/Bishkek')::date::text AS delivered,
       coalesce((SELECT jsonb_agg(jsonb_build_object('due',n.due,'document',x.document,
          'date',(n.recorded_at AT TIME ZONE 'Asia/Bishkek')::date,'amount',trim_scale(least(n.quantity,x.net))::text) ORDER BY n.version)
         FROM supply_followup n LEFT JOIN supply_partner_position x
          ON (x.tenant_id,x.external_id,x.material_id)=(n.tenant_id,n.delivery_id,n.material_id)
         WHERE (n.tenant_id,n.external_id,n.material_id)=(v.tenant_id,v.external_id,v.material_id)),'[]') AS events,
       CASE WHEN ${dir} OR v.remaining=0 THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(jsonb_build_object(
         'id',o.delivery_id,'document',o.document,'amount',trim_scale(o.amount)::text) ORDER BY o.posted_at,o.delivery_id)
         FROM supply_makeup_option o WHERE (o.tenant_id,o.external_id,o.material_id)=(v.tenant_id,v.external_id,v.material_id)),'[]') END AS candidates
     FROM supply_partner_review v JOIN catalog_material m ON (m.tenant_id,m.id)=(v.tenant_id,v.material_id)
     JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(v.tenant_id,v.unit_id)
     JOIN storage_warehouse w ON (w.tenant_id,w.id)=(v.tenant_id,v.warehouse_id)
     WHERE v.tenant_id=${t}::uuid AND v.partner_id=${partnerId}::uuid AND v.declared<>v.received
      AND (${dir} OR v.warehouse_id=ANY(${stores ?? []}::uuid[])) AND (NOT ${openOnly} OR v.remaining>0)
     ORDER BY (v.remaining>0) DESC,v.due ASC NULLS LAST,v.posted_at DESC,v.external_id,v.material_id LIMIT ${size + 1} OFFSET ${offset}`
        : [];
      return supplierPage.parse({
        today: clock.today,
        more: (partnerId ? differences : cards).length > size,
        cards: cards.slice(0, size),
        differences: differences.slice(0, size),
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
