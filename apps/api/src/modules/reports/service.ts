import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { reportsPage, reportsQuery } from "@build-control/contracts/access";
import { CommandError } from "../../common/command.js";
import { memberships, type Identity } from "../access/service.js";
import { scope } from "../transfers/custody.js";
const sql = Prisma.sql;
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}

export async function readReports(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const parsed = reportsQuery.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    t = d.tenantId;
  if (
    (d.from &&
      (!["R03", "R04", "R05"].includes(d.report) ||
        (d.through && d.from > d.through))) ||
    (d.movement && d.report !== "R03") ||
    (d.throughTime && !d.through) ||
    (d.snapshot && !d.asOf) ||
    (d.selection &&
      (!d.snapshot ||
        d.selection.some((index, i, all) => index <= (all[i - 1] ?? -1)))) ||
    (d.export && !d.asOf)
  )
    invalid();
  return db.$transaction(
    async (tx) => {
      const roles = (await memberships(tx, actor, t)).filter(
        (member) => !d.viewRole || member.role === d.viewRole,
      );
      if (!roles.length) deny();
      const director = roles.some((x) => x.role === "DIR");
      const allowed = Prisma.join(
        roles.map((m) => scope(m, "a")),
        " OR ",
      );
      // Cut off by posting time, not a backdated business date. Preserve microseconds on export.
      const [clock] = await tx.$queryRaw<
        { asOf: string; localTime: string; day: string }[]
      >`SELECT to_char(stamp AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "asOf",to_char(stamp AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI:SS') AS "localTime",(stamp AT TIME ZONE 'Asia/Bishkek')::date::text AS day
 FROM (SELECT least(transaction_timestamp(),${d.asOf ?? null}::timestamptz,
 ((${d.through ?? null}::date+coalesce(${d.throughTime ?? null}::time,time '23:59:59')) AT TIME ZONE 'Asia/Bishkek')
 +interval '1 second'-interval '1 microsecond') stamp) q`;
      if (!clock || (d.from && d.from > clock.day)) invalid();
      const cutoff = sql`${clock.asOf}::timestamptz`,
        start = sql`coalesce(${d.from ?? null}::date::timestamp AT TIME ZONE 'Asia/Bishkek','-infinity'::timestamptz)`;
      const visible = sql`WITH visible AS (
 SELECT a.*,w.name AS warehouse,p.name AS project,br.label AS brigade,coalesce(h.display_name,'—') AS holder
 FROM stock_location a JOIN storage_warehouse w ON w.tenant_id=a.tenant_id AND w.id=a.warehouse_id
 LEFT JOIN project p ON p.tenant_id=a.tenant_id AND p.id=a.project_id
 LEFT JOIN project_brigade br ON br.tenant_id=a.tenant_id AND br.id=a.brigade_id
 LEFT JOIN LATERAL (SELECT holder_id FROM storage_event e WHERE e.tenant_id=a.tenant_id AND e.target_id=a.id AND e.occurred_at<=${cutoff} ORDER BY version DESC LIMIT 1) e ON true
 LEFT JOIN iam_membership m ON m.tenant_id=a.tenant_id AND m.id=e.holder_id LEFT JOIN iam_user h ON h.id=m.user_id
 WHERE a.tenant_id=${t}::uuid AND (${allowed}))`;
      const locations = await tx.$queryRaw<
        { id: string; warehouseId: string; projectId: string | null }[]
      >`${visible} SELECT id,name,warehouse_id AS "warehouseId",warehouse,project_id AS "projectId",project,brigade FROM visible ORDER BY warehouse,name,id`;
      const selected = locations.filter(
        (l) =>
          (!d.locationId || d.locationId === l.id) &&
          (!d.warehouseId || d.warehouseId === l.warehouseId) &&
          (!d.projectId || d.projectId === l.projectId),
      );
      if (
        !selected.length &&
        (!director || d.locationId || d.warehouseId || d.projectId)
      )
        deny();
      const materials = await tx.$queryRaw<
        { id: string }[]
      >`${visible}, used AS (
 SELECT l.material_id FROM inventory_legs l JOIN visible a ON a.id=l.location_id AND a.tenant_id=l.tenant_id JOIN inventory_fact f ON f.tenant_id=l.tenant_id AND f.id=l.id JOIN inventory_document doc ON doc.tenant_id=f.tenant_id AND doc.id=f.document_id WHERE doc.posted_at<=transaction_timestamp()
 UNION SELECT r.material_id FROM consumption_report r JOIN visible a ON a.tenant_id=r.tenant_id AND a.id=r.location_id WHERE r.created_at<=transaction_timestamp()
 UNION SELECT x.material_id FROM count_event e JOIN visible a ON a.tenant_id=e.tenant_id AND a.id=e.location_id JOIN count_line x ON x.tenant_id=e.tenant_id AND x.event_id=e.id WHERE e.kind='COUNT_ZONE' AND e.created_at<=transaction_timestamp())
 SELECT c.id,c.name FROM used JOIN catalog_material c ON c.tenant_id=${t}::uuid AND c.id=used.material_id ORDER BY c.name,c.id`;
      if (d.materialId && !materials.some((x) => x.id === d.materialId)) deny();
      const material = sql`${d.materialId ?? null}::uuid`;
      const base = sql`${visible},places AS (SELECT * FROM visible WHERE (${d.locationId ?? null}::uuid IS NULL OR id=${d.locationId ?? null}::uuid) AND (${d.warehouseId ?? null}::uuid IS NULL OR warehouse_id=${d.warehouseId ?? null}::uuid) AND (${d.projectId ?? null}::uuid IS NULL OR project_id=${d.projectId ?? null}::uuid))`;
      const facts = sql`, facts AS (
 SELECT f.*,doc.posted_at,coalesce(dispatch.document,doc.reference) ref,
 CASE WHEN f.kind<>'MOVE' THEN f.kind WHEN dst.kind='TRANSIT' THEN 'TRANSIT'
 WHEN src.kind='TRANSIT' AND dst.kind IN ('ZONE','TEMP') THEN 'RETURN'
 WHEN dst.kind='BRIGADE' AND delivery.id IS NOT NULL THEN 'ISSUE'
 ELSE 'TRANSFER' END AS action,
 concat_ws(' → ',src.name,dst.name) route
 FROM inventory_fact f JOIN inventory_document doc ON doc.tenant_id=f.tenant_id AND doc.id=f.document_id
 LEFT JOIN visible src ON src.id=f.from_id LEFT JOIN visible dst ON dst.id=f.to_id
 LEFT JOIN supply_dispatch dispatch ON dispatch.tenant_id=f.tenant_id AND dispatch.id=doc.source_id
 LEFT JOIN supply_delivery delivery ON delivery.tenant_id=f.tenant_id AND delivery.fact_id=f.id
 WHERE f.tenant_id=${t}::uuid AND doc.posted_at<=${cutoff} AND (${material} IS NULL OR f.material_id=${material}) AND (src.id IS NOT NULL OR dst.id IS NOT NULL))`;
      const fields = sql`a.id AS "locationId",c.id AS "materialId",c.name AS material,u.symbol AS unit,a.holder`;
      const catalog = sql`JOIN catalog_material c ON c.tenant_id=a.tenant_id AND c.id=r.material_id JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id`;
      const stamp = (v: Prisma.Sql) =>
        sql`to_char(${v} AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI:SS')`;
      const metric = (key: string, v: Prisma.Sql) =>
        sql`jsonb_build_object('key',${key}::text,'value',trim_scale(${v})::text)`;
      const at = stamp(sql`r.posted_at`);
      const movementDoc = sql`jsonb_build_object('id',r.document_id,'ref',r.ref,'kind',r.action,'at',${at},'quantity',r.quantity::text,'note',r.route)`;
      let query: Prisma.Sql;
      if (d.report === "R03") {
        query = sql`${base}${facts} SELECT ${fields},coalesce(asset.inventory_number,r.asset_id::text) asset,r.action status,r.route description,${at} date,jsonb_build_array(${metric("quantity", sql`r.quantity`)}) measures,jsonb_build_array(${movementDoc}) documents
 FROM facts r JOIN places a ON a.id=coalesce((SELECT id FROM places WHERE id=r.to_id),r.from_id) ${catalog}
 LEFT JOIN equipment_asset asset ON asset.tenant_id=r.tenant_id AND asset.asset_id=r.asset_id AND asset.registered_at<=${cutoff}
 WHERE r.posted_at>=${start} AND (${d.movement ?? null}::text IS NULL OR r.action=${d.movement ?? null}) ORDER BY r.posted_at DESC,r.id`;
      } else if (d.report === "R04") {
        query = sql`${base} SELECT ${fields},null::text asset,concat_ws(' · ',work.label,x.segment,work_unit.symbol) description,${stamp(sql`r.created_at`)} date,
 CASE WHEN r.quantity>q.posted+q.released THEN 'PENDING' WHEN q.posted=0 THEN 'RETURNED' ELSE 'POSTED' END status,
 jsonb_build_array(${metric("declared", sql`r.quantity`)},${metric("posted", sql`q.posted`)},${metric("pending", sql`r.quantity-q.posted-q.released`)},${metric("returned", sql`q.released`)},${metric("allowance", sql`r.allowance`)},${metric("deviation", sql`q.posted-r.allowance`)},
 ${metric("deviationPercent", sql`round(100*(q.posted-r.allowance)/nullif(r.allowance,0),2)`)},${metric("revision", sql`n.revision::numeric`)},${metric("rate", sql`n.rate`)} ) measures,
 jsonb_build_array(jsonb_build_object('id',r.id,'ref',r.submission_id,'kind','DECLARED','at',${stamp(sql`r.created_at`)},'quantity',r.quantity::text,'note',r.reason))||q.docs documents
 FROM consumption_report r JOIN places a ON a.tenant_id=r.tenant_id AND a.id=r.location_id ${catalog}
 JOIN project_assignment x ON x.tenant_id=r.tenant_id AND x.id=r.assignment_id AND x.project_id=r.project_id
 JOIN project_plan_line plan ON plan.tenant_id=x.tenant_id AND plan.project_id=x.project_id AND plan.id=x.line_id
 JOIN project_work_type work ON work.tenant_id=plan.tenant_id AND work.id=plan.work_type_id
 JOIN catalog_measurement_unit work_unit ON work_unit.tenant_id=plan.tenant_id AND work_unit.id=plan.unit_id
 LEFT JOIN material_norm n ON n.tenant_id=r.tenant_id AND n.id=r.norm_id
 CROSS JOIN LATERAL (SELECT coalesce(sum(e.quantity) FILTER(WHERE e.kind='VERIFY'),0) posted,coalesce(sum(e.quantity) FILTER(WHERE e.kind='PRESENT'),0) released,
 coalesce(jsonb_agg(jsonb_build_object('id',coalesce(doc.id,e.id),'ref',coalesce(doc.reference,e.id::text),'kind',e.kind,'at',${stamp(sql`e.created_at`)},'quantity',e.quantity::text,'note',e.reason) ORDER BY e.version),'[]') docs
 FROM consumption_event e LEFT JOIN inventory_fact f ON f.tenant_id=e.tenant_id AND f.id=e.fact_id LEFT JOIN inventory_document doc ON doc.tenant_id=f.tenant_id AND doc.id=f.document_id
 WHERE e.tenant_id=r.tenant_id AND e.report_id=r.id AND e.created_at<=${cutoff})q
 WHERE r.created_at BETWEEN ${start} AND ${cutoff} AND (${material} IS NULL OR r.material_id=${material}) ORDER BY r.created_at DESC,r.id`;
      } else if (d.report === "R05") {
        query = sql`${base}, attempts AS (SELECT DISTINCT ON(e.session_id,e.location_id) e.* FROM count_event e JOIN places a ON a.tenant_id=e.tenant_id AND a.id=e.location_id WHERE e.created_at<=${cutoff} AND e.kind='COUNT_ZONE' ORDER BY e.session_id,e.location_id,e.version DESC)
 SELECT ${fields},coalesce(asset.inventory_number,r.asset_id::text) asset,s.document description,${stamp(sql`e.created_at`)} date,
 CASE WHEN fin.kind='ABORT_COUNT' THEN 'ABORTED' WHEN fin.kind='CONFIRM_COUNT' THEN 'CONFIRMED' WHEN r.actual<>r.expected AND s.mode<>'OPENING' THEN 'RECONCILING' ELSE 'PENDING' END status,
 jsonb_build_array(${metric("expected", sql`r.expected`)},${metric("actual", sql`r.actual`)},${metric("deviation", sql`r.actual-r.expected`)},${metric("pending", sql`r.pending`)},${metric("reserved", sql`r.held`)}) measures,
 (SELECT jsonb_agg(jsonb_build_object('id',v.id,'ref',v.document,'kind',v.kind,'at',${stamp(sql`v.created_at`)},'quantity',y.actual::text,'note',coalesce(y.finding_note,v.reason)) ORDER BY v.version) FROM count_event v LEFT JOIN count_line y ON y.tenant_id=v.tenant_id AND y.event_id=v.id AND y.material_id=r.material_id AND y.asset_id IS NOT DISTINCT FROM r.asset_id WHERE v.tenant_id=e.tenant_id AND v.session_id=e.session_id AND (v.location_id IS NULL OR v.location_id=e.location_id) AND v.created_at<=${cutoff})
 ||coalesce((SELECT jsonb_agg(jsonb_build_object('id',sc.id,'ref',sc.document,'kind',sc.category,'at',${stamp(sql`sc.created_at`)},'quantity',sc.quantity::text,'note',null) ORDER BY sc.created_at,sc.id)
 FROM stock_case sc WHERE sc.tenant_id=e.tenant_id AND sc.measurement_id=e.id AND sc.location_id=e.location_id
 AND sc.material_id=r.material_id AND sc.asset_id IS NOT DISTINCT FROM r.asset_id AND sc.created_at<=${cutoff}),'[]') documents
 FROM attempts e JOIN count_line r ON r.tenant_id=e.tenant_id AND r.event_id=e.id JOIN places a ON a.id=e.location_id ${catalog}
 LEFT JOIN equipment_asset asset ON asset.tenant_id=r.tenant_id AND asset.asset_id=r.asset_id AND asset.registered_at<=${cutoff}
 JOIN count_event s ON s.tenant_id=e.tenant_id AND s.id=e.session_id LEFT JOIN count_event fin ON fin.tenant_id=s.tenant_id AND fin.session_id=s.id AND fin.kind IN ('CONFIRM_COUNT','ABORT_COUNT') AND fin.created_at<=${cutoff}
 WHERE e.created_at>=${start} AND (${material} IS NULL OR r.material_id=${material}) ORDER BY e.created_at DESC,e.id,c.id,r.asset_id`;
      } else {
        const equipment = d.report === "R06";
        const group =
          d.report === "R01"
            ? sql`a.kind<>'BRIGADE'`
            : d.report === "R02"
              ? sql`a.kind='BRIGADE'`
              : sql`c.usage_type='RETURNABLE'`;
        query = sql`${base}${facts}, totals AS (
 SELECT l.location_id,l.material_id,l.asset_id,sum(l.physical) physical,sum(l.held) held,coalesce(sum(l.held) FILTER(WHERE reservation.id IS NOT NULL),0) reserved,
 coalesce(sum(l.held) FILTER(WHERE allocation.id IS NOT NULL),0) allocated,
 coalesce(sum(l.held) FILTER(WHERE allocation.kind='EXPENSE'),0) pending,
 jsonb_agg(${movementDoc} ORDER BY r.posted_at DESC,r.id) docs
 FROM facts r JOIN inventory_legs l ON l.tenant_id=r.tenant_id AND l.id=r.id JOIN places a ON a.id=l.location_id
 LEFT JOIN supply_reservation_event reservation ON reservation.tenant_id=l.tenant_id AND reservation.fact_id=l.id
 LEFT JOIN brigade_allocation allocation ON allocation.tenant_id=l.tenant_id AND allocation.hold_id=coalesce(r.hold_id,r.id)
 GROUP BY l.location_id,l.material_id,l.asset_id HAVING sum(l.physical)>0)
 SELECT ${fields},coalesce(asset.inventory_number,r.asset_id::text) asset,a.kind description,
 CASE WHEN tech.due<${clock.day}::date THEN 'OVERDUE_CHECK' WHEN tech.condition IS NOT NULL THEN tech.condition WHEN a.kind IN ('SERVICE','QUARANTINE','TRANSIT') THEN a.kind ELSE 'POSTED' END status,
 loans.due::text date, tech.due::text AS "inspectionDue",coalesce(loans.due<${clock.day}::date,false) AS "returnOverdue",
 jsonb_build_array(${metric("physical", sql`r.physical`)},${metric("usable", sql`q.usable`)},${metric("held", sql`r.held`)},${metric("free", sql`greatest(0,q.usable-r.held)`)})||
 CASE WHEN ${d.report === "R01"} THEN jsonb_build_array(${metric("reserved", sql`r.reserved`)}) ELSE '[]'::jsonb END||
 CASE WHEN ${d.report === "R02"} THEN jsonb_build_array(${metric("allocated", sql`r.allocated`)},${metric("pending", sql`r.pending`)}) ELSE '[]'::jsonb END||
 CASE WHEN ${equipment} THEN jsonb_build_array(${metric("loan", sql`loans.loan`)}) ELSE '[]'::jsonb END measures,
 r.docs||loans.docs||coalesce((SELECT jsonb_agg(jsonb_build_object('id',h.id,'ref',h.document,'kind',h.kind,'at',${stamp(sql`h.created_at`)},'quantity',null,'note',h.reason) ORDER BY h.version DESC)
 FROM equipment_service_event h JOIN visible authorized ON authorized.tenant_id=h.tenant_id AND authorized.id=h.location_id
 WHERE h.tenant_id=a.tenant_id AND h.asset_id=r.asset_id AND h.created_at<=${cutoff} AND (${equipment} OR h.id=tech.id)),'[]') documents
 FROM totals r JOIN places a ON a.id=r.location_id ${catalog}
 LEFT JOIN equipment_asset asset ON asset.tenant_id=a.tenant_id AND asset.asset_id=r.asset_id AND asset.registered_at<=${cutoff}
 LEFT JOIN LATERAL (SELECT * FROM equipment_service_event e WHERE e.tenant_id=a.tenant_id AND e.asset_id=r.asset_id AND e.created_at<=${cutoff} ORDER BY e.version DESC LIMIT 1)tech ON true
 CROSS JOIN LATERAL (SELECT CASE WHEN a.kind IN ('TRANSIT','QUARANTINE','SERVICE') OR tech.condition NOT IN ('UNASSESSED','FIT') OR tech.due<${clock.day}::date THEN 0 ELSE r.physical END usable)q
 CROSS JOIN LATERAL (SELECT min(coalesce(ext.due,i.due)) due,coalesce(sum(i.quantity-back.qty),0) loan,
 coalesce(jsonb_agg(jsonb_build_object('id',i.id,'ref',coalesce(ext.document,i.document),'kind','LOAN','at',${stamp(sql`coalesce(ext.recorded_at,issued.posted_at)`)},'quantity',trim_scale(i.quantity-back.qty)::text,'note',coalesce(ext.due,i.due)::text) ORDER BY i.id),'[]') docs
 FROM equipment_issue i JOIN facts issued ON issued.id=i.id
 LEFT JOIN LATERAL (SELECT * FROM equipment_extension v WHERE v.tenant_id=i.tenant_id AND v.loan_id=i.id AND v.recorded_at<=${cutoff} ORDER BY version DESC LIMIT 1)ext ON true
 CROSS JOIN LATERAL (SELECT coalesce(sum(f.quantity),0) qty FROM equipment_return b JOIN custody_step k ON k.tenant_id=b.tenant_id AND k.move_id=b.move_id AND k.kind IN ('ACCEPT','ISOLATE') JOIN inventory_fact f ON f.tenant_id=k.tenant_id AND f.id=k.fact_id JOIN inventory_document doc ON doc.tenant_id=f.tenant_id AND doc.id=f.document_id WHERE b.tenant_id=i.tenant_id AND b.loan_id=i.id AND doc.posted_at<=${cutoff})back
 WHERE ${equipment} AND i.tenant_id=a.tenant_id AND i.location_id=a.id AND i.material_id=c.id AND i.asset_id IS NOT DISTINCT FROM r.asset_id AND i.quantity>back.qty)loans
 WHERE ${group} ORDER BY a.warehouse,a.name,a.id,c.name,c.id,r.asset_id`;
      }
      const rows = await tx.$queryRaw(query);
      const page = reportsPage.parse({
        report: d.report,
        asOf: clock.asOf,
        localTime: clock.localTime,
        director,
        locations,
        materials,
        rows,
      });
      // Indexes refer to the complete ordered snapshot, never to unchecked client rows.
      const snapshot = createHash("sha256")
        .update(JSON.stringify(page))
        .digest("hex");
      if (d.snapshot && d.snapshot !== snapshot)
        throw new CommandError(409, "VERSION_CONFLICT");
      if (d.selection) {
        page.rows = d.selection.map((index) => page.rows[index] ?? invalid());
      }
      return { ...page, snapshot };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
