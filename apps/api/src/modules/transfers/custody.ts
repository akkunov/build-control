import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  normalizeInventoryNumber,
  type custodyCommand,
  transfersReceipt,
} from "@build-control/contracts/access";
import {
  checkVersion,
  CommandError,
  executeCommand,
} from "../../common/command.js";
import { lockActors, memberships, type Identity } from "../access/service.js";
import { inventoryDocument, recordInventory } from "../inventory/ledger.js";
type Tx = Prisma.TransactionClient;
type Member = Awaited<ReturnType<typeof memberships>>[number];
type Input = z.infer<typeof custodyCommand>;
function denied(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}

export function scope(
  m: { role: Member["role"]; id: string | Prisma.Sql },
  alias: "a" | "b" | "src" | "dst" | "loc",
) {
  const l = Prisma.raw(alias);
  switch (m.role) {
    case "DIR":
      return Prisma.sql`true`;
    case "BRG":
      return Prisma.sql`(${l}.holder_id=${m.id}::uuid AND EXISTS(SELECT 1 FROM project_brigade br JOIN access_assignment x ON x.tenant_id=br.tenant_id AND x.resource_id=br.id AND x.membership_id=br.leader_id AND x.active AND x.kind='crew' AND x.role='BRG' WHERE br.tenant_id=${l}.tenant_id AND br.id=${l}.brigade_id AND br.leader_id=${m.id}::uuid))`;
    case "WH":
      return Prisma.sql`EXISTS(SELECT 1 FROM access_assignment x WHERE x.tenant_id=${l}.tenant_id AND x.membership_id=${m.id}::uuid AND x.role='WH' AND x.kind='warehouse' AND x.active AND x.resource_id=${l}.warehouse_id)`;
    case "ENG":
      return Prisma.sql`(EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=${l}.tenant_id AND f.project_id=${l}.project_id AND f.membership_id=${m.id}::uuid) OR EXISTS(SELECT 1 FROM access_assignment x WHERE x.tenant_id=${l}.tenant_id AND x.membership_id=${m.id}::uuid AND x.active AND x.kind='project' AND x.role='ENG' AND x.resource_id=${l}.project_id))`;
    default:
      return Prisma.sql`false`;
  }
}
const join = Prisma.sql`FROM custody_state s JOIN stock_location a ON a.tenant_id=s.tenant_id AND a.id=s.from_id JOIN stock_location b ON b.tenant_id=s.tenant_id AND b.id=s.target_id`;
export async function readMoves(tx: Tx, t: string, roles: Member[]) {
  const grants = roles.map(
    (m) => Prisma.sql`(${scope(m, "a")} OR ${scope(m, "b")})`,
  );
  const warehouses = roles.filter((m) => m.role === "WH");
  const warehouseAt = (alias: "a" | "b") =>
    warehouses.length
      ? Prisma.sql`CASE WHEN ${Prisma.join(
          warehouses.map((m) => scope(m, alias)),
          " OR ",
        )} THEN ${Prisma.raw(alias)}.warehouse_id END`
      : Prisma.sql`NULL::uuid`;
  const receivers = roles.map(
    (m) =>
      Prisma.sql`(s.recipient_id=b.holder_id AND b.holder_id=${m.id}::uuid AND ((b.brigade_id IS NULL AND ${m.role}::text='WH') OR (b.brigade_id IS NOT NULL AND ${m.role}::text='BRG')) AND ${scope(m, "b")})`,
  );
  const senders = roles.map(
    (m) => Prisma.sql`(a.holder_id=${m.id}::uuid AND s.sender_id=a.holder_id AND
    ((a.brigade_id IS NULL AND ${m.role}::text='WH') OR (a.brigade_id IS NOT NULL AND ${m.role}::text='BRG')) AND ${scope(m, "a")})`,
  );
  const prepared = Prisma.sql`NOT s.shipped AND NOT s.canceled AND s.remaining>0 AND (${Prisma.join(senders, " OR ")})`;
  const approvals = roles.map(
    (m) =>
      Prisma.sql`(s.approval=${m.role} AND ${scope(m, "a")} AND ${scope(m, "b")} AND ${m.id}::uuid NOT IN(s.sender_id,s.recipient_id))`,
  );
  return tx.$queryRaw`SELECT s.id,s.document,s.reason,s.version,concat_ws(' · ',pa.name,a.name) AS "from",concat_ws(' · ',pb.name,b.name) AS "to",x.request_id AS "requestId",x.shortage::text AS shortage,c.name AS material,u.symbol AS unit,s.quantity::text,s.received::text,s.damaged::text,s.remaining::text,s.approval,s.approved,s.shipped,s.canceled,(s.shipped AND s.remaining>0 AND NOT s.canceled AND (${Prisma.join(receivers, " OR ")})) AS "canReceive",
 (s.created_at AT TIME ZONE 'Asia/Bishkek')::date::text AS "createdDay",
 pa.name AS "fromProject",pb.name AS "toProject",u.scale,
 c.usage_type='RETURNABLE' AS returnable,asset.inventory_number AS number,asset.kit,
 coalesce((SELECT jsonb_agg(jsonb_build_object('revision',r.revision,'observed',r.observed,'outcome',r.outcome,'document',r.document,
 'reason',r.reason,'actor',actor.display_name,'at',to_char(r.recorded_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI')) ORDER BY r.revision)
 FROM equipment_return_check r JOIN iam_user actor ON actor.id=r.actor_id WHERE r.tenant_id=s.tenant_id AND r.move_id=s.id),'[]') AS checks,
 array_remove(ARRAY[${warehouseAt("a")},${warehouseAt("b")}],NULL) AS "warehouseIds",s.asset_id IS NOT NULL AS individual,
 CASE WHEN a.kind='BRIGADE' AND b.kind='BRIGADE' THEN 'CREWS'
      WHEN a.kind='BRIGADE' THEN 'RETURN'
      WHEN b.kind='BRIGADE' THEN 'ISSUE'
      WHEN a.kind='SERVICE' OR b.kind='SERVICE' THEN 'SERVICE'
      ELSE 'STORES' END AS direction,
 EXISTS(SELECT 1 FROM equipment_condition ec WHERE ec.tenant_id=s.tenant_id AND ec.asset_id=s.asset_id AND ec.blocked) AS "quarantineOnly",
 (${prepared}) AS "canCancel", (${prepared} AND (s.approved OR s.approval='NONE')) AS "canSend",
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'name',q.name) ORDER BY q.name,q.id)
   FROM stock_location q WHERE q.tenant_id=b.tenant_id AND q.warehouse_id=b.warehouse_id AND q.kind='QUARANTINE'
   AND q.active AND s.shipped AND NOT s.canceled AND s.remaining>0 AND (${Prisma.join(receivers, " OR ")})),'[]') AS isolation,
 (NOT s.approved AND (s.line_id IS NULL OR coalesce(x.state='APPROVED' AND x.shortage>=s.quantity,false)) AND NOT s.shipped AND NOT s.canceled AND (${Prisma.join(approvals, " OR ")})) AS "canApprove",
 coalesce((SELECT jsonb_agg(jsonb_build_object('kind',e.kind,'at',to_char(e.created_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI'),'reason',e.reason,'document',e.document,'quantity',f.quantity::text) ORDER BY e.version) FROM custody_step e LEFT JOIN inventory_fact f ON f.tenant_id=e.tenant_id AND f.id=e.fact_id WHERE e.tenant_id=s.tenant_id AND e.move_id=s.id),'[]') AS events
 ${join}
 LEFT JOIN equipment_asset asset ON asset.tenant_id=s.tenant_id AND asset.asset_id=s.asset_id AND asset.material_id=s.material_id
 LEFT JOIN project pa ON pa.tenant_id=s.tenant_id AND pa.id=a.project_id
 LEFT JOIN project pb ON pb.tenant_id=s.tenant_id AND pb.id=b.project_id
 LEFT JOIN supply_reservable x ON x.tenant_id=s.tenant_id AND x.id=s.line_id AND ${roles.some((m) => m.role === "DIR")}
 JOIN catalog_material c ON c.tenant_id=s.tenant_id AND c.id=s.material_id JOIN catalog_measurement_unit u ON u.tenant_id=s.tenant_id AND u.id=s.unit_id
 WHERE s.tenant_id=${t}::uuid AND (${Prisma.join(grants, " OR ")}) ORDER BY s.created_at DESC,s.id`;
}

type Route = {
  fromId: string;
  targetId: string;
  transitId: string;
  lineId: string | null;
  materialId: string;
  assetId: string | null;
  quantity: string;
};
type Move = Route & {
  version: number;
  holdId: string;
  approved: boolean;
  shipped: boolean;
  canceled: boolean;
  remaining: string;
  sender: string;
  recipient: string;
  approval: string;
};
type Location = {
  id: string;
  kind: string;
  holder: string;
  project: string | null;
  warehouse: string;
  brigade: string | null;
  active: boolean;
  pending: boolean;
};

export function writeMove(
  db: PrismaClient,
  actor: Identity,
  d: Input,
  correlationId: string,
) {
  const t = d.tenantId,
    id = d.kind === "PREPARE" ? randomUUID() : d.moveId;
  let previous: Move | undefined;
  let route: Route, from: Location, to: Location, approval: string;
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    operation: "custody." + d.kind,
    commandKey: d.commandKey,
    scopeId: d.kind === "PREPARE" ? d.fromId : id,
    correlationId,
    payload: d,
    parseResult: (v) => transfersReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [actor.actorId]);
      const roles = await memberships(tx, actor, t);
      if (d.kind === "PREPARE") route = d;
      else {
        [previous] = await tx.$queryRaw<
          Move[]
        >`SELECT from_id AS "fromId",target_id AS "targetId",transit_id AS "transitId",line_id AS "lineId",material_id AS "materialId",asset_id AS "assetId",quantity::text,hold_id AS "holdId",sender_id AS sender,recipient_id AS recipient,approval,approved,shipped,canceled,version,remaining::text FROM custody_state WHERE tenant_id=${t}::uuid AND id=${id}::uuid`;
        if (!previous) denied();
        route = previous;
      }
      const locations = await tx.$queryRaw<
        Location[]
      >`SELECT id,kind,holder_id AS holder,project_id AS project,warehouse_id AS warehouse,brigade_id AS brigade,active,successor_id IS NOT NULL AS pending FROM stock_location WHERE tenant_id=${t}::uuid AND id IN (${route.fromId}::uuid,${route.targetId}::uuid) ORDER BY id`;
      const a = locations.find((x) => x.id === route.fromId),
        b = locations.find((x) => x.id === route.targetId);
      if (!a || !b || a.id === b.id) denied();
      from = a;
      to = b;
      const cross =
        a.project !== null && b.project !== null && a.project !== b.project;
      approval = cross ? "DIR" : a.brigade && b.brigade ? "ENG" : "NONE";
      const receiving =
          d.kind === "ACCEPT" ||
          d.kind === "ISOLATE" ||
          d.kind === "REPORT_MISMATCH",
        side = receiving ? b : a;
      const role =
        d.kind === "AUTHORIZE" ? approval : side.brigade ? "BRG" : "WH";
      const member = roles.find((m) => m.role === role);
      if (!member) denied();
      if (d.kind === "AUTHORIZE") {
        if (member.id === a.holder || member.id === b.holder) denied();
      } else if (member.id !== side.holder) denied();
      const allowed =
        d.kind === "AUTHORIZE"
          ? Prisma.sql`${scope(member, "a")} AND ${scope(member, "b")}`
          : scope(member, receiving ? "b" : "a");
      const [ok] = await tx.$queryRaw<
        unknown[]
      >`SELECT 1 FROM stock_location a JOIN stock_location b ON a.tenant_id=b.tenant_id WHERE a.tenant_id=${t}::uuid AND a.id=${a.id}::uuid AND b.id=${b.id}::uuid AND (${allowed})`;
      if (!ok) denied();
      return member.role;
    },
    apply: async (tx) => {
      const m = previous;
      if (m) checkVersion(m.version, d.expectedVersion);
      if (
        m &&
        (m.canceled ||
          !/[1-9]/.test(m.remaining) ||
          m.approval !== approval ||
          m.sender !== from.holder ||
          m.recipient !== to.holder)
      )
        conflict();
      if (
        !["ZONE", "TEMP", "BRIGADE"].includes(from.kind) ||
        !["ZONE", "TEMP", "BRIGADE"].includes(to.kind) ||
        from.holder === to.holder ||
        from.pending ||
        to.pending ||
        !from.active ||
        !to.active
      )
        invalid();
      if ((approval === "DIR") !== !!route.lineId) invalid();
      // Ordinary warehouse issues must use a reservation and DISPATCH.
      if (!from.brigade && to.brigade && approval !== "DIR") invalid();
      if (
        d.kind === "AUTHORIZE" &&
        (m?.approved || m?.shipped || approval === "NONE")
      )
        conflict();
      if (d.kind === "SHIP" && approval !== "NONE" && !m?.approved) denied();
      if (
        m &&
        m.shipped !==
          (d.kind === "ACCEPT" ||
            d.kind === "ISOLATE" ||
            d.kind === "REPORT_MISMATCH")
      )
        conflict();
      const q = "quantity" in d ? d.quantity : route.quantity;
      if (m && new Prisma.Decimal(q).gt(m.remaining)) invalid();
      await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${t}::uuid::text,68300))`;
      const [mat] = await tx.$queryRaw<
        { unit: string; returnable: boolean }[]
      >`SELECT unit_id AS unit,usage_type='RETURNABLE' AS returnable FROM catalog_material WHERE tenant_id=${t}::uuid AND id=${route.materialId}::uuid FOR UPDATE`;
      if (!mat) invalid();
      let due: string | undefined;
      if (d.kind === "PREPARE") {
        if (!!d.loanId !== (mat.returnable && !!from.brigade)) invalid();
        // A peer transfer carries the original deadline. Only a new issue sets a date.
        if (!!d.returnDue !== (mat.returnable && !from.brigade && !!to.brigade))
          invalid();
        if (d.loanId) {
          const [loan] = await tx.$queryRaw<
            { due: string }[]
          >`SELECT due::text FROM equipment_loan WHERE tenant_id=${t}::uuid AND id=${d.loanId}::uuid AND material_id=${d.materialId}::uuid AND asset_id IS NOT DISTINCT FROM ${d.assetId}::uuid AND location_id=${from.id}::uuid AND remaining-"returning">=${d.quantity}::numeric`;
          if (!loan) conflict();
          if (to.brigade) due = loan.due;
        }
        if (d.returnDue) {
          const [valid] = await tx.$queryRaw<
            unknown[]
          >`SELECT 1 WHERE ${d.returnDue}::date>=(clock_timestamp() AT TIME ZONE 'Asia/Bishkek')::date`;
          if (!valid) invalid();
          due = d.returnDue;
        }
        if (mat.returnable && d.assetId && to.brigade) {
          const [known] = await tx.$queryRaw<
            unknown[]
          >`SELECT 1 FROM equipment_asset WHERE tenant_id=${t}::uuid AND asset_id=${d.assetId}::uuid AND material_id=${d.materialId}::uuid`;
          if (!known) invalid();
        }
      }
      const quarantine = d.kind === "ISOLATE" ? d.quarantineId : null;
      const locked = await tx.$queryRaw<
        {
          id: string;
          kind: string;
          warehouse: string;
          holder: string;
          pending: boolean;
        }[]
      >`SELECT id,kind,warehouse_id AS warehouse,holder_id AS holder,successor_id IS NOT NULL AS pending FROM stock_location WHERE tenant_id=${t}::uuid AND active AND id IN (${from.id}::uuid,${to.id}::uuid,${route.transitId}::uuid,${quarantine}::uuid) ORDER BY id FOR UPDATE`;
      if (
        ![from, to].every((x) =>
          locked.some(
            (l) => l.id === x.id && l.holder === x.holder && !l.pending,
          ),
        )
      )
        conflict();
      if (
        !locked.some(
          (l) =>
            l.id === route.transitId &&
            l.kind === "TRANSIT" &&
            [from.warehouse, to.warehouse].includes(l.warehouse),
        )
      )
        invalid();
      if (
        quarantine &&
        !locked.some(
          (l) =>
            l.id === quarantine &&
            l.kind === "QUARANTINE" &&
            l.warehouse === to.warehouse,
        )
      )
        invalid();
      if (!m?.shipped && d.kind !== "VOID") {
        const [closed] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM project WHERE tenant_id=${t}::uuid AND id IN (${from.project}::uuid,${to.project}::uuid) AND status<>'ACTIVE'`;
        if (closed) conflict();
        const recipientRole = to.brigade ? "BRG" : "WH";
        const [recipient] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM stock_location b
 JOIN iam_membership m ON m.tenant_id=b.tenant_id AND m.id=b.holder_id AND m.is_active
 JOIN iam_user u ON u.id=m.user_id AND u.is_active
 JOIN iam_membership_role r ON r.tenant_id=m.tenant_id AND r.membership_id=m.id
 WHERE b.tenant_id=${t}::uuid AND b.id=${to.id}::uuid AND r.role=${recipientRole}
 AND (${scope({ id: to.holder, role: recipientRole }, "b")})`;
        if (!recipient) conflict();
        if (route.lineId) {
          const [need] = await tx.$queryRaw<
            unknown[]
          >`SELECT 1 FROM supply_reservable x JOIN supply_request r ON r.tenant_id=x.tenant_id AND r.id=x.request_id WHERE x.tenant_id=${t}::uuid AND x.id=${route.lineId}::uuid AND x.material_id=${route.materialId}::uuid AND x.project_id=${to.project}::uuid AND x.state='APPROVED' AND x.shortage>=${q}::numeric AND (r.recipient_id=${to.brigade}::uuid OR (${to.brigade}::uuid IS NULL AND r.warehouse_id=${to.warehouse}::uuid))`;
          if (!need) conflict();
        }
      }
      const eventId = randomUUID(),
        version = (m?.version ?? 0) + 1;
      if (
        d.kind === "ACCEPT" ||
        d.kind === "ISOLATE" ||
        d.kind === "REPORT_MISMATCH"
      ) {
        const required =
          mat.returnable && route.assetId && from.brigade && !to.brigade;
        const submitted = d.kind === "REPORT_MISMATCH" ? d : d.check;
        if (!required && submitted) invalid();
        if (required) {
          if (!submitted) invalid();
          const [asset] = await tx.$queryRaw<
            { number: string; revision: number }[]
          >`
             SELECT e.inventory_number AS number, coalesce((SELECT max(c.revision) FROM equipment_return_check c WHERE c.tenant_id=e.tenant_id AND c.move_id=${id}::uuid),0) AS revision
             FROM equipment_asset e JOIN equipment_return b ON b.tenant_id=e.tenant_id AND b.move_id=${id}::uuid
             WHERE e.tenant_id=${t}::uuid AND e.material_id=${route.materialId}::uuid AND e.asset_id=${route.assetId}::uuid`;
          if (!asset) conflict();
          checkVersion(asset.revision, submitted.revision);
          const observed = normalizeInventoryNumber(submitted.observed);
          const outcome = d.kind === "REPORT_MISMATCH" ? d.issue : d.kind;
          if (
            !observed ||
            observed.length > 160 ||
            (asset.number !== observed) !== (outcome === "NUMBER")
          )
            invalid();
          const next = asset.revision + 1;
          await tx.$executeRaw`INSERT INTO equipment_return_check(tenant_id,id,move_id,revision,outcome,observed,document,reason,actor_id)
            VALUES(${t}::uuid,${eventId}::uuid,${id}::uuid,${next}::integer,${outcome},${observed},${d.document},${d.reason},${actor.actorId}::uuid)`;
          // A mismatch records a separate inspection, without advancing custody or receiving a unit.
          if (d.kind === "REPORT_MISMATCH")
            return {
              factId: eventId,
              result: transfersReceipt.parse({
                id,
                version: next,
                outcome: d.kind,
                quantity: q,
              }),
            };
        }
        if (d.kind === "REPORT_MISMATCH") invalid();
      }
      const balances = await tx.$queryRaw<
        { id: string; version: number }[]
      >`SELECT location_id AS id,version FROM inventory_balance WHERE tenant_id=${t}::uuid AND material_id=${route.materialId}::uuid AND asset_id IS NOT DISTINCT FROM ${route.assetId}::uuid AND location_id IN (${from.id}::uuid,${to.id}::uuid,${route.transitId}::uuid,${quarantine}::uuid)`;
      const at = (location: string) =>
        balances.find((b) => b.id === location)?.version ?? 0;
      if (d.kind === "PREPARE") checkVersion(at(from.id), d.expectedVersion);
      const lines = [];
      const basis = {
        materialId: route.materialId,
        unitId: mat.unit,
        assetId: route.assetId,
        quantity: q,
        reason: d.reason,
      };
      if (d.kind === "PREPARE" || d.kind === "SHIP" || d.kind === "VOID") {
        lines.push({
          ...basis,
          lineId: randomUUID(),
          kind: m ? "RELEASE" : "HOLD",
          holdId: m?.holdId,
          from: from.id,
          to: null,
          fromVersion: at(from.id),
          toVersion: 0,
        });
      }
      if (d.kind === "SHIP" || d.kind === "ACCEPT" || d.kind === "ISOLATE") {
        const src = d.kind === "SHIP" ? from.id : route.transitId,
          dst = d.kind === "SHIP" ? route.transitId : (quarantine ?? to.id);
        lines.push({
          ...basis,
          lineId: randomUUID(),
          kind: "MOVE",
          from: src,
          to: dst,
          fromVersion: at(src) + (d.kind === "SHIP" ? 1 : 0),
          toVersion: at(dst),
        });
      }
      const facts = lines.length
        ? (
            await recordInventory(
              tx,
              actor,
              inventoryDocument.parse({
                tenantId: t,
                commandKey: d.commandKey,
                sourceId: eventId,
                reference: d.document,
                effectiveAt: new Date().toISOString(),
                lines,
              }),
              correlationId,
              from.brigade && !to.brigade ? "RETURN" : "NORMAL",
            )
          ).result.lines
        : [];
      if (d.kind === "PREPARE") {
        const hold = facts[0]?.factId;
        if (!hold) invalid();
        if (
          !(await tx.$executeRaw`INSERT INTO custody_move(tenant_id,id,hold_id,target_id,transit_id,line_id,sender_id,recipient_id,document,reason,approval) VALUES(${t}::uuid,${id}::uuid,${hold}::uuid,${to.id}::uuid,${route.transitId}::uuid,${route.lineId}::uuid,${from.holder}::uuid,${to.holder}::uuid,${d.document},${d.reason},${approval}) ON CONFLICT DO NOTHING`)
        )
          conflict();
        if (d.loanId)
          await tx.$executeRaw`INSERT INTO equipment_return(tenant_id,move_id,loan_id) VALUES(${t}::uuid,${id}::uuid,${d.loanId}::uuid)`;
        if (due)
          await tx.$executeRaw`INSERT INTO equipment_term(tenant_id,move_id,due) VALUES(${t}::uuid,${id}::uuid,${due}::date)`;
      } else {
        const release =
          d.kind === "SHIP" || d.kind === "VOID" ? facts[0]?.factId : null;
        const movement = d.kind === "VOID" ? null : facts.at(-1)?.factId;
        if (
          !(await tx.$executeRaw`INSERT INTO custody_step(tenant_id,id,move_id,version,kind,actor_id,document,reason,fact_id,release_id) VALUES(${t}::uuid,${eventId}::uuid,${id}::uuid,${version},${d.kind},${actor.actorId}::uuid,${d.document},${d.reason},${movement ?? null}::uuid,${release ?? null}::uuid) ON CONFLICT DO NOTHING`)
        )
          conflict();
      }
      return {
        factId: d.kind === "PREPARE" ? id : eventId,
        result: transfersReceipt.parse({
          id,
          version,
          quantity: q,
          outcome: d.kind,
        }),
      };
    },
  });
}
