import {
  auditName,
  auditQuery,
  auditText,
  type AuditPage,
} from "@build-control/contracts/audit";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";
import { memberships, type Identity } from "../access/service.js";
import { render } from "../delivery/render.js";
import { readAudit } from "./service.js";

// Use the same time zone, fixed columns, text-only cells and isolated PDF renderer as reports.
// No raw receipts, account IDs, names, policy bodies, free-form reasons or attachments.
export function auditSheet(data: AuditPage, lang: "ru" | "ky") {
  const ru = lang === "ru";
  const timestamp = new Intl.DateTimeFormat(lang + "-KG", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "Asia/Bishkek",
  });
  const safe = (s: string) =>
    s
      .replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, "—")
      .replace(/[^\s@]+@[^\s@]+/g, "—")
      .replace(/[\u0000-\u001f]/g, " ");
  return {
    title: ru ? "Аудит · Журнал событий" : "Аудит · Окуялар журналы",
    subtitle: [
      timestamp.format(new Date(data.asOf)),
      "Бишкек",
      String(data.total),
    ].join(" · "),
    head: ru
      ? [
          "Время",
          "Версия",
          "Раздел",
          "Роль",
          "Действие",
          "Объект и документ",
          "Результат",
        ]
      : [
          "Убакыт",
          "Версия",
          "Бөлүм",
          "Роль",
          "Аракет",
          "Объект жана документ",
          "Жыйынтык",
        ],
    rows: data.events.map((e) =>
      [
        timestamp.format(new Date(e.time)),
        String(e.version),
        auditName(lang, e.section),
        auditName(lang, e.role),
        auditText(lang, e.action),
        [
          e.project?.name,
          e.document,
          e.section === "REPORTS" ? e.subject : null,
        ]
          .filter(Boolean)
          .join(" · "),
        auditText(lang, e.outcome),
      ].map(safe),
    ),
  };
}

export async function auditResponse(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
): Promise<AuditPage> {
  const data = await readAudit(db, actor, input);
  const query = auditQuery.parse(input);
  if (!query.export) return data;
  const bytes = await render(
    query.export === "EXCEL" ? "XLSX" : "PDF",
    auditSheet(data, query.language ?? "ru"),
  );
  // Check the session again after rendering, including when the role was revoked during a long export.
  const roles = await db.$transaction((tx) =>
    memberships(tx, actor, query.tenantId),
  );
  if (!roles.some((m) => m.role === "DIR"))
    throw new CommandError(403, "FORBIDDEN");
  return { ...data, events: [], file: bytes.toString("base64") };
}
