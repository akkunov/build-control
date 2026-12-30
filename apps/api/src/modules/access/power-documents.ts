import { Prisma } from "../../generated/prisma/client.js";
import type {
  PowersRequest,
  PowersResponse,
  Assignment,
} from "@build-control/contracts/access";
import type { Identity } from "./service.js";
import { previewRequest, requestChoices } from "../requests/powers.js";
import { planChoices } from "../projects/brigades.js";
import { openSubmissions } from "../projects/home.js";
import { openReports } from "../consumption/powers.js";
import { openLoans } from "../transfers/equipment.js";

type Document = PowersResponse["documents"][number];
export async function documents(
  tx: Prisma.TransactionClient,
  actor: Identity,
  q: PowersRequest,
  p: PowersResponse["projects"][number],
  now: Date,
  policies: Assignment["policies"],
  other: Assignment["policies"],
) {
  if (
    !q.document ||
    (q.document === "acceptWork" && (p.additional || p.acceptDenied)) ||
    (q.document === "confirmUsage" && p.additional)
  )
    return [];
  const t = q.tenantId;
  const query = {
    assignCrews: Prisma.sql`SELECT id,work AS name,"workKy" AS "nameKy", zone AS detail,trim_scale(remaining::numeric)::text AS amount,unit,revision AS version, deadline AS due,CASE WHEN remaining::numeric>0 THEN 'AVAILABLE' ELSE 'OCCUPIED' END AS status FROM (${planChoices(t, p.id)}) plans`,
    approveDemand: requestChoices(t, p.id, actor.actorId),
    acceptWork: openSubmissions(t, p.id, actor),
    confirmUsage: openReports(t, p.id, actor.actorId),
    extendReturn: openLoans(t, p.id, actor.actorId),
  }[q.document];
  const rows = await tx.$queryRaw<
    (Pick<Document, "id" | "name" | "detail" | "status"> & Partial<Document>)[]
  >(Prisma.sql`
 SELECT * FROM (${query}) d WHERE (${q.documentId ?? null}::uuid IS NULL OR id=${q.documentId ?? null}::uuid)
 AND (${q.after ?? null}::uuid IS NULL OR id>${q.after ?? null}::uuid) ORDER BY id LIMIT 31`);
  const result: Document[] = rows.map((row) => ({
    amount: null,
    unit: null,
    nameKy: null,
    version: null,
    own: false,
    due: null,
    lines: [],
    ...row,
  }));
  if (q.document === "approveDemand" && q.documentId && result[0])
    await previewRequest(tx, t, result[0], now, policies, other);
  return result;
}
