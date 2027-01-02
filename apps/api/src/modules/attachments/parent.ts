import { z } from "zod";
import { memberships } from "../access/service.js";
import type { ResolveParent } from "./service.js";
import type { Intent, Scope } from "../access/matrix.js";

const actions = {
  submission: "submitWork",
  defect: "manageDefects",
  variance: "reviewVariance",
} as const;

export const resolveAttachmentParent: ResolveParent = async (
  tx,
  _identity,
  tenantId,
  parent,
  operation,
) => {
  // Registration, revocation and assignment changes share the tenant lock.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}::uuid::text,67812))`;
  if (parent.kind === "invoice") {
    const [invoice] = await tx.$queryRaw<
      { warehouse: string; open: boolean }[]
    >`
      SELECT l.warehouse_id AS warehouse, (l.active AND l.successor_id IS NULL AND (l.project_id IS NULL OR p.status='ACTIVE')) IS TRUE AS open
      FROM supply_external x JOIN inventory_fact f ON (f.tenant_id,f.id)=(x.tenant_id,x.fact_id)
      JOIN stock_location l ON (l.tenant_id,l.id)=(f.tenant_id,f.to_id)
      LEFT JOIN project p ON (p.tenant_id,p.id)=(l.tenant_id,l.project_id)
      WHERE x.tenant_id=${tenantId}::uuid AND x.id=${parent.id}::uuid AND f.kind='RECEIPT' FOR SHARE OF l`;
    if (!invoice || (operation === "upload" && !invoice.open)) return null;
    const director =
      operation === "download" &&
      (await memberships(tx, _identity, tenantId)).some(
        (m) => m.role === "DIR",
      );
    return {
      action: "warehouseIssue",
      intent: director ? "read" : "execute",
      facts: {
        tenantId,
        scopes: [{ tenantId, kind: "warehouse", id: invoice.warehouse }],
        conditions: new Set(),
        explicitlyDenied: false,
      },
    };
  }
  if (parent.kind === "stockCase") {
    // Bind evidence to a warehouse act, never to a location or a parent supplied by the browser alone.
    const [act] = await tx.$queryRaw<
      { warehouse: string; canAttach: boolean }[]
    >`SELECT l.warehouse_id AS warehouse,
      (s.reporter_id=${_identity.actorId}::uuid AND s.stage='OPEN' AND l.active AND l.successor_id IS NULL
       AND (l.project_id IS NULL OR p.status='ACTIVE')) IS TRUE AS "canAttach"
      FROM stock_case_state s JOIN stock_location l ON l.tenant_id=s.tenant_id AND l.id=s.location_id
      LEFT JOIN project p ON p.tenant_id=l.tenant_id AND p.id=l.project_id
      WHERE s.tenant_id=${tenantId}::uuid AND s.id=${parent.id}::uuid
        AND l.kind IN ('ZONE','TEMP','QUARANTINE') FOR SHARE OF l`;
    if (!act || (operation === "upload" && !act.canAttach)) return null;
    return {
      action: "reportLoss",
      intent: "execute",
      facts: {
        tenantId,
        scopes: [{ tenantId, kind: "warehouse", id: act.warehouse }],
        conditions: new Set(),
        explicitlyDenied: false,
      },
    };
  }
  if (parent.kind === "defect") {
    const [row] = await tx.$queryRaw<
      { project: string; crew: string; leader: boolean; canUpload: boolean }[]
    >`
    SELECT w.project_id AS project,x.brigade_id AS crew,m.user_id=${_identity.actorId}::uuid AS leader,
    (f.user_id=${_identity.actorId}::uuid AND w.review_id IS NULL AND e.actor_id<>${_identity.actorId}::uuid AND p.status='ACTIVE') AS "canUpload"
    FROM work_review_queue w JOIN project_assignment x ON x.tenant_id=w.tenant_id AND x.project_id=w.project_id AND x.id=w.assignment_id
    JOIN project p ON p.id=x.project_id AND p.tenant_id=x.tenant_id
    JOIN project_assignment_event e ON e.id=w.id
    JOIN project_brigade b ON b.tenant_id=x.tenant_id AND b.id=x.brigade_id
    JOIN iam_membership m ON m.tenant_id=b.tenant_id AND m.id=b.leader_id
    LEFT JOIN project_foreman pf ON pf.tenant_id=p.tenant_id AND pf.project_id=p.id
    LEFT JOIN iam_membership f ON f.tenant_id=pf.tenant_id AND f.id=pf.membership_id
    WHERE w.tenant_id=${tenantId}::uuid AND w.id=${parent.id}::uuid`;
    if (row) {
      const upload = operation === "upload";
      if (upload && !row.canUpload) return null;
      const crew = !upload && row.leader;
      return {
        action: upload ? "manageDefects" : "submitWork",
        intent: upload || crew ? "execute" : "read",
        facts: {
          tenantId,
          scopes: [
            {
              tenantId,
              kind: crew ? "crew" : "project",
              id: crew ? row.crew : row.project,
            },
          ],
          conditions: new Set(),
          explicitlyDenied: false,
        },
      };
    }
  }
  if (parent.kind === "submission") {
    const [row] = await tx.$queryRaw<
      { project: string; crew: string; leader: boolean; active: boolean }[]
    >`SELECT x.project_id AS project,x.brigade_id AS crew,m.user_id=${_identity.actorId}::uuid AS leader,
    p.status='ACTIVE' AND (SELECT e.state FROM project_assignment_event e WHERE e.tenant_id=x.tenant_id AND e.project_id=x.project_id AND e.assignment_id=x.id ORDER BY version DESC LIMIT 1)='IN_PROGRESS' AS active
    FROM project_assignment x JOIN project p ON p.id=x.project_id AND p.tenant_id=x.tenant_id
    JOIN project_brigade b ON b.tenant_id=x.tenant_id AND b.id=x.brigade_id
    JOIN iam_membership m ON m.tenant_id=b.tenant_id AND m.id=b.leader_id
    WHERE x.tenant_id=${tenantId}::uuid AND x.id=${parent.id}::uuid`;
    if (row) {
      if (operation === "upload" && (!row.leader || !row.active)) return null;
      return {
        action: "submitWork",
        intent: row.leader ? "execute" : "read",
        facts: {
          tenantId,
          scopes: [
            {
              tenantId,
              kind: row.leader ? "crew" : "project",
              id: row.leader ? row.crew : row.project,
            },
          ],
          conditions: new Set(),
          explicitlyDenied: false,
        },
      };
    }
  }
  if (parent.kind === "assignment") {
    const [task] = await tx.$queryRaw<
      { project: string; crew: string; leader: boolean }[]
    >`SELECT x.project_id AS project,x.brigade_id AS crew,m.user_id=${_identity.actorId}::uuid AS leader FROM project_assignment x JOIN project_brigade b ON b.tenant_id=x.tenant_id AND b.id=x.brigade_id JOIN iam_membership m ON m.tenant_id=b.tenant_id AND m.id=b.leader_id WHERE x.tenant_id=${tenantId}::uuid AND x.id=${parent.id}::uuid`;
    if (!task) return null;
    const crew = operation === "download" && task.leader;
    return {
      action: "assignCrews",
      intent: crew ? "read" : "execute",
      facts: {
        tenantId,
        scopes: [
          {
            tenantId,
            kind: crew ? "crew" : "project",
            id: crew ? task.crew : task.project,
          },
        ],
        conditions: new Set(),
        explicitlyDenied: false,
      },
    };
  }
  const [rule] = await tx.$queryRaw<
    { upload_intent: Intent; download_intent: Intent }[]
  >`
    SELECT upload_intent, download_intent FROM attachment_parent
    WHERE tenant_id=${tenantId}::uuid AND kind=${parent.kind} AND id=${parent.id}::uuid`;
  if (!rule) return null;
  const scopes = await tx.$queryRaw<Scope[]>`
    SELECT tenant_id AS "tenantId",scope_kind AS kind,scope_id AS id
    FROM attachment_parent_scope
    WHERE tenant_id=${tenantId}::uuid AND parent_kind=${parent.kind}
      AND parent_id=${parent.id}::uuid ORDER BY scope_kind,scope_id`;
  if (!scopes.length) return null;
  return {
    action: actions[parent.kind],
    intent:
      operation === "download" ? rule.download_intent : rule.upload_intent,
    facts: { tenantId, scopes, conditions: new Set(), explicitlyDenied: false },
  };
};

export function readAttachmentPolicy(env: NodeJS.ProcessEnv) {
  if (
    env.ATTACHMENT_MAX_BYTES === undefined &&
    env.ATTACHMENT_MEDIA_TYPES === undefined
  )
    return undefined;
  const maxBytes = z
    .string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.int().positive().max(0x3fffffff))
    .parse(env.ATTACHMENT_MAX_BYTES);
  const mediaTypes = z
    .array(z.enum(["image/png", "image/jpeg", "application/pdf"]))
    .min(1)
    .parse(env.ATTACHMENT_MEDIA_TYPES?.split(",").map((v) => v.trim()));
  return { maxBytes, mediaTypes, resolve: resolveAttachmentParent };
}
