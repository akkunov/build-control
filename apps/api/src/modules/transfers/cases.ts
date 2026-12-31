import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  type caseCommand,
  transfersReceipt,
} from "@build-control/contracts/access";
import {
  checkVersion,
  CommandError,
  executeCommand,
} from "../../common/command.js";
import { lockActors, memberships, type Identity } from "../access/service.js";
import { inventoryDocument, recordInventory } from "../inventory/ledger.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";
import { scope } from "./custody.js";

type Tx = Prisma.TransactionClient;
type Member = Awaited<ReturnType<typeof memberships>>[number];
type Input = z.infer<typeof caseCommand>;
type Case = {
  locationId: string;
  materialId: string;
  assetId: string | null;
  quantity: string;
  category: string;
  version: number;
  stage: string;
  resolution: string | null;
  originalId: string | null;
  targetId: string | null;
  holdId: string | null;
  reporter: string;
  holder: string;
  investigator: string | null;
  stockVersion: number | null;
  reviewerId: string | null;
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

// Keep the candidate list and command authorization on the same location scope.
function eligible(actor: string) {
  const id = Prisma.sql`candidate.id`;
  return Prisma.sql`SELECT candidate.id,candidate.user_id,u.display_name AS name FROM iam_membership candidate
 JOIN iam_user u ON u.id=candidate.user_id AND u.is_active
 JOIN ba_user login ON login.id=u.id AND login.email_verified
 WHERE candidate.tenant_id=s.tenant_id AND candidate.is_active AND candidate.user_id NOT IN (${actor}::uuid,s.reporter_id,s.holder_id,current_holder.user_id)
 AND EXISTS (SELECT 1 FROM iam_membership_role mr WHERE mr.tenant_id=candidate.tenant_id AND mr.membership_id=candidate.id
 AND ((mr.role='ENG' AND (${scope({ role: "ENG", id }, "a")})) OR (mr.role='WH' AND (${scope({ role: "WH", id }, "a")}))))`;
}
export async function readCases(
  tx: Tx,
  t: string,
  roles: Member[],
  actor: string,
) {
  const allowed = Prisma.join(
    roles.map((m) => scope(m, "a")),
    " OR ",
  );
  const local = roles.filter((m) => m.role === "ENG" || m.role === "WH");
  const reviewer = local.length
    ? Prisma.join(
        local.map((m) => scope(m, "a")),
        " OR ",
      )
    : Prisma.sql`false`;
  const dir = roles.some((m) => m.role === "DIR");
  const evidence = roles.some((m) => m.role === "WH" || m.role === "DIR");
  const investigation = local.length
    ? Prisma.join(
        local.map(
          (m) =>
            Prisma.sql`(s.reviewer_id=${m.id}::uuid AND ${scope(m, "a")} AND current_holder.user_id<>${actor}::uuid)`,
        ),
        " OR ",
      )
    : Prisma.sql`false`;
  const open = Prisma.sql`(s.stage='OPEN' AND ((s.reviewer_id IS NULL AND (${dir} OR (${reviewer}))) OR (${investigation})))`;
  return tx.$queryRaw`SELECT s.id,s.category,s.document,s.reason,s.evidence,s.quantity::text,s.stage,s.version,s.resolution,s.original_id AS "originalId",
 (s.created_at AT TIME ZONE 'Asia/Bishkek')::date::text AS "createdDay",
 to_char(s.created_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI') AS "createdAt",
 eq.inventory_number AS number,
 (SELECT src.name FROM inventory_fact h JOIN inventory_fact f ON f.tenant_id=h.tenant_id AND f.document_id=h.document_id AND f.kind='MOVE'
    JOIN stock_location src ON src.tenant_id=f.tenant_id AND src.id=f.from_id
    WHERE h.tenant_id=s.tenant_id AND h.id=s.hold_id AND f.to_id=s.location_id AND f.material_id=s.material_id AND src.warehouse_id=a.warehouse_id LIMIT 1) AS source,
 (${evidence} AND a.kind IN ('ZONE','TEMP','QUARANTINE') AND s.stage='OPEN' AND s.reporter_id=${actor}::uuid AND a.active AND a.successor_id IS NULL AND (a.project_id IS NULL OR p.status='ACTIVE')) AS "canAttach",
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',f.id,'mediaType',f.media_type) ORDER BY f.id)
 FROM clean_attachment_content f WHERE ${evidence} AND f.tenant_id=s.tenant_id AND f.parent_kind='stockCase' AND f.parent_id=s.id),'[]') AS attachments,
 ${open} AS "canInvestigate",a.kind='QUARANTINE' AS "inQuarantine",s.asset_id IS NOT NULL AS individual,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'name',q.name) ORDER BY q.name,q.id)
 FROM stock_location q WHERE ${open} AND q.tenant_id=a.tenant_id AND q.warehouse_id=a.warehouse_id AND q.active AND q.successor_id IS NULL AND q.id<>a.id
 AND NOT EXISTS (SELECT 1 FROM count_zone z WHERE z.tenant_id=q.tenant_id AND z.location_id=q.id AND z.step='LOCK_ZONE') AND
 ((s.category='DAMAGE' AND a.kind<>'QUARANTINE' AND q.kind='QUARANTINE') OR
 ((s.category='SHORTAGE' OR (s.category='DAMAGE' AND a.kind='QUARANTINE' AND s.asset_id IS NULL))
  AND a.kind<>'BRIGADE' AND q.kind IN ('ZONE','TEMP') AND a.holder_id=q.holder_id AND q.project_id IS NOT DISTINCT FROM a.project_id))),'[]') AS destinations,
 concat_ws(' · ',p.name,a.name) AS location,b.name AS target,c.name AS material,u.symbol AS unit,
 rep.display_name AS reporter,h.display_name AS holder,i.display_name AS investigator,assigned.display_name AS "assignedReviewer",
 CASE WHEN ${dir} AND s.stage='OPEN' THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.name) ORDER BY c.name,c.id) FROM (${eligible(actor)}) c WHERE c.id IS DISTINCT FROM s.reviewer_id),'[]') ELSE '[]'::jsonb END AS reviewers,
 ((s.stage='ESCALATED' AND ${dir} OR s.stage='INVESTIGATING' AND (${dir} OR (${reviewer}))) AND ${actor}::uuid NOT IN(s.holder_id,s.reporter_id,s.investigator,current_holder.user_id)) IS TRUE AS "canApprove",
 (s.stage='RESOLUTION_APPROVED' AND ${dir} AND ${actor}::uuid NOT IN(s.holder_id,s.reporter_id,s.investigator,current_holder.user_id)) IS TRUE AS "canReturn",
 (s.stage='RESOLUTION_APPROVED' AND (${dir} OR (${reviewer}))) AS "canPost",
 coalesce((SELECT jsonb_agg(jsonb_build_object('actor',v.display_name,'action',e.action,'reason',e.reason,'resolution',e.resolution,'document',e.document,'evidence',e.evidence,'factId',e.fact_id,'at',to_char(e.created_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI')) ORDER BY e.version)
 FROM stock_case_event e JOIN iam_user v ON v.id=e.actor_id WHERE e.tenant_id=s.tenant_id AND e.case_id=s.id),'[]') AS history
 FROM stock_case_state s JOIN stock_location a ON a.tenant_id=s.tenant_id AND a.id=s.location_id
 JOIN iam_membership current_holder ON current_holder.tenant_id=a.tenant_id AND current_holder.id=a.holder_id
 LEFT JOIN iam_membership designated ON designated.tenant_id=s.tenant_id AND designated.id=s.reviewer_id LEFT JOIN iam_user assigned ON assigned.id=designated.user_id LEFT JOIN project p ON p.tenant_id=a.tenant_id AND p.id=a.project_id
 LEFT JOIN equipment_asset eq ON eq.tenant_id=s.tenant_id AND eq.asset_id=s.asset_id
 LEFT JOIN stock_location b ON b.tenant_id=s.tenant_id AND b.id=s.target_id
 JOIN catalog_material c ON c.tenant_id=s.tenant_id AND c.id=s.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=s.tenant_id AND u.id=s.unit_id
 JOIN iam_user rep ON rep.id=s.reporter_id JOIN iam_user h ON h.id=s.holder_id LEFT JOIN iam_user i ON i.id=s.investigator
 WHERE s.tenant_id=${t}::uuid AND (${allowed})
 ORDER BY (s.stage='ESCALATED') DESC,(s.stage='CLOSED'),s.created_at DESC,s.id`;
}

export function writeCase(
  db: PrismaClient,
  actor: Identity,
  d: Input,
  correlationId: string,
) {
  const t = d.tenantId,
    user = actor.actorId,
    id = d.kind === "REPORT_CASE" ? randomUUID() : d.caseId;
  const isolation = d.kind === "REPORT_CASE" ? d.isolation : undefined;
  let prior: Case | undefined, holder: string;
  return executeCommand(db, {
    tenantId: t,
    actorId: user,
    commandKey: d.commandKey,
    scopeId: d.kind === "REPORT_CASE" ? d.locationId : id,
    operation: "stock." + d.kind,
    payload: d,
    correlationId,
    parseResult: (v) => transfersReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [user]);
      const roles = await memberships(tx, actor, t);
      if (d.kind !== "REPORT_CASE") {
        [prior] = await tx.$queryRaw<
          Case[]
        >`SELECT reviewer_id AS "reviewerId",location_id AS "locationId",material_id AS "materialId",asset_id AS "assetId",quantity::text,category,version,stage,resolution,original_id AS "originalId",target_id AS "targetId",hold_id AS "holdId",reporter_id AS reporter,holder_id AS holder,investigator,stock_version AS "stockVersion" FROM stock_case_state WHERE tenant_id=${t}::uuid AND id=${id}::uuid`;
        if (!prior) deny();
      }
      const location =
        d.kind === "REPORT_CASE" ? d.locationId : prior?.locationId;
      if (!location) deny();
      if (d.kind === "ASSIGN_REVIEWER") {
        if (!roles.some((m) => m.role === "DIR")) deny();
        const [profile] = await tx.$queryRaw<
          { user_id: string }[]
        >`SELECT user_id FROM iam_membership WHERE tenant_id=${t}::uuid AND id=${d.reviewerId}::uuid`;
        if (!profile) deny();
        await lockActors(tx, [profile.user_id]);
        const [candidate] = await tx.$queryRaw<
          { user_id: string }[]
        >`SELECT c.user_id FROM stock_case_state s
 JOIN stock_location a ON a.tenant_id=s.tenant_id AND a.id=s.location_id
 JOIN iam_membership current_holder ON current_holder.tenant_id=a.tenant_id AND current_holder.id=a.holder_id
 CROSS JOIN LATERAL (${eligible(user)}) c WHERE s.tenant_id=${t}::uuid AND s.id=${id}::uuid AND c.id=${d.reviewerId}::uuid FOR SHARE OF a`;
        if (!candidate || candidate.user_id !== profile.user_id) deny();
      }
      for (const member of roles) {
        if (d.kind === "REPORT_CASE" && d.measurementId && member.role !== "WH")
          continue;
        if (d.kind === "ASSIGN_REVIEWER" && member.role !== "DIR") continue;
        if (isolation && member.role !== "WH") continue;
        if (
          d.kind === "INVESTIGATE" &&
          prior?.reviewerId &&
          (member.id !== prior.reviewerId ||
            !["ENG", "WH"].includes(member.role))
        )
          continue;
        if (
          d.kind !== "REPORT_CASE" &&
          !["ENG", "WH", "DIR"].includes(member.role)
        )
          continue;
        const [a] = await tx.$queryRaw<
          { holder: string }[]
        >`SELECT m.user_id AS holder FROM stock_location a JOIN iam_membership m ON m.tenant_id=a.tenant_id AND m.id=a.holder_id
 WHERE a.tenant_id=${t}::uuid AND a.id=${location}::uuid AND (${scope(member, "a")})`;
        if (!a) continue;
        if (isolation && a.holder !== user) continue;
        holder = a.holder;
        if (d.kind === "INVESTIGATE" && prior?.reviewerId && holder === user)
          deny();
        if (d.kind === "DECIDE_CASE" && prior) {
          if (
            [prior.reporter, prior.holder, prior.investigator, holder].includes(
              user,
            )
          )
            deny();
          if (
            ["ADJUST", "WRITE_OFF", "REVERSE"].includes(
              prior.resolution ?? "",
            ) &&
            member.role !== "DIR"
          )
            continue;
        }
        return member.role;
      }
      return deny();
    },
    apply: async (tx) => {
      const s = prior;
      const basis = d.kind === "REPORT_CASE" ? d : s;
      if (!basis) deny();
      const { quantity, materialId, assetId, locationId, category } = basis;
      const version = (s?.version ?? 0) + 1,
        eventId = randomUUID();
      if (s) checkVersion(s.version, d.expectedVersion);
      const [material] = await tx.$queryRaw<
        (Basis & { unitId: string })[]
      >`SELECT c.unit_id AS "unitId",c.tracking_mode AS "trackingMode",u.scale,u.symbol FROM catalog_material c JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id WHERE c.tenant_id=${t}::uuid AND c.id=${materialId}::uuid FOR UPDATE OF c`;
      if (
        !material ||
        !validQuantity(quantity, material) ||
        (material.trackingMode === "INDIVIDUAL") !== !!assetId ||
        (assetId && !/^1(?:\.0+)?$/.test(quantity))
      )
        invalid();
      const unitId = material.unitId;
      const target =
        d.kind === "INVESTIGATE"
          ? d.targetId
          : (isolation?.locationId ?? s?.targetId ?? null);
      const locations = await tx.$queryRaw<
        {
          id: string;
          kind: string;
          warehouse: string;
          project: string | null;
          holder: string;
          pending: boolean;
        }[]
      >`SELECT a.id,a.kind,a.successor_id IS NOT NULL AS pending,a.warehouse_id AS warehouse,a.project_id AS project,m.user_id AS holder FROM stock_location a JOIN iam_membership m ON m.tenant_id=a.tenant_id AND m.id=a.holder_id WHERE a.tenant_id=${t}::uuid AND a.active AND a.id IN (${locationId}::uuid,${target}::uuid) ORDER BY a.id FOR UPDATE OF a`;
      const a = locations.find((l) => l.id === locationId),
        b = locations.find((l) => l.id === target);
      if (
        !a ||
        a.holder !== holder ||
        (!["BRIGADE", "ZONE", "TEMP"].includes(a.kind) &&
          !(a.kind === "QUARANTINE" && category === "DAMAGE"))
      )
        conflict();
      if (a.kind === "QUARANTINE" && assetId) {
        const [registered] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM equipment_asset WHERE tenant_id=${t}::uuid AND asset_id=${assetId}::uuid AND material_id=${materialId}::uuid`;
        if (!registered) invalid();
      }
      if (a.project) {
        const [active] = await tx.$queryRaw<
          unknown[]
        >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${a.project}::uuid AND status='ACTIVE' FOR SHARE`;
        if (!active) conflict();
      }
      const balance = async (location: string) => {
        const [row] = await tx.$queryRaw<
          { version: number }[]
        >`SELECT version FROM inventory_balance WHERE tenant_id=${t}::uuid AND location_id=${location}::uuid AND material_id=${materialId}::uuid AND asset_id IS NOT DISTINCT FROM ${assetId}::uuid`;
        return row?.version ?? 0;
      };
      const start = await balance(locationId);
      const line = {
        lineId: randomUUID(),
        materialId,
        assetId,
        unitId,
        quantity,
        reason: d.reason,
        from: locationId,
        to: null,
        fromVersion: start,
        toVersion: 0,
      };
      const post = async (lines: unknown[]) =>
        (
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
            "CASE",
          )
        ).result.lines;
      if (d.kind === "REPORT_CASE") {
        checkVersion(start, d.expectedVersion);
        if (d.measurementId) {
          if (isolation || !["SHORTAGE", "SURPLUS"].includes(category))
            invalid();
          // Only an outstanding difference on the latest sheet can be referred.
          // The location, actor scope and live balance version were checked above.
          const [basis] = await tx.$queryRaw<unknown[]>`SELECT 1
            FROM count_zone z JOIN count_line x ON x.tenant_id=z.tenant_id AND x.event_id=z.event_id
            WHERE z.tenant_id=${t}::uuid AND z.location_id=${locationId}::uuid AND z.stage='RECONCILING'
              AND z.event_id=${d.measurementId}::uuid AND x.material_id=${materialId}::uuid
              AND x.asset_id IS NOT DISTINCT FROM ${assetId}::uuid AND x.stock_version=${start}::int
              AND x.actual-x.expected=${quantity}::numeric * (CASE WHEN ${category}::text='SHORTAGE' THEN -1 ELSE 1 END)`;
          if (!basis) conflict();
        }
        if (category === "SHORTAGE") {
          const [pending] = await tx.$queryRaw<
            unknown[]
          >`SELECT 1 FROM brigade_segment WHERE tenant_id=${t}::uuid AND location_id=${locationId}::uuid AND material_id=${materialId}::uuid AND asset_id IS NOT DISTINCT FROM ${assetId}::uuid AND kind='EXPENSE' AND remaining>0 LIMIT 1`;
          if (pending) conflict();
        }
        if (category === "SURPLUS") {
          const [open] = await tx.$queryRaw<
            unknown[]
          >`SELECT 1 FROM stock_case_state WHERE tenant_id=${t}::uuid AND location_id=${locationId}::uuid AND material_id=${materialId}::uuid AND asset_id IS NOT DISTINCT FROM ${assetId}::uuid AND category='SURPLUS' AND stage NOT IN ('RESOLVED','CLOSED')`;
          if (open) conflict();
        }
        let caseLocation = locationId;
        let hold: string | null = null;
        if (isolation) {
          if (
            category !== "DAMAGE" ||
            assetId ||
            !["ZONE", "TEMP"].includes(a.kind) ||
            !b ||
            b.kind !== "QUARANTINE" ||
            b.warehouse !== a.warehouse ||
            b.holder !== user ||
            a.project !== b.project
          )
            invalid();
          if (a.pending || b.pending) conflict();
          // The damaged quantity is held at the destination. Moving and opening the case are atomic.
          const isolated = await balance(b.id);
          const facts = await post([
            { ...line, kind: "MOVE", to: b.id, toVersion: isolated },
            {
              ...line,
              lineId: randomUUID(),
              kind: "HOLD",
              from: b.id,
              fromVersion: isolated + 1,
            },
          ]);
          caseLocation = b.id;
          hold = facts[1]?.factId ?? null;
          if (!hold) conflict();
        } else if (category !== "SURPLUS") {
          hold = (await post([{ ...line, kind: "HOLD" }]))[0]?.factId ?? null;
        }
        if (
          !(await tx.$executeRaw`INSERT INTO stock_case(tenant_id,id,location_id,material_id,unit_id,asset_id,category,quantity,reporter_id,holder_id,document,reason,evidence,hold_id,measurement_id) VALUES(${t}::uuid,${id}::uuid,${caseLocation}::uuid,${materialId}::uuid,${unitId}::uuid,${assetId}::uuid,${category},${quantity}::numeric,${user}::uuid,${holder}::uuid,${d.document},${d.reason},${d.evidence},${hold}::uuid,${d.measurementId ?? null}::uuid) ON CONFLICT DO NOTHING`)
        )
          conflict();
      } else {
        if (!s) deny();
        const action =
          d.kind === "DECIDE_CASE"
            ? d.approve
              ? "APPROVE"
              : "RETURN"
            : d.kind;
        const proposal = d.kind === "INVESTIGATE" ? d : null;
        const choice = proposal ? proposal.resolution : s.resolution;
        // A new count must explain intervening movements before a surplus is booked.
        if (
          choice === "ADJUST" &&
          (d.kind === "POST_CASE" || (d.kind === "DECIDE_CASE" && d.approve)) &&
          start !== s.stockVersion
        )
          conflict();
        if (d.kind === "ASSIGN_REVIEWER") {
          if (s.stage !== "OPEN" || s.reviewerId === d.reviewerId) conflict();
        } else if (d.kind === "INVESTIGATE") {
          if (s.stage !== "OPEN") conflict();
          const allowed: Record<string, string[]> = {
            SHORTAGE: ["FOUND", "RELOCATE", "WRITE_OFF"],
            SURPLUS: ["DISMISS", "ADJUST"],
            DAMAGE:
              a.kind === "QUARANTINE"
                ? assetId
                  ? ["WRITE_OFF", "DISMISS"]
                  : ["RELOCATE", "WRITE_OFF", "DISMISS"]
                : ["QUARANTINE", "DISMISS"],
            DOCUMENT: ["REVERSE", "DISMISS"],
          };
          if (
            !allowed[category]?.includes(d.resolution) ||
            ["RELOCATE", "QUARANTINE"].includes(d.resolution) !== !!target ||
            (d.resolution === "REVERSE") !== !!d.originalId
          )
            invalid();
          if (d.originalId) {
            const [origin] = await tx.$queryRaw<
              unknown[]
            >`SELECT 1 FROM inventory_fact f JOIN inventory_fact first_line ON first_line.tenant_id=f.tenant_id AND first_line.document_id=f.document_id JOIN supply_external x ON x.tenant_id=first_line.tenant_id AND x.fact_id=first_line.id WHERE f.tenant_id=${t}::uuid AND f.id=${d.originalId}::uuid AND f.kind='RECEIPT' AND f.to_id=${locationId}::uuid AND f.material_id=${materialId}::uuid AND f.asset_id IS NOT DISTINCT FROM ${assetId}::uuid AND f.quantity>=${quantity}::numeric+coalesce((SELECT sum(quantity) FROM inventory_fact WHERE tenant_id=f.tenant_id AND correction_of=f.id),0)`;
            if (!origin) invalid();
          }
        } else if (d.kind === "DECIDE_CASE") {
          if (
            !["INVESTIGATING", "ESCALATED"].includes(s.stage) &&
            (d.approve || s.stage !== "RESOLUTION_APPROVED")
          )
            conflict();
        } else if (
          d.kind === "POST_CASE"
            ? s.stage !== "RESOLUTION_APPROVED"
            : s.stage !== "RESOLVED"
        )
          conflict();
        if (
          target &&
          (proposal || d.kind === "POST_CASE") &&
          (!b ||
            a.id === b.id ||
            a.pending ||
            b.pending ||
            a.warehouse !== b.warehouse ||
            (choice === "QUARANTINE"
              ? b.kind !== "QUARANTINE"
              : a.kind === "BRIGADE" ||
                b.holder !== a.holder ||
                a.project !== b.project ||
                !["ZONE", "TEMP"].includes(b.kind)))
        )
          invalid();
        let release: string | null = null,
          fact: string | null = null;
        if (d.kind === "POST_CASE") {
          const lines = [];
          if (s.holdId)
            lines.push({ ...line, kind: "RELEASE", holdId: s.holdId });
          const next = {
            ...line,
            lineId: randomUUID(),
            fromVersion: start + lines.length,
          };
          if (choice === "WRITE_OFF") lines.push({ ...next, kind: "DISPOSAL" });
          if (choice === "ADJUST")
            lines.push({
              ...next,
              kind: "RECEIPT",
              from: null,
              fromVersion: 0,
              to: locationId,
              toVersion: start,
            });
          if (choice === "REVERSE")
            lines.push({
              ...next,
              kind: "CORRECTION",
              correctionOf: s.originalId,
            });
          if (target)
            lines.push({
              ...next,
              kind: "MOVE",
              to: target,
              toVersion: await balance(target),
            });
          const facts = lines.length ? await post(lines) : [];
          if (s.holdId) release = facts[0]?.factId ?? null;
          fact = facts[s.holdId ? 1 : 0]?.factId ?? null;
        }
        await tx.$executeRaw`INSERT INTO stock_case_event(tenant_id,case_id,id,version,action,actor_id,document,reason,evidence,stock_version,resolution,original_id,target_id,release_id,fact_id,reviewer_id) VALUES(${t}::uuid,${id}::uuid,${eventId}::uuid,${version},${action},${user}::uuid,${d.document},${d.reason},${proposal?.evidence ?? null},${proposal ? start : null}::integer,${proposal?.resolution ?? null},${proposal?.originalId ?? null}::uuid,${proposal?.targetId ?? null}::uuid,${release}::uuid,${fact}::uuid,${d.kind === "ASSIGN_REVIEWER" ? d.reviewerId : null}::uuid)`;
      }
      return {
        factId: s ? eventId : id,
        result: transfersReceipt.parse({
          id,
          version,
          outcome: d.kind,
          quantity,
        }),
      };
    },
  });
}
