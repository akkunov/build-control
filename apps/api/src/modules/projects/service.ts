import { closureDiscussion, closureWriter, reviewState } from "./closure.js";
import { addBatch } from "./batch.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PrismaClient, Prisma } from "../../generated/prisma/client.js";
import {
  executeCommand,
  CommandError,
  checkVersion,
} from "../../common/command.js";
import {
  projectViewer,
  projectDirector,
  type Identity,
} from "../access/service.js";
import {
  createDraft,
  changeProject,
  ProjectError,
  type Project,
  type Member,
} from "./project.js";

import {
  floorChanges,
  initialCellLimit,
  closureBlocker,
  projectCommand,
  projectPage,
  projectQuery,
  projectReceipt as receipt,
} from "@build-control/contracts/access";
export { projectCommand, projectPage, projectQuery, receipt };
import { editNode, listNodes } from "./nodes.js";
async function readiness(tx: Prisma.TransactionClient, t: string, p: string) {
  const blockers = z.array(closureBlocker).parse(
    await tx.$queryRaw`SELECT b.category,b.source,b.label,
 CASE
 WHEN b.category='COUNT' THEN CASE WHEN b.source=${p}::uuid THEN 'PROJECT' ELSE 'WAREHOUSE' END
 WHEN b.category='REQUEST' OR h.request_id IS NOT NULL OR m.request_id IS NOT NULL THEN 'DEMAND'
 WHEN b.category='WORK' THEN CASE
  WHEN EXISTS(SELECT 1 FROM project_plan_line l WHERE l.tenant_id=${t}::uuid AND l.id=b.source) THEN 'PLAN'
  WHEN EXISTS(SELECT 1 FROM defect_journal d WHERE d.tenant_id=${t}::uuid AND d.submission_id=b.source) THEN 'DEFECT'
  WHEN EXISTS(SELECT 1 FROM extra_request e WHERE e.tenant_id=${t}::uuid AND e.id=b.source) THEN 'EXTRA'
  ELSE 'TASK' END
 WHEN b.category='EXCEPTION' AND EXISTS(SELECT 1 FROM stock_case_state c WHERE c.tenant_id=${t}::uuid AND c.id=b.source) THEN 'CASE'
 WHEN b.category='TRANSIT' AND EXISTS(SELECT 1 FROM custody_state c WHERE c.tenant_id=${t}::uuid AND c.id=b.source) THEN 'TRANSFER'
 WHEN b.category='ASSET' AND EXISTS(SELECT 1 FROM equipment_loan l WHERE l.tenant_id=${t}::uuid AND l.id=b.source) THEN 'LOAN'
 WHEN EXISTS(SELECT 1 FROM stock_location l WHERE l.tenant_id=${t}::uuid AND l.id=b.source) THEN 'LOCATION'
 WHEN b.category IN ('HOLD','EXCEPTION') THEN 'CONSUMPTION'
 END AS target,
 coalesce(h.request_id,m.request_id,q.assignment_id,x.assignment_id,d.assignment_id,b.source) AS "documentId"
 FROM project_blockers(${t}::uuid,${p}::uuid) b
 LEFT JOIN LATERAL (SELECT l.request_id FROM supply_hold h JOIN supply_line l ON l.tenant_id=h.tenant_id AND l.id=h.line_id WHERE h.tenant_id=${t}::uuid AND h.hold_id=b.source AND b.category='HOLD' LIMIT 1) h ON true
 LEFT JOIN LATERAL (SELECT l.request_id FROM supply_transfer f JOIN supply_line l ON l.tenant_id=f.tenant_id AND l.id=f.line_id WHERE f.tenant_id=${t}::uuid AND f.id=b.source AND b.category IN ('TRANSIT','EXCEPTION') LIMIT 1) m ON true
 LEFT JOIN work_review_queue q ON b.category='WORK' AND q.tenant_id=${t}::uuid AND q.id=b.source
 LEFT JOIN extra_request x ON b.category='WORK' AND x.tenant_id=${t}::uuid AND x.id=b.source
 LEFT JOIN defect_journal d ON b.category='WORK' AND d.tenant_id=${t}::uuid AND d.submission_id=b.source
 ORDER BY b.category,b.label,b.source`,
  );
  return {
    blockers,
    state: blockers.length ? ("ACTIVE" as const) : ("READY_TO_CLOSE" as const),
  };
}
async function engineer(
  tx: Prisma.TransactionClient,
  tenantId: string,
  membershipId: string,
): Promise<Member> {
  const role = await tx.membershipRole.findFirst({
    where: {
      tenantId,
      membershipId,
      role: "ENG",
      membership: { isActive: true, user: { isActive: true } },
    },
    select: { membershipId: true },
  });
  if (!role) throw new CommandError(404, "TARGET_UNAVAILABLE");
  return { membershipId, tenantId, active: true, roles: ["ENG"] };
}

export async function writeProject(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
  correlationId = randomUUID(),
) {
  const parsed = projectCommand.safeParse(input);
  if (!parsed.success) throw new CommandError(422, "INVALID_REQUEST");
  const data = parsed.data;
  const { tenantId, commandKey, kind } = data;
  if (
    data.kind === "CREATE" &&
    data.layout &&
    data.layout.blocks * data.layout.floors > initialCellLimit
  )
    throw new CommandError(422, "INVALID_REQUEST");
  const projectId = data.kind === "CREATE" ? randomUUID() : data.projectId;
  let actor: Member | undefined;
  return executeCommand(db, {
    tenantId,
    commandKey,
    actorId: identity.actorId,
    scopeId: projectId,
    operation: kind === "CLOSE_PROJECT" ? "projects.close" : "projects.write",
    payload: data,
    correlationId,
    parseResult: (value) => receipt.parse(value),
    authorize: async (tx) => {
      if ("origin" in data) {
        actor = await closureWriter(
          tx,
          identity,
          tenantId,
          projectId,
          data.origin,
        );
        return data.origin;
      }
      actor = await projectDirector(
        tx,
        identity,
        tenantId,
        "foremanId" in data ? data.foremanId : null,
      );
      return "DIR";
    },
    apply: async (tx) => {
      if (!actor) throw new CommandError(403, "FORBIDDEN");
      let previous: string | null = null;
      let project: Project;
      let detail: Record<string, unknown> = {};
      let node: Awaited<ReturnType<typeof editNode>> | undefined;
      try {
        if (data.kind === "CREATE") {
          const target = data.foremanId
            ? await engineer(tx, tenantId, data.foremanId)
            : null;
          project = createDraft(
            actor,
            { tenantId, id: projectId, name: data.name, address: data.address },
            target,
          );
          await tx.$executeRaw`INSERT INTO project(tenant_id,id,name,address,status,version)
 VALUES(${tenantId}::uuid,${projectId}::uuid,${project.name},${project.address},${project.status},${project.version}::integer)`;
          detail = {
            name: project.name,
            address: project.address,
            layout: data.layout,
          };
          if (data.layout) {
            const { start, skipZero } = data.layout.numbering ?? {
              start: 1,
              skipZero: false,
            };
            const { blocks, floors } = data.layout;
            await tx.$executeRaw`WITH generated AS (
            INSERT INTO project_block(tenant_id,project_id,id,label)
            SELECT ${tenantId}::uuid,${projectId}::uuid,gen_random_uuid(),i::text FROM generate_series(1,${blocks}::integer) AS b(i)
            RETURNING tenant_id,project_id,id)
            INSERT INTO project_floor(tenant_id,project_id,id,block_id,label)
            SELECT tenant_id,project_id,gen_random_uuid(),id,(j+${start}::bigint-1+CASE WHEN ${skipZero} AND ${start}::bigint<=0 AND j+${start}::bigint>0 THEN 1 ELSE 0 END)::text FROM generated CROSS JOIN generate_series(1,${floors}::integer) AS f(j)`;
          }
        } else {
          const [current] = await tx.$queryRaw<
            Project[]
          >`SELECT p.id,p.tenant_id AS "tenantId",p.name,p.address,p.status,p.version,f.membership_id AS "foremanId"
 FROM project p LEFT JOIN project_foreman f ON f.tenant_id=p.tenant_id AND f.project_id=p.id
 WHERE p.tenant_id=${tenantId}::uuid AND p.id=${projectId}::uuid FOR UPDATE OF p`;
          if (!current) throw new CommandError(404, "TARGET_UNAVAILABLE");
          checkVersion(current.version, data.expectedVersion);
          previous = current.foremanId;
          if (current.status === "CLOSED")
            throw new CommandError(409, "VERSION_CONFLICT");
          if (data.kind === "CLOSE_PROJECT") {
            const review = await reviewState(
              tx,
              tenantId,
              projectId,
              identity.actorId,
            );
            if (review && !review.canDecide)
              throw new CommandError(403, "FORBIDDEN");
            if (review?.kind === "ASK_CLOSURE")
              throw new CommandError(409, "VERSION_CONFLICT");
            if (
              current.status !== "ACTIVE" ||
              (await readiness(tx, tenantId, projectId)).state !==
                "READY_TO_CLOSE"
            )
              throw new CommandError(409, "VERSION_CONFLICT");
            project = {
              ...current,
              status: "CLOSED",
              version: current.version + 1,
            };
            detail = {
              ...(review
                ? {
                    origin: review.origin,
                    requestVersion: review.requestVersion,
                  }
                : {}),
              counts:
                await tx.$queryRaw`SELECT DISTINCT ON (w.id) w.id AS warehouse,e.id AS confirmation,e.document FROM storage_warehouse w JOIN count_event e ON e.tenant_id=w.tenant_id AND e.warehouse_id=w.id WHERE w.tenant_id=${tenantId}::uuid AND w.project_id=${projectId}::uuid AND e.kind='CONFIRM_COUNT' ORDER BY w.id,e.version DESC`,
            };
          } else if (
            "origin" in data ||
            data.kind === "ASK_CLOSURE" ||
            data.kind === "REJECT_CLOSURE"
          ) {
            if (current.status !== "ACTIVE")
              throw new CommandError(409, "VERSION_CONFLICT");
            const review = await reviewState(
              tx,
              tenantId,
              projectId,
              identity.actorId,
            );
            const version = current.version + 1;
            if (data.kind === "REQUEST_CLOSURE") {
              if (review) throw new CommandError(409, "VERSION_CONFLICT");
              detail = { requestVersion: version, origin: data.origin };
            } else {
              if (!review) throw new CommandError(409, "VERSION_CONFLICT");
              detail = {
                requestVersion: review.requestVersion,
                origin: review.origin,
              };
              if (data.kind === "ANSWER_CLOSURE") {
                if (review.kind !== "ASK_CLOSURE")
                  throw new CommandError(409, "VERSION_CONFLICT");
                if (
                  data.origin !== review.origin ||
                  review.actorId === identity.actorId
                )
                  throw new CommandError(403, "FORBIDDEN");
              } else {
                if (!review.canDecide) throw new CommandError(403, "FORBIDDEN");
                if (data.kind === "ASK_CLOSURE") {
                  if (review.kind === "ASK_CLOSURE")
                    throw new CommandError(409, "VERSION_CONFLICT");
                  const [day] = await tx.$queryRaw<
                    { valid: boolean }[]
                  >`SELECT ${data.replyBy}::date >= (now() AT TIME ZONE 'Asia/Bishkek')::date AS valid`;
                  if (!day?.valid)
                    throw new CommandError(422, "INVALID_REQUEST");
                  detail.replyBy = data.replyBy;
                }
              }
            }
            project = { ...current, version };
          } else if (data.kind === "EDIT_PROJECT") {
            const address = data.address || null;
            detail = {
              oldName: current.name,
              oldAddress: current.address,
              name: data.name,
              address,
            };
            project = {
              ...current,
              name: data.name,
              address,
              version: current.version + 1,
            };
            await tx.$executeRaw`UPDATE project SET name=${data.name},address=${address} WHERE tenant_id=${tenantId}::uuid AND id=${projectId}::uuid`;
          } else if (data.kind === "ADD_BATCH" || data.kind === "COPY_BLOCK") {
            detail = await addBatch(tx, data);
            project = { ...current, version: current.version + 1 };
          } else if (data.kind === "RENUMBER") {
            const rows = await tx.$queryRaw<
              { id: string; label: string; parent: string }[]
            >`SELECT f.id,f.label,b.label AS parent FROM project_floor f JOIN project_block b ON (b.tenant_id,b.project_id,b.id)=(f.tenant_id,f.project_id,f.block_id)
            WHERE f.tenant_id=${tenantId}::uuid AND f.project_id=${projectId}::uuid AND f.block_id=${data.blockId}::uuid ORDER BY f.id FOR UPDATE OF f`;
            if (!rows.length) throw new CommandError(404, "TARGET_UNAVAILABLE");
            const changes = floorChanges(rows, data.start, data.skipZero);
            if (!changes.length) throw new CommandError(422, "INVALID_REQUEST");
            const changed =
              await tx.$executeRaw`UPDATE project_floor f SET label=c.new_label FROM jsonb_to_recordset(${JSON.stringify(changes.map((c) => ({ id: c.id, new_label: c.after })))}::jsonb) AS c(id uuid,new_label text)
            WHERE f.tenant_id=${tenantId}::uuid AND f.project_id=${projectId}::uuid AND f.block_id=${data.blockId}::uuid AND f.id=c.id`;
            if (changed !== changes.length)
              throw new CommandError(409, "VERSION_CONFLICT");
            detail = {
              changes,
              parent: rows[0]!.parent,
              blockId: data.blockId,
            };
            project = { ...current, version: current.version + 1 };
          } else if ("level" in data) {
            node = await editNode(tx, data);
            if (node.parentId) {
              const [path] = await tx.$queryRaw<
                { label: string }[]
              >`SELECT label FROM project_block WHERE tenant_id=${tenantId}::uuid AND project_id=${projectId}::uuid AND id=${node.parentId}::uuid AND ${node.level}='FLOOR'
              UNION ALL SELECT b.label || ' / ' || f.label FROM project_floor f JOIN project_block b ON (b.tenant_id,b.project_id,b.id)=(f.tenant_id,f.project_id,f.block_id) WHERE f.tenant_id=${tenantId}::uuid AND f.project_id=${projectId}::uuid AND f.id=${node.parentId}::uuid AND ${node.level}='ZONE'`;
              detail = { parent: path?.label };
            }
            project = { ...current, version: current.version + 1 };
          } else {
            const change =
              data.kind === "ACTIVATE"
                ? {
                    kind: data.kind,
                    currentForeman: previous
                      ? await engineer(tx, tenantId, previous)
                      : null,
                  }
                : {
                    kind: data.kind,
                    next: await engineer(tx, tenantId, data.foremanId),
                  };
            project = changeProject(
              current,
              actor,
              data.expectedVersion,
              change,
            ).project;
          }
          await tx.$executeRaw`UPDATE project SET version=${project.version}::integer,status=${project.status} WHERE tenant_id=${tenantId}::uuid AND id=${projectId}::uuid`;
        }
      } catch (error) {
        if (error instanceof ProjectError)
          throw new CommandError(422, "INVALID_REQUEST");
        throw error;
      }
      if (
        project.foremanId &&
        (kind === "CREATE" || kind === "ASSIGN_FOREMAN")
      ) {
        await tx.$executeRaw`INSERT INTO project_foreman(tenant_id,project_id,membership_id)
 VALUES(${tenantId}::uuid,${projectId}::uuid,${project.foremanId}::uuid)
 ON CONFLICT(tenant_id,project_id) DO UPDATE SET membership_id=EXCLUDED.membership_id,generation=EXCLUDED.generation`;
      }
      if ("reason" in data && data.reason) detail.reason = data.reason;
      const factId = randomUUID();
      await tx.$executeRaw`INSERT INTO project_event(id,tenant_id,project_id,actor_id,version,kind,prior_foreman,next_foreman,node_change,detail)
 VALUES(${factId}::uuid,${tenantId}::uuid,${projectId}::uuid,${identity.actorId}::uuid,${project.version}::integer,${kind},${previous}::uuid,${project.foremanId}::uuid,${node ? JSON.stringify(node) : null}::jsonb,${JSON.stringify(detail)}::jsonb || jsonb_build_object(
 'actor',(SELECT display_name FROM iam_user WHERE id=${identity.actorId}::uuid),
 'prior',(SELECT u.display_name FROM iam_membership m JOIN iam_user u ON u.id=m.user_id WHERE m.tenant_id=${tenantId}::uuid AND m.id=${previous}::uuid),
 'next',(SELECT u.display_name FROM iam_membership m JOIN iam_user u ON u.id=m.user_id WHERE m.tenant_id=${tenantId}::uuid AND m.id=${project.foremanId}::uuid)))`;
      return {
        factId,
        result: {
          projectId,
          ...(node ? { nodeId: node.id } : {}),
          version: project.version,
        },
      };
    },
  });
}

export async function readProjects(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const parsed = projectQuery.safeParse(input);
  if (!parsed.success || (parsed.data.projectId && parsed.data.after))
    throw new CommandError(422, "INVALID_REQUEST");
  const { tenantId, projectId, after, historyBefore } = parsed.data;
  const filter = parsed.data.historyFilter;
  if (filter?.from && filter.to && filter.from > filter.to)
    throw new CommandError(422, "INVALID_REQUEST");
  if ((historyBefore || filter) && !projectId)
    throw new CommandError(422, "INVALID_REQUEST");
  return db.$transaction(
    async (tx) => {
      const viewer = await projectViewer(tx, identity, tenantId);
      const rows = await tx.$queryRaw<z.infer<typeof projectPage>["projects"]>`
 SELECT p.id,p.name,p.address,p.status,p.version,
 (SELECT to_char(max(e.occurred_at) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') FROM project_event e WHERE e.tenant_id=p.tenant_id AND e.project_id=p.id) AS "updatedAt",
 (SELECT count(*)::int FROM project_assignment_balance a WHERE a.tenant_id=p.tenant_id AND a.project_id=p.id AND a.retained>0) AS "taskTotal",
 (SELECT count(*)::int FROM project_assignment_balance a WHERE a.tenant_id=p.tenant_id AND a.project_id=p.id AND a.retained>0 AND a.accepted=a.retained) AS "taskDone",
 (SELECT count(*)::int FROM project_block b WHERE b.tenant_id=p.tenant_id AND b.project_id=p.id) AS blocks,
 (SELECT count(*)::int FROM project_floor b WHERE b.tenant_id=p.tenant_id AND b.project_id=p.id) AS floors,
 (SELECT count(*)::int FROM project_zone b WHERE b.tenant_id=p.tenant_id AND b.project_id=p.id) AS zones,
 CASE WHEN ${viewer.director} THEN COALESCE((SELECT json_agg(to_jsonb(q)-'started' ORDER BY q.started DESC,q.label,q."workTypeId") FROM (
 SELECT w.id AS "workTypeId",w.label,w.label_ky AS "labelKy",u.symbol AS unit,
 CASE WHEN count(a.accepted)=count(*) THEN sum(a.accepted)::text END AS accepted,
 sum(r.quantity)::text AS quantity,coalesce(sum(a.accepted),0)>0 AS started
 FROM project_plan_line l
 JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id
 JOIN catalog_measurement_unit u ON u.tenant_id=l.tenant_id AND u.id=l.unit_id
 LEFT JOIN project_plan_acceptance a ON a.tenant_id=l.tenant_id AND a.project_id=l.project_id AND a.line_id=l.id
 CROSS JOIN LATERAL (SELECT v.quantity FROM project_plan_revision v WHERE v.tenant_id=l.tenant_id AND v.project_id=l.project_id AND v.line_id=l.id ORDER BY v.revision DESC LIMIT 1) r
 WHERE l.tenant_id=p.tenant_id AND l.project_id=p.id GROUP BY w.id,w.label,w.label_ky,u.symbol
 ) q),'[]'::json) ELSE '[]'::json END AS progress,
 f.membership_id AS "foremanId"
 FROM project p LEFT JOIN project_foreman f ON f.tenant_id=p.tenant_id AND f.project_id=p.id
 WHERE p.tenant_id=${tenantId}::uuid
 AND (${projectId ?? null}::uuid IS NULL OR p.id=${projectId ?? null}::uuid)
 AND (${after ?? null}::uuid IS NULL OR p.id>${after ?? null}::uuid)
 AND (${viewer.director} OR f.membership_id=${viewer.membershipId}::uuid OR EXISTS(
 SELECT 1 FROM access_assignment a WHERE a.tenant_id=p.tenant_id AND a.kind='project'
 AND a.resource_id=p.id AND a.membership_id=${viewer.membershipId}::uuid AND a.active))
 ORDER BY p.id LIMIT 51`;
      if (projectId && !rows.length)
        throw new CommandError(404, "TARGET_UNAVAILABLE");
      if ((historyBefore || filter) && !viewer.director)
        throw new CommandError(403, "FORBIDDEN");
      const history =
        projectId && viewer.director
          ? await tx.$queryRaw<unknown[]>`SELECT e.version,e.kind,
      to_char(e.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at,
      e.actor_id AS "actorId",e.prior_foreman AS "priorId",e.next_foreman AS "nextId",
      coalesce(e.detail->>'actor',a.display_name,e.actor_id::text) AS actor,
      coalesce(e.detail->>'prior',u.display_name,e.prior_foreman::text) AS prior,
      coalesce(e.detail->>'next',v.display_name,e.next_foreman::text) AS next,
      e.node_change AS node,e.detail
      FROM project_event e
      LEFT JOIN iam_user a ON a.id=e.actor_id
      LEFT JOIN iam_membership m ON m.tenant_id=e.tenant_id AND m.id=e.prior_foreman
      LEFT JOIN iam_user u ON u.id=m.user_id
      LEFT JOIN iam_membership n ON n.tenant_id=e.tenant_id AND n.id=e.next_foreman
      LEFT JOIN iam_user v ON v.id=n.user_id
      WHERE e.tenant_id=${tenantId}::uuid AND e.project_id=${projectId}::uuid
      AND (${historyBefore ?? null}::bigint IS NULL OR e.version<${historyBefore ?? null}::bigint)
      AND (${filter?.kind ?? null}::text IS NULL OR e.kind=${filter?.kind ?? null})
      AND (${filter?.from ?? null}::date IS NULL OR e.occurred_at >= (${filter?.from ?? null}::date::timestamp AT TIME ZONE 'Asia/Bishkek'))
      AND (${filter?.to ?? null}::date IS NULL OR e.occurred_at < ((${filter?.to ?? null}::date+1)::timestamp AT TIME ZONE 'Asia/Bishkek'))
      AND strpos(lower(concat_ws(' ',coalesce(e.detail->>'actor',a.display_name),coalesce(e.detail->>'prior',u.display_name),coalesce(e.detail->>'next',v.display_name))),lower(${filter?.person ?? ""}::text))>0
      ORDER BY e.version DESC LIMIT 51`
          : undefined;
      return projectPage.parse({
        ...(viewer.director &&
        projectId &&
        rows[0]?.status === "ACTIVE" &&
        !historyBefore &&
        !filter
          ? {
              closure: {
                ...(await readiness(tx, tenantId, projectId)),
                ...(await closureDiscussion(
                  tx,
                  tenantId,
                  projectId,
                  identity.actorId,
                )),
              },
            }
          : {}),
        ...(history
          ? { history: history.slice(0, 50), historyMore: history.length > 50 }
          : {}),
        ...(projectId && !historyBefore && !filter
          ? { nodes: await listNodes(tx, tenantId, projectId) }
          : {}),
        projects: rows.slice(0, 50),
        next: rows.length > 50 ? rows[49]!.id : null,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
