import { access, AuthInterruption } from "../login/auth-request";
import type { Directory } from "@build-control/contracts/access";
import type { Records } from "./access-model";
type Result<T extends (...args: never[]) => Promise<unknown>> = Extract<
  Awaited<ReturnType<T>>,
  { ok: true }
>["data"];
type Catalog = Result<typeof access.queryCatalog>;
type Index = NonNullable<Result<typeof access.queryBrigades>["index"]>;
export type Choices = {
  catalog: Catalog;
  tasks: Index["tasks"];
  plans: Index["plans"];
};

function failure(status: number): never {
  if (status === 401 || status === 403) throw new AuthInterruption("denied");
  throw new Error();
}
async function directory(tenantId: string, signal: AbortSignal) {
  const data: Directory = {
    members: [],
    resources: [],
    history: [],
    assignments: [],
    nextPage: null,
  };
  let page = 0;
  for (;;) {
    const r: Awaited<ReturnType<typeof access.directory>> =
      await access.directory({ tenantId, page }, signal);
    if (!r.ok) return failure(r.status);
    const batch = r.data;
    data.members.push(...batch.members);
    data.assignments.push(...batch.assignments);
    data.resources.push(...batch.resources);
    data.history.push(...batch.history);
    if (batch.nextPage === null) return data;
    if (batch.nextPage <= page) throw Error();
    page = batch.nextPage;
  }
}
async function responsibilities(tenantId: string, signal: AbortSignal) {
  const map = new Map<string, string>();
  let after: string | null = null;
  do {
    const r: Awaited<ReturnType<typeof access.queryProjects>> =
      await access.queryProjects(
        { tenantId, ...(after ? { after } : {}) },
        signal,
      );
    if (!r.ok) return failure(r.status);
    for (const p of r.data.projects)
      if (p.foremanId) map.set(p.id, p.foremanId);
    after = r.data.next;
  } while (after);
  return map;
}
export async function loadRecords(
  tenantId: string,
  signal: AbortSignal,
): Promise<Records> {
  const [data, foremen] = await Promise.all([
    directory(tenantId, signal),
    responsibilities(tenantId, signal),
  ]);
  return { ...data, foremen };
}
async function catalog(tenantId: string, signal: AbortSignal) {
  const materials: Catalog["materials"] = [];
  let after: string | null = null;
  for (;;) {
    const r: Awaited<ReturnType<typeof access.queryCatalog>> =
      await access.queryCatalog(
        { tenantId, ...(after ? { after } : {}) },
        signal,
      );
    if (!r.ok) return failure(r.status);
    materials.push(...r.data.materials);
    after = r.data.next;
    if (!after) return { ...r.data, materials };
  }
}
async function bases(tenantId: string, signal: AbortSignal) {
  const tasks: Index["tasks"] = [],
    plans: Index["plans"] = [];
  let after: string | null = null;
  for (;;) {
    const r: Awaited<ReturnType<typeof access.queryBrigades>> =
      await access.queryBrigades(
        { tenantId, indexRole: "DIR", ...(after ? { after } : {}) },
        signal,
      );
    if (!r.ok) return failure(r.status);
    const page = r.data.index;
    if (!page || page.role !== "DIR") throw Error();
    tasks.push(...page.tasks);
    plans.push(...page.plans);
    after = page.next;
    if (!after) return { tasks, plans };
  }
}
export async function loadChoices(
  tenantId: string,
  signal: AbortSignal,
): Promise<Choices> {
  const [items, work] = await Promise.all([
    catalog(tenantId, signal),
    bases(tenantId, signal),
  ]);
  return { catalog: items, ...work };
}
