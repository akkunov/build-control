import { createHash, randomUUID } from "node:crypto";
import type { z } from "zod";
import { catalogSearchKey } from "@build-control/contracts/catalog";
import {
  planNeedsPage,
  planNeedsQuery,
  savePlanNeeds,
  planNeedsReceipt,
  replenishmentCommand,
  replenishmentReceipt,
} from "@build-control/contracts/access";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { CommandError, executeCommand } from "../../common/command.js";
import {
  projectDirector,
  projectViewer,
  type Identity,
} from "../access/service.js";
import {
  recommendations,
  libraryMaterial,
  materialSelection,
} from "./suggestions.js";
import { byCode as library } from "../catalog/library/index.js";
import { recordDraft, replenishment } from "./shortage.js";

type Tx = Prisma.TransactionClient;
type Query = z.output<typeof planNeedsQuery>;
type Page = z.output<typeof planNeedsPage>;
type Line = Page["lines"][number];
type Entry = Line["entries"][number];
type Material = Omit<Page["totals"][number], "quantity" | "nameKy">;
type Work = Omit<Line, "entries" | "selection"> & {
  code: string | null;
  active: boolean;
};
type Amount = Material & {
  lineId: string;
  norm: Entry["norm"];
  reason: string | null;
  saved: boolean;
  quantity: string;
  total: string;
  needId: string | null;
};

function unavailable(): never {
  throw new CommandError(404, "TARGET_UNAVAILABLE");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
const columns = Prisma.sql`m.id AS "materialId",m.version AS "materialVersion",m.name,m.source_code AS code,u.symbol`;
function card({ materialId, materialVersion, name, code, symbol }: Material) {
  const ref = libraryMaterial({ name, code, symbol });
  return {
    materialId,
    materialVersion,
    name: ref?.names.ru ?? name,
    nameKy: ref?.names.ky ?? null,
    code,
    symbol,
  };
}

async function options(tx: Tx, q: Query, work: Work, used: Set<string>) {
  const refs = work.active ? recommendations(work) : undefined;
  const words = catalogSearchKey(q.search ?? "")
    .split(/\s+/u)
    .filter(Boolean);
  const choices: Page["candidates"] = [];
  const empty = {
    candidates: [],
    matches: 0,
    suggested: 0,
    suggestedSections: [],
  };
  if (!words.length && !refs?.size) return empty;
  let suggested = 0;
  const rows = await tx.$queryRaw<Material[]>`SELECT ${columns}
 FROM catalog_material m JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(m.tenant_id,m.unit_id)
 WHERE m.tenant_id=${q.tenantId}::uuid AND m.active AND m.usage_type='CONSUMABLE' AND m.tracking_mode='QUANTITY'
 ORDER BY m.name,m.id`;
  for (const row of rows) {
    if (used.has(row.materialId)) continue;
    const ref = libraryMaterial(row);
    const suggestion = ref ? (refs?.get(ref.code) ?? null) : null;
    if (suggestion) suggested++;
    if (!words.length && !suggestion) continue;
    const text = ref?.match ?? catalogSearchKey([row.name, row.code].join(" "));
    if (words.every((w) => text.includes(w)))
      choices.push({ ...card(row), suggestion });
  }
  choices.sort(
    (a, b) => Number(Boolean(b.suggestion)) - Number(Boolean(a.suggestion)),
  );
  const skip = q.offset ?? 0;
  const sections = new Map<string, Page["suggestedSections"][number]>();
  if (refs && !suggested && !used.size) {
    for (const code of refs.keys()) {
      const section = library.get(code)?.section;
      if (section) {
        const { code: id, ru, ky } = section;
        sections.set(id, { code: id, ru, ky });
      }
    }
  }
  return {
    suggestedSections: [...sections.values()],
    candidates: choices.slice(skip, skip + 12),
    matches: choices.length,
    suggested,
  };
}

// Only the last need for this exact revision can count. An effective norm
// replaces an earlier manual input. A pending estimate is never a stock fact.
async function calculate(tx: Tx, q: Query, writing: boolean) {
  const { tenantId: t, projectId: p, lineId } = q;
  const [project] = await tx.$queryRaw<
    { name: string }[]
  >`SELECT name FROM project
 WHERE tenant_id=${t}::uuid AND id=${p}::uuid AND status='ACTIVE'
 ${writing ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
  if (!project) unavailable();
  const lines = Prisma.sql`SELECT l.tenant_id,l.project_id,l.id,l.work_type_id,l.zone_id,l.unit_id,r.revision,r.quantity
 FROM project_plan_line l CROSS JOIN LATERAL (
   SELECT revision,quantity FROM project_plan_revision
   WHERE (tenant_id,project_id,line_id)=(l.tenant_id,l.project_id,l.id) ORDER BY revision DESC LIMIT 1
 ) r WHERE l.tenant_id=${t}::uuid AND l.project_id=${p}::uuid AND r.quantity>0
 ${lineId ? Prisma.sql`AND l.id=${lineId}::uuid` : Prisma.empty}`;
  const works = await tx.$queryRaw<Work[]>`WITH current_lines AS (${lines})
 SELECT l.id AS "lineId",w.id AS "workId",w.version AS "workVersion",w.label AS work,w.label_ky AS "workKy",
 w.active,w.code,u.symbol AS "workUnit",concat_ws(' · ',b.label,f.label,z.label) AS location,
 trim_scale(l.quantity)::text AS volume,l.revision AS "planRevision"
 FROM current_lines l JOIN project_work_type w ON (w.tenant_id,w.id)=(l.tenant_id,l.work_type_id)
 JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(l.tenant_id,l.unit_id)
 JOIN project_zone z ON (z.tenant_id,z.project_id,z.id)=(l.tenant_id,l.project_id,l.zone_id)
 JOIN project_floor f ON (f.tenant_id,f.project_id,f.id)=(z.tenant_id,z.project_id,z.floor_id)
 JOIN project_block b ON (b.tenant_id,b.project_id,b.id)=(f.tenant_id,f.project_id,f.block_id)
 ORDER BY b.label,f.label,z.label,w.label,l.id`;
  if (lineId && !works.length) unavailable();
  const amounts = await tx.$queryRaw<Amount[]>`WITH current_lines AS (${lines}),
 latest AS (
  SELECT DISTINCT ON (n.line_id,n.material_id) n.line_id,n.material_id,n.norm_id,n.id,n.quantity,n.reason
  FROM current_lines l JOIN material_need n ON
  (n.tenant_id,n.project_id,n.line_id,n.plan_revision)=(l.tenant_id,l.project_id,l.id,l.revision)
  ORDER BY n.line_id,n.material_id,n.created_at DESC,n.id DESC
 ), effective AS (
  SELECT e.line_id,e.material_id,e.norm_id,l.quantity*e.rate*(1+e.reserve*0.01) AS qty
  FROM current_lines l JOIN effective_material_norm e ON (e.tenant_id,e.project_id,e.line_id)=(l.tenant_id,l.project_id,l.id)
  WHERE e.tenant_id=${t}::uuid AND e.project_id=${p}::uuid
 ), selected AS (
  SELECT line_id,material_id,e.norm_id,h.id AS need_id,coalesce(e.qty,h.quantity) AS qty,
  CASE WHEN e.norm_id IS NULL THEN h.reason END AS reason,
  h.id IS NOT NULL AND h.norm_id IS NOT DISTINCT FROM e.norm_id AND h.quantity=coalesce(e.qty,h.quantity) AS saved
  FROM effective e FULL JOIN latest h USING(line_id,material_id)
  WHERE e.norm_id IS NOT NULL OR h.norm_id IS NULL
 )
 SELECT ${columns},a.line_id AS "lineId",a.reason,a.saved,a.need_id AS "needId",
 trim_scale(a.qty)::text AS quantity,trim_scale(sum(a.qty) OVER (PARTITION BY m.id,u.id))::text AS total,
 CASE WHEN n.id IS NOT NULL THEN jsonb_build_object('id',n.id,'level',CASE
  WHEN n.line_id IS NOT NULL THEN 'LINE' WHEN n.project_id IS NOT NULL THEN 'PROJECT' ELSE 'BASE' END,
  'revision',n.revision,'rate',trim_scale(n.rate)::text,'reserve',trim_scale(n.reserve)::text,
  'includesLoss',n.includes_loss,'basis',n.verification_basis) END AS norm
 FROM selected a JOIN catalog_material m ON m.tenant_id=${t}::uuid AND m.id=a.material_id
 JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(m.tenant_id,m.unit_id)
 LEFT JOIN material_norm n ON (n.tenant_id,n.material_id,n.id)=(m.tenant_id,m.id,a.norm_id)
 WHERE m.active AND m.usage_type='CONSUMABLE' AND m.tracking_mode='QUANTITY'
 ORDER BY m.name,m.id,a.line_id`;
  const snapshot = createHash("sha256")
    .update(JSON.stringify([t, p, lineId, project.name, works, amounts]))
    .digest("hex");
  const byLine = new Map(works.map((w) => [w.lineId, w]));
  const pending = amounts.flatMap((a) => {
    const work = byLine.get(a.lineId);
    if (!work) conflict();
    return !a.saved && a.norm
      ? [
          {
            line: a.lineId,
            revision: work.planRevision,
            material: a.materialId,
            norm: a.norm.id,
            qty: a.quantity,
          },
        ]
      : [];
  });
  return { project: project.name, works, amounts, pending, snapshot };
}

export async function readPlanNeeds(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const parsed = planNeedsQuery.safeParse(input);
  if (!parsed.success) invalid();
  const q = parsed.data;
  if (!q.lineId && (q.search || q.offset)) invalid();
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, actor, q.tenantId)).director)
        throw new CommandError(403, "FORBIDDEN");
      const { project, works, amounts, pending, snapshot } = await calculate(
        tx,
        q,
        false,
      );
      const totals = new Map<string, Page["totals"][number]>();
      const entries = new Map<string, Entry[]>();
      for (const a of amounts) {
        const material = card(a);
        totals.set(a.materialId, { ...material, quantity: a.total });
        const rows = entries.get(a.lineId) ?? [];
        rows.push({
          ...material,
          norm: a.norm,
          reason: a.reason,
          quantity: a.quantity,
          saved: a.saved,
        });
        entries.set(a.lineId, rows);
      }
      const lines = works.map(({ code, active, ...row }) => ({
        ...row,
        selection: active ? materialSelection({ code, ...row }) : "UNLISTED",
        entries: entries.get(row.lineId) ?? [],
      }));
      const choices =
        q.lineId && works[0]
          ? await options(tx, q, works[0], new Set(totals.keys()))
          : { candidates: [], matches: 0, suggested: 0, suggestedSections: [] };
      return planNeedsPage.parse({
        project,
        replenishment: q.lineId
          ? null
          : await replenishment(tx, q, { amounts, snapshot }),
        lines,
        totals: [...totals.values()],
        pending: pending.length,
        snapshot,
        ...choices,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export async function writeReplenishment(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = replenishmentCommand.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data;
  return executeCommand(db, {
    actorId: actor.actorId,
    tenantId: d.tenantId,
    scopeId: d.projectId,
    operation: "norms.REPLENISH",
    commandKey: d.commandKey,
    correlationId,
    payload: d,
    parseResult: (value) => replenishmentReceipt.parse(value),
    authorize: async (tx) => {
      await projectDirector(tx, actor, d.tenantId, null);
      const [active] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM project WHERE tenant_id=${d.tenantId}::uuid AND id=${d.projectId}::uuid AND status='ACTIVE' FOR UPDATE`;
      if (!active) unavailable();
      return "DIR";
    },
    apply: async (tx) => {
      const plan = await calculate(tx, d, false);
      return recordDraft(
        tx,
        actor.actorId,
        d,
        await replenishment(tx, d, plan),
        plan.pending.length,
      );
    },
  });
}

export async function writePlanNeeds(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = savePlanNeeds.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    { tenantId: t, projectId: p } = d;
  return executeCommand(db, {
    actorId: actor.actorId,
    tenantId: t,
    scopeId: p,
    operation: "norms.SAVE_PLAN",
    commandKey: d.commandKey,
    correlationId,
    payload: d,
    parseResult: (value) => planNeedsReceipt.parse(value),
    authorize: async (tx) => {
      await projectDirector(tx, actor, t, null);
      return "DIR";
    },
    apply: async (tx) => {
      const { snapshot, pending } = await calculate(tx, d, true);
      if (snapshot !== d.snapshot) conflict();
      if (!pending.length) invalid();
      const id = randomUUID();
      const saved = await tx.$executeRaw`INSERT INTO material_need
    (tenant_id,id,material_id,project_id,line_id,plan_revision,norm_id,quantity,actor_id,calculation_id)
    SELECT ${t}::uuid,gen_random_uuid(),r.material,${p}::uuid,r.line,r.revision,r.norm,r.qty,${actor.actorId}::uuid,${id}::uuid
    FROM jsonb_to_recordset(${JSON.stringify(pending)}::jsonb) AS r(line uuid,revision int,material uuid,norm uuid,qty numeric)
    ORDER BY r.line,r.material`;
      if (saved !== pending.length) conflict();
      return { factId: id, result: { id, version: 1, saved } };
    },
  });
}
