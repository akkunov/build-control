import { Prisma } from "../../generated/prisma/client.js";
import type {
  PowersResponse,
  Assignment,
} from "@build-control/contracts/access";
import { committedQuantity } from "../access/service.js";
import { applicable, withinLimits, type Demand } from "../access/delegation.js";
import { requestItems, lineDemand } from "./service.js";
type Document = PowersResponse["documents"][number];
type Policies = Assignment["policies"];

// A category ceiling can cover several lines in this very request. Include
// previous lines in the preview exactly as sequential commitDemand would.
function millionths(s: string) {
  const [n, f = ""] = s.split(".");
  return BigInt(n + f.padEnd(6, "0"));
}
function add(a: string, b: string) {
  const n = millionths(a) + millionths(b);
  return String(n / 1000000n) + "." + String(n % 1000000n).padStart(6, "0");
}

export async function previewRequest(
  tx: Prisma.TransactionClient,
  t: string,
  doc: Document,
  now: Date,
  policies: Policies,
  other: Policies,
) {
  if (doc.status !== "SUBMITTED") return;
  const items = await requestItems(tx, t, [doc.id]);
  const prior: Demand[] = [];
  for (const item of items) {
    const {
      name,
      quantity,
      unit,
      planned,
      remaining,
      covered,
      extra,
      current,
    } = item;
    const demand = lineDemand(item);
    const limits: Document["lines"][number]["limits"] = [];
    let blocked = false;
    for (const [rule, p] of [...policies, ...other].entries()) {
      if (p.subject === "scope" || !applicable(p, demand, now)) continue;
      let used = await committedQuantity(tx, t, p, demand, item.id);
      for (const earlier of prior)
        if (applicable(p, earlier, now)) used = add(used, earlier.quantity);
      const within = withinLimits(p, demand, used);
      if (!within) blocked = true;
      if (rule < policies.length) limits.push({ rule, used, within });
    }
    prior.push(demand);
    doc.lines.push({
      name,
      quantity,
      unit,
      planned,
      remaining,
      covered,
      extra,
      current,
      limits,
      allowed: current && extra === "0" && !blocked && limits.length > 0,
    });
  }
  doc.status =
    !doc.lines.length || doc.lines.some((l) => !l.current)
      ? "NEEDS_REVISION"
      : doc.lines.some((l) => l.extra !== "0")
        ? "EXCESS"
        : doc.lines.every((l) => l.allowed)
          ? "READY"
          : "LIMIT";
}

export function requestChoices(t: string, p: string, actor: string) {
  return Prisma.sql`SELECT r.id,r.reason AS name,b.label AS detail,r.due::text,
 CASE WHEN e.state='REVIEW' AND e.evidence->>'replyBy' IS NOT NULL THEN 'CLARIFY' ELSE e.state END AS status,
 e.version,r.author_id=${actor}::uuid AS own
 FROM supply_request r JOIN supply_current e ON e.tenant_id=r.tenant_id AND e.request_id=r.id
 JOIN project_brigade b ON b.tenant_id=r.tenant_id AND b.id=r.recipient_id
 WHERE r.tenant_id=${t}::uuid AND r.project_id=${p}::uuid`;
}
