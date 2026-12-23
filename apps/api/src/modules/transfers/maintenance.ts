import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  type maintenanceCommand,
  transfersReceipt,
} from "@build-control/contracts/access";
import { type PrismaClient, Prisma } from "../../generated/prisma/client.js";
import {
  checkVersion,
  executeCommand,
  CommandError,
} from "../../common/command.js";
import { lockActors, memberships, type Identity } from "../access/service.js";
import { recordInventory, inventoryDocument } from "../inventory/ledger.js";
import { scope } from "./custody.js";
type Input = z.infer<typeof maintenanceCommand>;
type Member = Awaited<ReturnType<typeof memberships>>[number];
type State = {
  version: number;
  material: string;
  unit: string;
  inspector: string | null;
  condition: string;
  due: string | null;
  overdue: boolean;
  today: string;
};
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
export function writeMaintenance(
  db: PrismaClient,
  actor: Identity,
  d: Input,
  correlationId: string,
) {
  const t = d.tenantId,
    user = actor.actorId,
    asset = d.assetId;
  let state: State;
  return executeCommand(db, {
    tenantId: t,
    actorId: user,
    operation: "equipment." + d.kind,
    scopeId: asset,
    commandKey: d.commandKey,
    correlationId,
    payload: d,
    parseResult: (v) => transfersReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [user]);
      const roles = await memberships(tx, actor, t);
      const [current] = await tx.$queryRaw<
        State[]
      >`SELECT x.version,x.material_id AS material,c.unit_id AS unit,x.inspector_id AS inspector,x.condition,x.due::text,x.overdue,(clock_timestamp() AT TIME ZONE 'Asia/Bishkek')::date::text AS today
 FROM equipment_condition x JOIN catalog_material c ON c.tenant_id=x.tenant_id AND c.id=x.material_id WHERE x.tenant_id=${t}::uuid AND x.asset_id=${asset}::uuid FOR UPDATE OF c`;
      if (!current) deny();
      state = current;
      for (const m of roles) {
        if (d.kind === "SCHEDULE_INSPECTION" && m.role !== "DIR") continue;
        if (
          d.kind === "INSPECT_ASSET" &&
          (m.id !== current.inspector || !["DIR", "ENG", "WH"].includes(m.role))
        )
          continue;
        if ("targetId" in d && m.role !== "WH") continue;
        const [allowed] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM stock_location a WHERE a.tenant_id=${t}::uuid AND a.id=${d.locationId}::uuid AND ${scope(m, "a")} AND (${!("targetId" in d)} OR a.holder_id=${m.id}::uuid)`;
        if (allowed) return m.role;
      }
      return deny();
    },
    apply: async (tx) => {
      checkVersion(state.version, d.expectedVersion);
      const target = "targetId" in d ? d.targetId : null;
      const places = await tx.$queryRaw<
        {
          id: string;
          kind: string;
          holder: string;
          warehouse: string;
          project: string | null;
          physical: boolean;
          version: number;
          pending: boolean;
        }[]
      >`SELECT a.id,a.kind,a.holder_id AS holder,a.warehouse_id AS warehouse,a.project_id AS project,b.physical=1 AS physical,coalesce(b.version,0) AS version,a.successor_id IS NOT NULL AS pending FROM stock_location a
 LEFT JOIN inventory_balance b ON b.tenant_id=a.tenant_id AND b.location_id=a.id AND b.material_id=${state.material}::uuid AND b.asset_id=${asset}::uuid
 WHERE a.tenant_id=${t}::uuid AND a.active AND a.id IN (${d.locationId}::uuid,${target}::uuid) ORDER BY a.id FOR UPDATE OF a`;
      const a = places.find((x) => x.id === d.locationId),
        b = places.find((x) => x.id === target);
      if (!a?.physical) conflict();
      if (a.project) {
        const [open] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM project WHERE tenant_id=${t}::uuid AND id=${a.project}::uuid AND status='ACTIVE' FOR SHARE`;
        if (!open) conflict();
      }
      const id = randomUUID(),
        version = state.version + 1;
      let { condition, due, inspector } = state;
      let fact: string | null = null;
      if (d.kind === "SCHEDULE_INSPECTION") {
        if (due && d.due > due) invalid();
        const candidates = await tx.$queryRaw<
          Member[]
        >`SELECT m.id,r.role FROM iam_membership m JOIN iam_user u ON u.id=m.user_id AND u.is_active JOIN iam_membership_role r ON r.tenant_id=m.tenant_id AND r.membership_id=m.id WHERE m.tenant_id=${t}::uuid AND m.id=${d.inspectorId}::uuid AND m.is_active AND m.user_id<>${user}::uuid AND r.role IN ('WH','ENG','DIR')`;
        if (!candidates.length) deny();
        const [authorized] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM stock_location a WHERE a.tenant_id=${t}::uuid AND a.id=${a.id}::uuid AND (${Prisma.join(
          candidates.map((m) => scope(m, "a")),
          " OR ",
        )})`;
        if (!authorized) deny();
        inspector = d.inspectorId;
        due = d.due;
      } else if (d.kind === "REPORT_FAULT") {
        condition = "FAULT";
      } else if (d.kind === "INSPECT_ASSET") {
        if (["SERVICE", "TRANSIT"].includes(a.kind)) conflict();
        if (d.passed) {
          if (!d.nextDue || d.nextDue <= state.today) invalid();
          if (
            ["FAULT", "FAILED", "SERVICE"].includes(condition) &&
            a.kind !== "QUARANTINE"
          )
            conflict();
          due = d.nextDue;
          condition = "FIT";
        } else {
          if (d.nextDue) invalid();
          condition = "FAILED";
        }
      } else {
        // No change of custodian in an internal service move. Brigade returns use custody transfers.
        if (
          !b ||
          a.id === b.id ||
          a.pending ||
          b.pending ||
          a.warehouse !== b.warehouse ||
          a.holder !== b.holder
        )
          invalid();
        const normal = (kind: string) => ["ZONE", "TEMP"].includes(kind);
        switch (d.kind) {
          case "QUARANTINE_ASSET":
            if (!normal(a.kind) || b.kind !== "QUARANTINE") invalid();
            condition = "QUARANTINE";
            break;
          case "SEND_SERVICE":
            if (a.kind !== "QUARANTINE" || b.kind !== "SERVICE") invalid();
            condition = "SERVICE";
            break;
          case "RETURN_SERVICE":
            if (a.kind !== "SERVICE" || b.kind !== "QUARANTINE") invalid();
            condition = "AWAITING";
            break;
          case "RESTORE_ASSET": {
            if (a.kind !== "QUARANTINE" || !normal(b.kind)) invalid();
            if (condition !== "FIT" || state.overdue) conflict();
            const [pass] = await tx.$queryRaw<
              unknown[]
            >`SELECT 1 FROM equipment_service_event e WHERE e.tenant_id=${t}::uuid AND e.asset_id=${asset}::uuid AND e.kind='INSPECT_ASSET' AND e.passed AND e.location_id=${a.id}::uuid
 AND NOT EXISTS(SELECT 1 FROM inventory_fact f JOIN inventory_document doc ON doc.tenant_id=f.tenant_id AND doc.id=f.document_id WHERE f.tenant_id=e.tenant_id AND f.asset_id=e.asset_id AND f.to_id=e.location_id AND doc.posted_at>=e.created_at)`;
            if (!pass) conflict();
            break;
          }
        }
        const doc = inventoryDocument.parse({
          tenantId: t,
          sourceId: id,
          commandKey: d.commandKey,
          reference: d.document,
          effectiveAt: new Date().toISOString(),
          lines: [
            {
              lineId: randomUUID(),
              kind: "MOVE",
              materialId: state.material,
              unitId: state.unit,
              assetId: asset,
              quantity: "1",
              reason: d.reason,
              from: a.id,
              to: b.id,
              fromVersion: a.version,
              toVersion: b.version,
            },
          ],
        });
        fact =
          (await recordInventory(tx, actor, doc, correlationId, "MAINTENANCE"))
            .result.lines[0]?.factId ?? null;
        if (!fact) conflict();
      }
      await tx.$executeRaw`INSERT INTO equipment_service_event(tenant_id,asset_id,id,version,kind,actor_id,location_id,inspector_id,due,passed,qualification,document,reason,condition,fact_id)
 VALUES(${t}::uuid,${asset}::uuid,${id}::uuid,${version}::int,${d.kind},${user}::uuid,${target ?? a.id}::uuid,${inspector}::uuid,${due}::date,${d.kind === "INSPECT_ASSET" ? d.passed : null},${d.kind === "SCHEDULE_INSPECTION" ? d.qualification : null},${d.document},${d.reason},${condition},${fact}::uuid)`;
      return {
        factId: id,
        result: transfersReceipt.parse({
          id: asset,
          version,
          quantity: "1",
          outcome: d.kind,
        }),
      };
    },
  });
}
