export const workViews = {
  work: { role: "DIR", section: "work" },
  teams: { role: "DIR", section: "teams" },
  sites: { role: "ENG", section: "projects" },
  jobs: { role: "ENG", section: "work" },
  crews: { role: "ENG", section: "teams" },
  mine: { role: "BRG", section: "tasks" },
} as const;
export type WorkView = keyof typeof workViews;
export function isWorkView(key: unknown): key is WorkView {
  return typeof key === "string" && Object.hasOwn(workViews, key);
}
export const workHref = (tenant: string, view: WorkView) =>
  "/brigades?" +
  (tenant ? "tenant=" + encodeURIComponent(tenant) + "&" : "") +
  "view=" +
  view;
