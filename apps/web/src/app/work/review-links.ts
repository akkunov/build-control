import { workHref } from "../../widgets/shell/work-routes.ts";
import { supplyHref } from "../../widgets/shell/supply-routes.ts";
import type { Task } from "../brigades/index/use-work-index";

type Check = Task["checks"][number];
export function reviewHref(tenant: string, check: Pick<Check, "kind" | "id">) {
  const id = encodeURIComponent(check.id);
  if (check.kind === "ACCEPT")
    return workHref(tenant, "acceptance") + "#inspect-" + id;
  if (check.kind === "EXPENSE" || check.kind === "CLARIFY")
    return (
      supplyHref(tenant, "expense") +
      "&document=" +
      id +
      (check.kind === "CLARIFY" ? "#clarify" : "#verify")
    );
}

export const inspectionFor = (task: Pick<Task, "checks">) =>
  task.checks.find((c) => c.kind === "ACCEPT");
