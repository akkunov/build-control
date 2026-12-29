import { sumVolume } from "../../projects/progress";
import { groupBy, type Model } from "../index/model";
import type { Task, Inspection } from "../index/use-work-index";
import { acceptanceLabels } from "./labels";

export type Review = Inspection & { task: Task };
export const positive = (s: string) => /[1-9]/.test(s);
export const activeIssue = (r: Review) =>
  r.defect?.status === "OPEN" || r.defect?.status === "CHECK";
export const inspectHref = (r: Review) => "#inspect-" + r.id;
export const submitHref = (t: Task) => "#submit-" + t.id;
const risk = (r: Review) => Number(!!r.defect?.action);
export function acceptanceModel(m: Model) {
  const tasks = new Map(m.tasks.map((t) => [t.id, t]));
  const reviews = (m.data.reviews ?? []).flatMap((r) => {
    const task = tasks.get(r.assignmentId);
    return task ? [{ ...r, task }] : [];
  });
  const zone = { timeZone: "Asia/Bishkek" };
  const day = new Intl.DateTimeFormat("sv-SE", zone),
    clock = new Intl.DateTimeFormat("ru-KG", {
      ...zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  const localDay = (at: string) => day.format(new Date(at));
  const stamp = (at: string) =>
    (localDay(at) === m.today ? m.l.today : m.day(localDay(at))) +
    " " +
    clock.format(new Date(at));
  const pending = reviews
    .filter((r) => !r.decision)
    .sort((a, b) => a.at.localeCompare(b.at));
  const history = reviews
    .filter((r) => r.decision)
    .sort((a, b) => b.decision!.at.localeCompare(a.decision!.at));
  const issues = history
    .filter(activeIssue)
    .sort(
      (a, b) =>
        risk(b) - risk(a) ||
        (a.defect?.due ?? "~").localeCompare(b.defect?.due ?? "~"),
    );
  const byTask = groupBy(reviews, (r) => r.assignmentId);
  const ready =
    m.data.role === "BRG"
      ? m.active.filter((t) => {
          if (t.state !== "IN_PROGRESS") return false;
          const rows = byTask.get(t.id) ?? [];
          if (rows.some((r) => activeIssue(r) && r.defect?.action))
            return false;
          // A CHECK is already represented by its replacement submission.
          const held = rows.map((r) =>
            r.decision
              ? r.defect?.status === "OPEN"
                ? r.decision.returned
                : "0"
              : r.quantity,
          );
          return sumVolume([t.accepted, ...held]) !== t.quantity;
        })
      : [];
  return {
    ...m,
    pending,
    issues,
    history,
    ready,
    byTask,
    stampAt: stamp,
    localDay,
    reviews,
    copy: acceptanceLabels[m.language],
    mine: m.data.role === "BRG",
  };
}
export type Workspace = ReturnType<typeof acceptanceModel>;
