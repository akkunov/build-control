import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  accessPolicy,
  powersResponse,
  type Assignment,
  type PowersRequest,
  type PowersResponse,
} from "@build-control/contracts/access";
import { AccessError, memberships, type Identity } from "./service.js";
import { workResources } from "../projects/home.js";
import { documents } from "./power-documents.js";

type Policy = Assignment["policies"][number];
type Tx = Prisma.TransactionClient;
type History = PowersResponse["history"][number];
const unavailable = () => new AccessError(404, "TARGET_UNAVAILABLE");

// A personal summary must not expose directory bindings, foreign resource
// identifiers, command keys or the raw payload of an access event.
function describe(p: Policy) {
  const { action, subject, effect, from, until } = p;
  return {
    action,
    subject,
    effect,
    from,
    until,
    limit:
      p.subject === "scope"
        ? null
        : {
            periodStart: p.periodStart,
            periodEnd: p.periodEnd,
            absolute: p.absolute,
            percent: p.percent,
            unit: p.unit,
            crossProject: p.crossProject,
          },
  };
}
async function history(
  tx: Tx,
  q: PowersRequest,
  member: string,
  projects: Set<string>,
) {
  const t = q.tenantId;
  const rows = await tx.$queryRaw<
    (Omit<History, "rules"> & { policies: unknown })[]
  >`
 WITH changes AS (
 SELECT id,occurred_at,resource_id AS project_id,version,payload->>'reason' AS reason,payload->'policies' AS policies,
 CASE WHEN NOT (payload->>'active')::boolean THEN 'REVOKED'
 WHEN lag((payload->>'active')::boolean,1,false) OVER(PARTITION BY resource_id,generation ORDER BY version) THEN 'CHANGED' ELSE 'GRANTED' END AS kind
 FROM access_event WHERE tenant_id=${t}::uuid AND membership_id=${member}::uuid AND role='ENG' AND kind='project'
 UNION ALL
 SELECT id,occurred_at,project_id,version,detail->>'reason','[]'::jsonb,
 CASE WHEN next_foreman=${member}::uuid THEN 'RESPONSIBLE' ELSE 'REPLACED' END
 FROM project_event WHERE tenant_id=${t}::uuid AND kind IN ('CREATE','ASSIGN_FOREMAN')
 AND (next_foreman=${member}::uuid OR prior_foreman=${member}::uuid)
 )
 SELECT id,project_id AS "projectId",version,reason,policies,kind,
 to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at
 FROM changes WHERE (${q.projectId ?? null}::uuid IS NULL OR project_id=${q.projectId ?? null}::uuid)
 AND (${q.kind ?? null}::text IS NULL OR kind=${q.kind ?? null})
 AND (${q.before?.id ?? null}::uuid IS NULL OR (occurred_at,id)<(${q.before?.at ?? null}::timestamptz,${q.before?.id ?? null}::uuid))
 ORDER BY occurred_at DESC,id DESC LIMIT 31`;
  return rows.map(({ policies, ...e }) =>
    e.projectId && projects.has(e.projectId)
      ? {
          ...e,
          rules: accessPolicy
            .array()
            .parse(policies)
            .filter((p) => p.action !== "finance")
            .map(describe),
        }
      : { ...e, projectId: null, reason: null, rules: [] },
  );
}

export async function readPowers(
  db: PrismaClient,
  actor: Identity,
  q: PowersRequest,
) {
  return db.$transaction(
    async (tx) => {
      const member = (await memberships(tx, actor, q.tenantId)).find(
        (m) => m.role === "ENG",
      );
      if (!member) throw new AccessError(403, "FORBIDDEN");
      const [{ now }] = await tx.$queryRaw<
        [{ now: Date }]
      >`SELECT transaction_timestamp() AS now`;
      const { resources, denied } = await workResources(
        tx,
        actor,
        q.tenantId,
        "ENG",
        member.id,
        now,
      );
      const projects = resources.map(({ id, name, additional }) => ({
        id,
        name,
        additional,
        acceptDenied: denied.includes(id),
      }));
      const selected = projects.find((p) => p.id === q.projectId);
      if (q.projectId && !selected) throw unavailable();
      const events = q.history
        ? await history(tx, q, member.id, new Set(projects.map((p) => p.id)))
        : [];
      const grants =
        selected && !q.history
          ? await tx.$queryRaw<
              { role: string; version: number; policies: unknown }[]
            >`
 SELECT role,version,policies FROM access_assignment WHERE tenant_id=${q.tenantId}::uuid AND membership_id=${member.id}::uuid AND active AND kind='project' AND resource_id=${selected.id}::uuid`
          : [];
      const own = grants.find((g) => g.role === "ENG");
      const policies = accessPolicy
        .array()
        .parse(own?.policies ?? [])
        .filter((p) => p.action !== "finance");
      // Other simultaneous roles may restrict a decision, never expand ENG access.
      const constraints = grants
        .filter((g) => g.role !== "ENG")
        .flatMap((g) => accessPolicy.array().parse(g.policies));
      const docs =
        selected && q.document
          ? await documents(tx, actor, q, selected, now, policies, constraints)
          : [];
      if (q.documentId && !docs.length) throw unavailable();
      return powersResponse.parse({
        at: now.toISOString(),
        projects,
        version: own?.version ?? null,
        rules: policies.map(describe),
        history: events.slice(0, 30),
        documents: docs.slice(0, 30),
        more: events.length > 30 || docs.length > 30,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
