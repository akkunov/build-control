import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  normalizeInventoryNumber,
  type transfersCommand,
  transfersReceipt,
} from "@build-control/contracts/access";
import { executeCommand } from "../../common/command.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { checkVersion, CommandError } from "../../common/command.js";
import { memberships, lockActors, type Identity } from "../access/service.js";
import { scope } from "./custody.js";
type Tx = Prisma.TransactionClient;
type Member = Awaited<ReturnType<typeof memberships>>[number];
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}

export async function registerAsset(
  tx: Tx,
  actor: string,
  d: {
    kind: "REGISTER_ASSET" | "EXTERNAL";
    tenantId: string;
    materialId: string;
    locationId: string;
    assetId: string | null;
    expectedVersion: number;
    inventoryNumber?: string | undefined;
    kit?: string | undefined;
    document: string;
    reason: string;
  },
) {
  const t = d.tenantId;
  if (d.kind === "REGISTER_ASSET") {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${t}::uuid::text,67812))`;
    const [locked] = await tx.$queryRaw<
      unknown[]
    >`SELECT 1 FROM count_zone WHERE tenant_id=${t}::uuid AND location_id=${d.locationId}::uuid AND step='LOCK_ZONE'`;
    if (locked) conflict();
  }
  const [position] = await tx.$queryRaw<
    { individual: boolean; version: number }[]
  >`SELECT (c.usage_type='RETURNABLE' AND c.tracking_mode='INDIVIDUAL') AS individual,b.version FROM catalog_material c JOIN inventory_balance b ON b.tenant_id=c.tenant_id AND b.material_id=c.id WHERE c.tenant_id=${t}::uuid AND c.id=${d.materialId}::uuid AND b.location_id=${d.locationId}::uuid AND b.asset_id IS NOT DISTINCT FROM ${d.assetId}::uuid AND b.physical>0 FOR UPDATE OF c`;
  if (!position) conflict();
  if (!position.individual) {
    if (d.kind === "REGISTER_ASSET" || d.inventoryNumber || d.kit) invalid();
    return;
  }
  if (!d.assetId || !d.inventoryNumber || !d.kit) invalid();
  if (d.kind === "REGISTER_ASSET")
    checkVersion(position.version, d.expectedVersion);
  const number = normalizeInventoryNumber(d.inventoryNumber);
  if (!number || number.length > 160) invalid();
  if (
    !(await tx.$executeRaw`INSERT INTO equipment_asset(tenant_id,asset_id,material_id,inventory_number,kit,document,reason,actor_id) VALUES(${t}::uuid,${d.assetId}::uuid,${d.materialId}::uuid,${number},${d.kit},${d.document},${d.reason},${actor}::uuid) ON CONFLICT DO NOTHING`)
  )
    conflict();
}

export function handleLoan(
  db: PrismaClient,
  actor: Identity,
  d: Extract<
    z.infer<typeof transfersCommand>,
    {
      kind:
        | "REQUEST_RETURN"
        | "EXTEND_LOAN"
        | "REQUEST_EXTENSION"
        | "APPROVE_EXTENSION"
        | "REJECT_EXTENSION";
    }
  >,
  correlationId: string,
) {
  const t = d.tenantId;
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    commandKey: d.commandKey,
    operation: "equipment." + d.kind,
    scopeId: d.loanId,
    payload: d,
    correlationId,
    parseResult: (v) => transfersReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [actor.actorId]);
      const member = (await memberships(tx, actor, t)).find(
        (m) =>
          m.role ===
          (d.kind === "REQUEST_RETURN"
            ? "WH"
            : d.kind === "REQUEST_EXTENSION"
              ? "BRG"
              : "ENG"),
      );
      if (!member) throw new CommandError(403, "FORBIDDEN");
      const [valid] = await tx.$queryRaw<
        unknown[]
      >`SELECT 1 FROM equipment_loan l JOIN stock_location a ON a.tenant_id=l.tenant_id AND a.id=l.location_id
 JOIN project p ON p.tenant_id=a.tenant_id AND p.id=a.project_id WHERE l.tenant_id=${t}::uuid AND l.id=${d.loanId}::uuid AND a.active AND a.successor_id IS NULL AND p.status='ACTIVE' AND ${scope(member, "a")} FOR SHARE OF p,a`;
      if (!valid) throw new CommandError(403, "FORBIDDEN");
      return member.role;
    },
    apply: async (tx) => {
      // The custody lock serializes requests, decisions, direct extensions and returns.
      const [loan] = await tx.$queryRaw<
        {
          version: number;
          quantity: string;
          due: string;
          today: string;
          document: string;
        }[]
      >`SELECT l.version,l.document,l.remaining::text AS quantity,l.due::text,(clock_timestamp() AT TIME ZONE 'Asia/Bishkek')::date::text AS today FROM equipment_loan l WHERE l.tenant_id=${t}::uuid AND l.id=${d.loanId}::uuid AND l.remaining>0 AND l.returning=0`;
      if (!loan) conflict();
      checkVersion(loan.version, d.expectedVersion);
      if (d.kind === "REQUEST_RETURN") {
        if (
          d.returnDue < loan.today ||
          d.returnDue >= loan.due ||
          d.document !== loan.document
        )
          invalid();
        const [existing] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM equipment_return_message
          WHERE tenant_id=${t}::uuid AND loan_id=${d.loanId}::uuid AND current_request`;
        if (existing) conflict();
        const factId = randomUUID();
        await tx.$executeRaw`INSERT INTO equipment_return_request(tenant_id,id,loan_id,loan_version,planned,requested,reason,actor_id)
          VALUES(${t}::uuid,${factId}::uuid,${d.loanId}::uuid,${loan.version}::integer,${loan.due}::date,${d.returnDue}::date,${d.reason},${actor.actorId}::uuid)`;
        return {
          factId,
          result: transfersReceipt.parse({
            id: factId,
            version: loan.version,
            outcome: d.kind,
            quantity: loan.quantity,
          }),
        };
      }
      const [pending] = await tx.$queryRaw<
        { id: string; requested: string; actor: string }[]
      >`
        SELECT id,requested_due::text AS requested,actor_id AS actor
        FROM equipment_extension_review WHERE tenant_id=${t}::uuid AND loan_id=${d.loanId}::uuid
          AND loan_version=${loan.version}::integer AND status='PENDING'`;
      let due: string;
      if ("requestId" in d) {
        if (!pending || pending.id !== d.requestId) conflict();
        if (pending.actor === actor.actorId)
          throw new CommandError(403, "FORBIDDEN");
        due = pending.requested;
      } else {
        if (pending) conflict();
        due = d.returnDue;
      }
      if (due <= loan.due || due < loan.today) invalid();
      const factId = randomUUID();
      const extend = d.kind === "EXTEND_LOAN" || d.kind === "APPROVE_EXTENSION";
      const version = loan.version + (extend ? 1 : 0);
      if (extend) {
        const extensionId = d.kind === "EXTEND_LOAN" ? factId : randomUUID();
        await tx.$executeRaw`INSERT INTO equipment_extension(tenant_id,loan_id,id,version,due,document,reason,actor_id) VALUES(${t}::uuid,${d.loanId}::uuid,${extensionId}::uuid,${version}::integer,${due}::date,${d.document},${d.reason},${actor.actorId}::uuid)`;
      }
      if (d.kind === "REQUEST_EXTENSION") {
        await tx.$executeRaw`INSERT INTO equipment_extension_request(tenant_id,id,loan_id,loan_version,current_due,requested_due,document,reason,actor_id)
          VALUES(${t}::uuid,${factId}::uuid,${d.loanId}::uuid,${loan.version}::integer,${loan.due}::date,${due}::date,${d.document},${d.reason},${actor.actorId}::uuid)`;
      } else if ("requestId" in d) {
        await tx.$executeRaw`INSERT INTO equipment_extension_decision(tenant_id,id,loan_id,request_id,approved,extension_version,document,reason,actor_id)
          VALUES(${t}::uuid,${factId}::uuid,${d.loanId}::uuid,${d.requestId}::uuid,${extend},${extend ? version : null}::integer,${d.document},${d.reason},${actor.actorId}::uuid)`;
      }
      return {
        factId,
        result: transfersReceipt.parse({
          id: d.kind === "REQUEST_EXTENSION" ? factId : d.loanId,
          version,
          outcome: d.kind,
          quantity: loan.quantity,
        }),
      };
    },
  });
}
export async function readEquipment(
  tx: Tx,
  t: string,
  roles: Member[],
  actorId: string,
) {
  const allowed = Prisma.join(
    roles.map((m) => scope(m, "a")),
    " OR ",
  );
  // Follow an instrument across the warehouses assigned to the viewer. Keep the
  // opposite endpoint hidden if it is outside those assignments.
  const historyScope = (alias: "src" | "dst" | "loc") =>
    Prisma.join(
      roles.map((m) =>
        m.role === "WH" || m.role === "DIR"
          ? scope(m, alias)
          : Prisma.sql`${Prisma.raw(alias)}.id=a.id`,
      ),
      " OR ",
    );
  const joins = Prisma.sql`JOIN catalog_material c ON c.tenant_id=b.tenant_id AND c.id=b.material_id AND c.usage_type='RETURNABLE'
 JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id
 JOIN stock_location a ON a.tenant_id=b.tenant_id AND a.id=b.location_id
 JOIN storage_warehouse w ON w.tenant_id=a.tenant_id AND w.id=a.warehouse_id
 LEFT JOIN project p ON p.tenant_id=a.tenant_id AND p.id=a.project_id
 JOIN iam_membership m ON m.tenant_id=a.tenant_id AND m.id=a.holder_id JOIN iam_user h ON h.id=m.user_id
 LEFT JOIN project_brigade crew ON crew.tenant_id=a.tenant_id AND crew.id=a.brigade_id
 LEFT JOIN equipment_asset e ON e.tenant_id=b.tenant_id AND e.asset_id=b.asset_id AND e.material_id=b.material_id`;
  const fields = Prisma.sql`b.material_id AS "materialId",b.asset_id AS "assetId",b.location_id AS "locationId",c.name,crew.label AS crew,u.symbol AS unit,e.inventory_number AS number,h.display_name AS holder,p.name AS project,concat_ws(' · ',p.name,w.name,a.name) AS location`;
  const history = Prisma.sql`coalesce((SELECT jsonb_agg(jsonb_build_object('kind',ev.kind,'document',ev.document,'reason',ev.reason,'actor',au.display_name,'location',loc.name,'passed',ev.passed,'due',ev.due::text,'at',to_char(ev.created_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI'),'qualification',ev.qualification,'inspector',iu.display_name) ORDER BY ev.version DESC)
 FROM equipment_service_event ev JOIN iam_user au ON au.id=ev.actor_id JOIN stock_location loc ON loc.tenant_id=ev.tenant_id AND loc.id=ev.location_id
 LEFT JOIN iam_membership im ON im.tenant_id=ev.tenant_id AND im.id=ev.inspector_id LEFT JOIN iam_user iu ON iu.id=im.user_id
 WHERE ev.tenant_id=e.tenant_id AND ev.asset_id=e.asset_id AND (${historyScope("loc")})),'[]') AS "serviceHistory"`;
  const movements = (alias: "b" | "e") => {
    const item = Prisma.raw(alias);
    return Prisma.sql` coalesce((SELECT jsonb_agg(jsonb_build_object('document',coalesce(dispatch.document,d.reference),'at',to_char(d.posted_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI'),'from',src.name,'to',dst.name,'kind',f.kind,'quantity',f.quantity::text) ORDER BY d.posted_at DESC,f.id)
 FROM inventory_fact f JOIN inventory_document d ON d.tenant_id=f.tenant_id AND d.id=f.document_id
 LEFT JOIN supply_dispatch dispatch ON dispatch.tenant_id=d.tenant_id AND dispatch.id=d.source_id
 LEFT JOIN stock_location src ON src.tenant_id=f.tenant_id AND src.id=f.from_id AND (${historyScope("src")})
 LEFT JOIN stock_location dst ON dst.tenant_id=f.tenant_id AND dst.id=f.to_id AND (${historyScope("dst")})
 WHERE f.tenant_id=${item}.tenant_id AND f.material_id=${item}.material_id AND f.asset_id IS NOT DISTINCT FROM ${item}.asset_id AND f.kind NOT IN ('HOLD','RELEASE')
 AND (${item}.asset_id IS NOT NULL AND (src.id IS NOT NULL OR dst.id IS NOT NULL) OR a.id IN(f.from_id,f.to_id))),'[]') AS history`;
  };
  const retiredEquipment =
    await tx.$queryRaw`SELECT e.asset_id AS "assetId",c.name,e.inventory_number AS number,decision.document,decision.reason,a.name AS location,to_char(post.created_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI') AS at,u.symbol AS unit,${history},${movements("e")}
 FROM stock_case_state s JOIN stock_case_event post ON post.tenant_id=s.tenant_id AND post.case_id=s.id AND post.action='POST_CASE'
 JOIN stock_case_event decision ON decision.tenant_id=s.tenant_id AND decision.case_id=s.id AND decision.version=post.version-1 AND decision.action='APPROVE'
 JOIN stock_location a ON a.tenant_id=s.tenant_id AND a.id=s.location_id JOIN equipment_asset e ON e.tenant_id=s.tenant_id AND e.asset_id=s.asset_id JOIN catalog_material c ON c.tenant_id=e.tenant_id AND c.id=e.material_id JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id
 WHERE s.tenant_id=${t}::uuid AND s.resolution='WRITE_OFF' AND (${allowed}) ORDER BY post.created_at DESC`;
  const director = roles.find((m) => m.role === "DIR");
  const candidate = Prisma.sql`candidate.id`;
  const eligible = Prisma.join(
    (["DIR", "ENG", "WH"] as const).map(
      (role) =>
        Prisma.sql`(r.role=${role} AND ${scope({ role, id: candidate }, "a")})`,
    ),
    " OR ",
  );
  const equipment = await tx.$queryRaw`SELECT ${fields},a.kind,b.version,e.kit,
 EXISTS (SELECT 1 FROM count_zone z WHERE z.tenant_id=a.tenant_id AND z.location_id=a.id AND z.step='LOCK_ZONE') AS counting,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',candidate.id,'name',person.display_name) ORDER BY person.display_name,candidate.id)
 FROM iam_membership candidate JOIN iam_user person ON person.id=candidate.user_id AND person.is_active
 WHERE candidate.tenant_id=a.tenant_id AND candidate.is_active AND candidate.id<>${director?.id ?? null}::uuid AND e.asset_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM iam_membership_role r WHERE r.tenant_id=candidate.tenant_id AND r.membership_id=candidate.id AND (${eligible}))), '[]') AS inspectors,
 coalesce(a.holder_id=${roles.find((m) => m.role === "WH")?.id ?? null}::uuid AND a.active AND a.successor_id IS NULL AND a.kind IN ('ZONE','TEMP','SERVICE','QUARANTINE'),false) AS "canService",
 coalesce(tech.inspector_id=${roles[0]!.id}::uuid AND a.kind NOT IN ('TRANSIT','SERVICE'),false) AS "canInspect",
 coalesce(tech.version,0) AS "technicalVersion",tech.condition,tech.due::text AS "inspectionDue",coalesce(tech.overdue,false) AS "inspectionOverdue",(a.kind IN ('SERVICE','QUARANTINE','TRANSIT') OR coalesce(tech.blocked,false)) AS blocked,inspector.display_name AS inspector,${history},b.physical::text,b.held::text,
 ${movements("b")}
 FROM inventory_balance b ${joins}
 LEFT JOIN equipment_condition tech ON tech.tenant_id=e.tenant_id AND tech.asset_id=e.asset_id
 LEFT JOIN iam_membership insp ON insp.tenant_id=tech.tenant_id AND insp.id=tech.inspector_id LEFT JOIN iam_user inspector ON inspector.id=insp.user_id WHERE b.tenant_id=${t}::uuid AND b.physical>0 AND (${allowed}) ORDER BY c.name,e.inventory_number,a.name,a.id`;
  function loanScope(role: "BRG" | "ENG" | "WH") {
    const member = roles.find((m) => m.role === role);
    return member
      ? Prisma.sql`(a.active AND a.successor_id IS NULL AND p.status='ACTIVE' AND b.remaining>0 AND b.returning=0 AND ${scope(member, "a")})`
      : Prisma.sql`false`;
  }
  const loans = await tx.$queryRaw`SELECT ${fields},b.id,b.document,e.kit,
 (statement_timestamp() AT TIME ZONE 'Asia/Bishkek')::date::text AS today,
 coalesce(${loanScope("WH")} AND b.due>(statement_timestamp() AT TIME ZONE 'Asia/Bishkek')::date
   AND NOT EXISTS(SELECT 1 FROM equipment_return_message r WHERE r.tenant_id=b.tenant_id AND r.loan_id=b.id AND r.current_request),false) AS "canRequestReturn",
 coalesce((SELECT jsonb_agg(jsonb_build_object('requested',r.requested::text,'planned',r.planned::text,'current',r.current_request,'actor',u.display_name,'reason',r.reason,'at',to_char(r.recorded_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI')) ORDER BY r.recorded_at DESC,r.id)
   FROM equipment_return_message r JOIN iam_user u ON u.id=r.actor_id WHERE r.tenant_id=b.tenant_id AND r.loan_id=b.id),'[]') AS "earlyReturns",
 b.quantity::text,b.remaining::text,b.returning::text,b.due::text,b.original_due::text AS "originalDue",b.version,
 coalesce(${loanScope("BRG")},false) AS "canRequestExtension",coalesce(${loanScope("ENG")},false) AS "canExtend",
 coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',r.id,'currentDue',r.current_due::text,'requestedDue',r.requested_due::text,'document',r.document,
   'actor',author.display_name,'reason',r.reason,'at',to_char(r.recorded_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI'),
   'status',r.status,'reviewer',reviewer.display_name,'decisionReason',r.decision_reason,
   'decidedAt',to_char(r.decided_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI'),
   'canDecide',coalesce(r.status='PENDING' AND r.actor_id<>${actorId}::uuid AND ${loanScope("ENG")},false))
   ORDER BY r.recorded_at DESC,r.id)
   FROM equipment_extension_review r JOIN iam_user author ON author.id=r.actor_id
   LEFT JOIN iam_user reviewer ON reviewer.id=r.reviewer_id
   WHERE r.tenant_id=b.tenant_id AND r.loan_id=b.id),'[]') AS requests,
 coalesce((SELECT jsonb_agg(jsonb_build_object('due',e.due::text,'document',e.document,'reason',e.reason,'actor',u.display_name) ORDER BY e.version)
 FROM equipment_extension e JOIN iam_user u ON u.id=e.actor_id WHERE e.tenant_id=b.tenant_id AND e.loan_id=b.id),'[]') AS extensions,
 (b.remaining>0 AND b.due<(clock_timestamp() AT TIME ZONE 'Asia/Bishkek')::date) AS overdue
 FROM equipment_loan b ${joins} WHERE b.tenant_id=${t}::uuid AND (${allowed}) ORDER BY (b.remaining>0) DESC,b.due,b.id`;
  return { equipment, loans, retiredEquipment };
}

export function openLoans(t: string, p: string, actor: string) {
  return Prisma.sql`SELECT l.id,c.name,l.document AS detail,trim_scale(l.remaining)::text AS amount,u.symbol AS unit,l.due::text,l.version,
 CASE WHEN l.returning>0 THEN 'RETURNING' WHEN r.actor_id=${actor}::uuid THEN 'INDEPENDENT'
 WHEN r.id IS NOT NULL THEN 'PENDING' ELSE 'READY' END AS status
 FROM equipment_loan l JOIN stock_location a ON a.tenant_id=l.tenant_id AND a.id=l.location_id
 JOIN catalog_material c ON c.tenant_id=l.tenant_id AND c.id=l.material_id AND c.usage_type='RETURNABLE'
 JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id
 LEFT JOIN equipment_extension_review r ON r.tenant_id=l.tenant_id AND r.loan_id=l.id AND r.loan_version=l.version AND r.status='PENDING'
 WHERE l.tenant_id=${t}::uuid AND a.project_id=${p}::uuid AND a.active AND l.remaining>0`;
}
