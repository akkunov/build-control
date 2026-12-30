import type { PrismaClient } from "../../generated/prisma/client.js";
import {
  auditResponse,
  type AuditRequest,
} from "@build-control/contracts/access";
import { auditCopy } from "@build-control/contracts/audit";
import {
  AccessError,
  projectViewer,
  type Identity,
} from "../access/service.js";
import { render } from "../delivery/render.js";
import { directorJournal } from "./journal.js";

export async function readJournal(
  db: PrismaClient,
  id: Identity,
  q: AuditRequest,
) {
  if (q.mode !== "export") return directorJournal(db, id, q);
  if (!q.format || !q.language) throw new AccessError(422, "INVALID_REQUEST");
  const data = await directorJournal(db, id, q);
  const l = auditCopy(q.language);
  // Only public display fields, no identifiers of users, private notes or document payloads.
  const bytes = await render(q.format, {
    title: l.audit,
    subtitle: [
      l.zone,
      l.at + " " + l.date(data.asOf) + " " + l.time(data.asOf),
      q.from,
      q.to,
      q.section && l.sections[q.section],
      q.deviations && l.deviations,
      q.role,
    ]
      .filter(Boolean)
      .join(" · "),
    head: [l.when, l.version, l.section, l.what, l.where, l.who, l.result],
    rows: data.events.map((e) => [
      l.date(e.occurredAt) + " " + l.time(e.occurredAt),
      String(e.version),
      l.sections[e.section],
      l.title(e) + " · " + e.id,
      [e.name, e.document].filter(Boolean).join(" · "),
      e.actorRole,
      l.status(e),
    ]),
  });
  const viewer = await db.$transaction((tx) =>
    projectViewer(tx, id, q.tenantId),
  );
  if (!viewer.director) throw new AccessError(403, "FORBIDDEN");
  return auditResponse.parse({
    ...data,
    events: [],
    content: bytes.toString("base64"),
  });
}
