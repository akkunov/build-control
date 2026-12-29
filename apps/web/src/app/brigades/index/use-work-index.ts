import { assignmentDrafts, type AssignmentDraft } from "../assignment-draft";
import { useEffect, useState } from "react";
import { access, readSession } from "../../login/auth-request";
import { reportKey, selectReportScope } from "../queue";

type Result = Awaited<ReturnType<typeof access.queryBrigades>>;
type Page = Extract<Result, { ok: true }>["data"];
type Index = NonNullable<Page["index"]>;
export type Inspection = NonNullable<Index["reviews"]>[number];
export type Task = Index["tasks"][number];
export type Plan = Index["plans"][number];
export type Site = Index["sites"][number];
export type Crew = Page["crews"][number];
export type Snapshot = Index & {
  tenant: string;
  name: string;
  actor: string;
  crews: Crew[];
  drafts: Set<string>;
  assignments: Map<string, AssignmentDraft>;
};
type State =
  | { status: "loading" | "offline" | "error" | "denied" }
  | { status: "ready"; data: Snapshot };

export function draftIds(actor: string, tenant: string, tasks: Task[]) {
  const ids = new Set<string>();
  try {
    for (const task of tasks)
      if (
        !task.completed &&
        sessionStorage.getItem(reportKey(actor, tenant, task.crewId, task.id))
      )
        ids.add(task.id);
  } catch {
    /* Draft storage is optional. Server data remains available. */
  }
  return ids;
}

async function fetchIndex(
  role: Index["role"],
  requested: string,
  withReviews: boolean,
  signal: AbortSignal,
): Promise<State> {
  const session = await readSession(signal);
  if (session.kind === "unavailable") throw Error();
  if (session.kind !== "authenticated" || !session.actor)
    return { status: "denied" };
  const tenant = session.workScopes?.find(
    (s) => s.role === role && (!requested || requested === s.tenantId),
  )?.tenantId;
  if (!tenant) return { status: "denied" };
  const tasks: Task[] = [],
    plans: Plan[] = [],
    reviews: Inspection[] = [],
    sites: Site[] = [],
    crews: Crew[] = [];
  let after: string | undefined;
  for (;;) {
    signal.throwIfAborted();
    const result: Result = await access.queryBrigades(
      {
        tenantId: tenant,
        indexRole: role,
        ...(withReviews ? { withReviews } : {}),
        ...(after ? { after } : {}),
      },
      signal,
    );
    signal.throwIfAborted();
    if (!result.ok || result.data.index?.role !== role) throw Error();
    const page = result.data.index;
    if (withReviews && !page.reviews) throw Error();
    if (page.reviews) reviews.push(...page.reviews);
    tasks.push(...page.tasks);
    plans.push(...page.plans);
    sites.push(...page.sites);
    crews.push(...result.data.crews);
    if (!page.next) {
      selectReportScope(session.actor, tenant);
      return {
        status: "ready",
        data: {
          ...page,
          tenant,
          name: session.displayName,
          actor: session.actor,
          crews,
          sites,
          tasks,
          reviews,
          plans,
          assignments:
            role === "ENG"
              ? assignmentDrafts(session.actor, tenant, plans)
              : new Map(),
          drafts:
            role === "BRG" ? draftIds(session.actor, tenant, tasks) : new Set(),
        },
      };
    }
    if (after && page.next <= after) throw Error();
    after = page.next;
  }
}
export function useWorkIndex(
  role: Index["role"],
  tenant: string,
  withReviews: boolean,
) {
  const [state, set] = useState<State>({ status: "loading" });
  const [attempt, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetchIndex(role, tenant, withReviews, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) set(value);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          set({ status: navigator.onLine ? "error" : "offline" });
      });
    return () => controller.abort();
  }, [role, tenant, attempt, withReviews]);
  return {
    state,
    retry: () => {
      set({ status: "loading" });
      reload((n) => n + 1);
    },
  };
}
