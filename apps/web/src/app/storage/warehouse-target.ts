import type { Notice } from "../inbox/warehouse-events";
import { supplyHref } from "../../widgets/shell/supply-routes";

export function warehouseTarget(
  n: Pick<Notice, "kind" | "caseId">,
  tenant: string,
) {
  const href = (view: Parameters<typeof supplyHref>[1], hash: string) =>
    supplyHref(tenant, view) +
    "&document=" +
    encodeURIComponent(n.caseId) +
    hash;
  switch (n.kind) {
    case "CLOSURE":
      return "#closing-" + n.caseId;
    case "COUNT":
    case "COUNT_ACTIVE":
      return href("inventory", "");
    case "CASE":
    case "ESCALATED":
      return href("quarantine", "#control");
    case "RESERVE":
      return href("reserve", "#requests");
    case "INCOMING":
    case "OUTGOING":
      return href("transfers", "#moves");
    case "DISPATCH":
      return href("issue", "#transit");
    case "SAFETY":
    case "INSPECTION":
      return href("equipment", "#inspections");
    case "LATE_RETURN":
      return href("equipment", "#loans");
    default:
      return;
  }
}
