import { randomUUID } from "node:crypto";
import {
  deliveryRequest,
  deliveryResponse,
  reportsQuery,
  supplierQuery,
} from "@build-control/contracts/access";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { memberships, type Identity } from "../access/service.js";
import { CommandError, executeCommand } from "../../common/command.js";
import { readReports } from "../reports/service.js";
import { inbox } from "./inbox.js";
import { readProfile } from "./profile.js";
import { digest, projectSheet } from "./render.js";
import { supplierDocument } from "../norms/supplier.js";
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
    const order = supplierQuery.safeParse(job.query);
    if (d.forPrint && (!order.success || job.format !== "PDF")) invalid();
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
    const download = async (
      tx: Prisma.TransactionClient,
      form?: Awaited<ReturnType<typeof supplierDocument>>,
    ) => {
      let content: string | null = null;
      if (state === "READY") {
        const [file] = await tx.$queryRaw<
          { content: Uint8Array }[]
        >`SELECT content FROM report_job WHERE tenant_id=${t}::uuid AND actor_id=${user}::uuid AND id=${d.jobId}::uuid AND expires_at>clock_timestamp() AND content IS NOT NULL`;
        if (!file) deny();
        if (!d.forPrint) content = Buffer.from(file.content).toString("base64");
      }
      return deliveryResponse.options[3].parse({
        action: d.action,
        state,
        format: job.format,
        content,
        ...(form && d.forPrint && state === "READY" ? { form } : {}),
      });
    };
    if (order.success) {
      if (order.data.tenantId !== t) deny();
      return db.$transaction(
        async (tx) => {
          const form = await supplierDocument(
            tx,
            actor,
            order.data,
            job.locale,
          );
          if (digest(form) !== job.digest)
            throw new CommandError(409, "VERSION_CONFLICT");
          return download(tx, form);
        },
        { isolationLevel: "RepeatableRead" },
      );
    }
    const query = reportsQuery.parse(job.query);
    if (query.tenantId !== t) deny();
    // Ownership alone is insufficient: re-evaluate every row against live scopes.
    const current = await readReports(db, actor, query);
    if (digest(projectSheet(current, query, job.locale)) !== job.digest) deny();
    return download(db);
  }
  if (d.action === "EXPORT" && d.query.tenantId !== t) invalid();
  const report = d.action === "EXPORT" && "report" in d.query ? d.query : null;
  const order = d.action === "EXPORT" && "document" in d.query ? d.query : null;
  if (report && (!report.asOf || report.export)) invalid();
  const snapshot =
    report && d.action === "EXPORT"
      ? projectSheet(await readReports(db, actor, report), report, d.language)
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
    scopeId: d.action === "READ" ? d.caseId : (order?.projectId ?? t),
    exclusiveTenant: !!order,
    payload: d,
    parseResult: (v) =>
      deliveryResponse.options[1].or(deliveryResponse.options[2]).parse(v),
    authorize: async (tx) => {
      const roles = await memberships(tx, actor, t);
      if (order) {
        if (!roles.some((row) => row.role === "DIR")) deny();
        return "DIR";
      }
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
      const frozen = order
        ? await supplierDocument(tx, actor, order, d.language)
        : snapshot;
      if (!frozen) invalid();
      await tx.$executeRaw`INSERT INTO report_job(tenant_id,id,actor_id,query,locale,format,digest,snapshot) VALUES(${t}::uuid,${id}::uuid,${user}::uuid,${JSON.stringify(d.query)}::jsonb,${d.language},${d.format},${digest(frozen)},${JSON.stringify(frozen)}::jsonb)`;
      return {
        factId: id,
        result: { id, version: 1 as const, action: d.action },
      };
    },
  });
}
