import { createHash, randomUUID } from "node:crypto";
import {
  deliveryRequest,
  deliveryResponse,
  reportsQuery,
} from "@build-control/contracts/access";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { memberships, type Identity } from "../access/service.js";
import { CommandError, executeCommand } from "../../common/command.js";
import { readReports } from "../reports/service.js";
import { inbox } from "./inbox.js";
import { readProfile } from "./profile.js";
import { projectSheet } from "./render.js";
const digest = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
export async function delivery(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = deliveryRequest.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    t = d.tenantId,
    user = actor.actorId;
  if (d.action === "PROFILE") {
    return db.$transaction((tx) => readProfile(tx, actor, t, d.role), {
      isolationLevel: "RepeatableRead",
    });
  }
  if (d.action === "INBOX") {
    if (d.home && d.viewAs) invalid();
    return db.$transaction(
      (tx) => inbox(tx, actor, t, d.home ?? d.viewAs, !!d.home),
      {
        isolationLevel: "RepeatableRead",
      },
    );
  }
  if (d.action === "DOWNLOAD") {
    const [job] = await db.$queryRaw<
      {
        query: unknown;
        locale: "ru" | "ky";
        digest: string;
        format: "PDF" | "XLSX";
        expired: boolean;
        failures: number;
        ready: boolean;
        too_large: boolean;
      }[]
    >`SELECT query,locale,digest,format,expires_at<=clock_timestamp() expired,failures,too_large,content IS NOT NULL ready FROM report_job WHERE tenant_id=${t}::uuid AND actor_id=${user}::uuid AND id=${d.jobId}::uuid`;
    if (!job) deny();
    const query = reportsQuery.parse(job.query);
    if (query.tenantId !== t) deny();
    // Ownership alone is insufficient: re-evaluate every row against live scopes.
    const current = await readReports(db, actor, query);
    if (digest(projectSheet(current, query, job.locale)) !== job.digest) deny();
    const state = job.expired
      ? "EXPIRED"
      : job.too_large
        ? "TOO_LARGE"
        : job.ready
          ? "READY"
          : job.failures >= 3
            ? "FAILED"
            : job.failures
              ? "RETRY"
              : "WAITING";
    let content: string | null = null;
    if (state === "READY") {
      const [file] = await db.$queryRaw<
        { content: Uint8Array }[]
      >`SELECT content FROM report_job WHERE tenant_id=${t}::uuid AND actor_id=${user}::uuid AND id=${d.jobId}::uuid AND expires_at>clock_timestamp() AND content IS NOT NULL`;
      if (!file) deny();
      content = Buffer.from(file.content).toString("base64");
    }
    return deliveryResponse.options[3].parse({
      action: d.action,
      state,
      format: job.format,
      content,
    });
  }
  if (
    d.action === "EXPORT" &&
    (d.query.tenantId !== t || !d.query.asOf || d.query.export)
  )
    invalid();
  const snapshot =
    d.action === "EXPORT"
      ? projectSheet(await readReports(db, actor, d.query), d.query, d.language)
      : null;
  // Only explicit, versioned rows from the displayed WH selection are eligible.
  // Sorting the write set also avoids deadlocks between overlapping selections.
  const targets =
    d.action === "READ"
      ? [
          {
            caseId: d.caseId,
            kind: d.kind,
            version: d.version,
            overdue: d.overdue,
          },
          ...(d.additional ?? []),
        ]
      : [];
  if (
    d.action === "READ" &&
    d.additional &&
    (d.viewAs !== "WH" ||
      new Set(targets.map((n) => n.kind + n.caseId)).size !== targets.length)
  )
    invalid();
  const id = randomUUID();
  return executeCommand(db, {
    tenantId: t,
    actorId: user,
    operation: "delivery." + d.action,
    commandKey: d.commandKey,
    correlationId,
    scopeId: d.action === "READ" ? d.caseId : t,
    payload: d,
    parseResult: (v) =>
      deliveryResponse.options[1].or(deliveryResponse.options[2]).parse(v),
    authorize: async (tx) => {
      const roles = await memberships(tx, actor, t);
      if (d.action === "READ") {
        const view = await inbox(tx, actor, t, d.viewAs);
        const current = new Map(view.items.map((n) => [n.kind + n.caseId, n]));
        for (const target of targets) {
          const n = current.get(target.kind + target.caseId);
          if (
            !n ||
            n.version !== target.version ||
            n.overdue !== target.overdue
          )
            deny();
        }
      }
      return d.action === "READ" && d.viewAs ? d.viewAs : roles[0]!.role;
    },
    apply: async (tx) => {
      if (d.action === "READ") {
        await tx.$executeRaw`INSERT INTO notice_read(tenant_id,actor_id,case_id,kind,version,overdue,id)
          SELECT ${t}::uuid,${user}::uuid,"caseId",kind,version,overdue,gen_random_uuid()
          FROM jsonb_to_recordset(${JSON.stringify(targets)}::jsonb) AS n("caseId" uuid,kind text,version int,overdue boolean)
          ORDER BY "caseId",kind,version,overdue ON CONFLICT DO NOTHING`;
        const [read] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM notice_read WHERE tenant_id=${t}::uuid AND actor_id=${user}::uuid AND case_id=${d.caseId}::uuid AND kind=${d.kind} AND version=${d.version}::int AND overdue=${d.overdue}`;
        if (!read) deny();
        return {
          factId: read.id,
          result: { id: read.id, version: d.version, action: d.action },
        };
      }
      await tx.$executeRaw`INSERT INTO report_job(tenant_id,id,actor_id,query,locale,format,digest,snapshot) VALUES(${t}::uuid,${id}::uuid,${user}::uuid,${JSON.stringify(d.query)}::jsonb,${d.language},${d.format},${digest(snapshot)},${JSON.stringify(snapshot)}::jsonb)`;
      return {
        factId: id,
        result: { id, version: 1 as const, action: d.action },
      };
    },
  });
}
