import { formatInputDate } from "@build-control/i18n/formatters";
import type { Language } from "../../work/labels";
import type { Supply } from "../supply/use-supply";
import { positive } from "../supply/use-supply";
import type { Copy } from "./labels";
import type { Labels } from "../supply/labels";

export type Selection = Partial<
  Record<
    | "group"
    | "subject"
    | "direction"
    | "route"
    | "state"
    | "project"
    | "start"
    | "end"
    | "tracking"
    | "holder"
    | "place"
    | "due"
    | "category",
    string
  >
>;
type Data = NonNullable<Supply["shipping"]>;
export type Move = Data["movements"][number];
export type Tool = Data["equipment"][number];
export type Loan = Data["loans"][number];
export type Dispute = Data["cases"][number];
export type Position = NonNullable<Data["stockOptions"]>[number];

export type Operation =
  | { kind: "PREPARE"; loan?: Loan }
  | {
      kind:
        | "AUTHORIZE"
        | "VOID"
        | "SHIP"
        | "ACCEPT"
        | "ISOLATE"
        | "REPORT_MISMATCH";
      move: Move;
      initialQuantity?: string;
      acceptedPart?: boolean;
    }
  | { kind: "REPORT_CASE"; position?: Position; missing?: boolean }
  | {
      kind:
        | "INVESTIGATE"
        | "APPROVE"
        | "RETURN"
        | "ASSIGN_REVIEWER"
        | "POST_CASE"
        | "CLOSE_CASE";
      record: Dispute;
    }
  | {
      kind:
        | "REGISTER_ASSET"
        | "REPORT_FAULT"
        | "SCHEDULE_INSPECTION"
        | "INSPECT_ASSET"
        | "QUARANTINE_ASSET"
        | "SEND_SERVICE"
        | "RETURN_SERVICE"
        | "RESTORE_ASSET";
      tool: Tool;
    }
  | { kind: "EXTEND_LOAN" | "REQUEST_EXTENSION" | "REQUEST_RETURN"; loan: Loan }
  | {
      kind: "APPROVE_EXTENSION" | "REJECT_EXTENSION";
      loan: Loan;
      request: Loan["requests"][number];
    };
export type Model = {
  d: Supply;
  data: Data;
  loansByPosition: ReadonlyMap<string, Loan[]>;
  language: Language;
  l: Copy;
  s: Labels;
  open: (op: Operation) => void;
  q: string;
  filter: string;
  onlyAction: boolean;
  selection?: Selection;
};
export const positionId = (
  p: Pick<Position, "locationId" | "materialId" | "assetId">,
) => [p.locationId, p.materialId, p.assetId ?? ""].join("/");
export function groupBy<T>(items: readonly T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const group = groups.get(id);
    if (group) group.push(item);
    else groups.set(id, [item]);
  }
  return groups;
}
export const indexLoans = (loans: readonly Loan[]) =>
  groupBy(
    loans.filter((loan) => positive(loan.remaining)),
    positionId,
  );
export function linkedLoans(m: Model, tool: Tool) {
  return m.loansByPosition.get(positionId(tool)) ?? [];
}
export const destinationId = (p: Position["targets"][number]) =>
  [p.id, p.lineId ?? ""].join("/");
export const isOpen = (x: Move) => !x.canceled && positive(x.remaining);
export function moveActions(move: Move): Operation[] {
  const a: Operation[] = [];
  if (move.canApprove) a.push({ kind: "AUTHORIZE", move });
  if (move.canSend) a.push({ kind: "SHIP", move });
  if (move.canCancel) a.push({ kind: "VOID", move });
  if (move.canReceive) {
    if (move.direction === "RETURN" && move.number)
      a.push({ kind: "REPORT_MISMATCH", move });
    if (!move.quarantineOnly) a.push({ kind: "ACCEPT", move });
    if (move.isolation.length) a.push({ kind: "ISOLATE", move });
  }
  return a;
}
export function moveState(l: Copy, x: Move) {
  return l[moveStatus(x)];
}
export function moveStatus(x: Move) {
  if (x.canceled) return "canceled";
  if (!isOpen(x))
    return positive(x.damaged)
      ? positive(x.received)
        ? "partialIsolation"
        : "damaged"
      : "accepted";
  if (positive(x.received) || positive(x.damaged)) return "partial";
  if (x.shipped)
    return x.canReceive
      ? x.quarantineOnly
        ? "QUARANTINE"
        : "incoming"
      : "travel";
  return x.approval !== "NONE" && !x.approved ? "waiting" : "ready";
}
export function caseActions(
  record: Dispute,
  role: Supply["role"],
): Operation[] {
  const a: Operation[] = [];
  if (record.reviewers.length) a.push({ kind: "ASSIGN_REVIEWER", record });
  if (record.canInvestigate) a.push({ kind: "INVESTIGATE", record });
  if (record.canApprove) a.push({ kind: "APPROVE", record });
  if (record.canApprove || record.canReturn) a.push({ kind: "RETURN", record });
  if (record.canPost) a.push({ kind: "POST_CASE", record });
  if (record.stage === "RESOLVED" && role !== "BRG")
    a.push({ kind: "CLOSE_CASE", record });
  return a;
}
export function resolutions(r: Dispute): NonNullable<Dispute["resolution"]>[] {
  switch (r.category) {
    case "DAMAGE":
      return r.inQuarantine
        ? r.individual
          ? ["WRITE_OFF", "DISMISS"]
          : ["RELOCATE", "WRITE_OFF", "DISMISS"]
        : ["QUARANTINE", "DISMISS"];
    case "SHORTAGE":
      return ["FOUND", "RELOCATE", "WRITE_OFF"];
    case "SURPLUS":
      return ["ADJUST", "DISMISS"];
    case "DOCUMENT":
      return ["REVERSE", "DISMISS"];
  }
}
export function serviceTargets(d: Supply, tool: Tool, kind: Operation["kind"]) {
  const places = d.stock?.locations ?? [],
    from = places.find((p) => p.id === tool.locationId);
  return places.filter(
    (p) =>
      p.active &&
      !p.successorId &&
      p.warehouseId === from?.warehouseId &&
      p.holderId === from.holderId &&
      (kind === "SEND_SERVICE"
        ? p.type === "SERVICE"
        : kind === "RESTORE_ASSET"
          ? ["ZONE", "TEMP"].includes(p.type)
          : p.type === "QUARANTINE"),
  );
}
export function toolActions(d: Supply, tool: Tool): Operation[] {
  const a: Operation[] = [];
  if (!tool.assetId || tool.kind === "TRANSIT") return a;
  if (!tool.number) {
    if (
      d.role === "WH" &&
      !tool.counting &&
      ["ZONE", "TEMP", "QUARANTINE"].includes(tool.kind)
    )
      a.push({ kind: "REGISTER_ASSET", tool });
    return a;
  }
  if (tool.condition !== "FAULT" && tool.kind !== "SERVICE")
    a.push({ kind: "REPORT_FAULT", tool });
  if (d.role === "DIR" && tool.inspectors.length)
    a.push({ kind: "SCHEDULE_INSPECTION", tool });
  if (tool.canInspect && tool.kind !== "SERVICE")
    a.push({ kind: "INSPECT_ASSET", tool });
  if (d.role === "WH" && tool.canService && !positive(tool.held)) {
    if (tool.kind === "QUARANTINE") {
      a.push({ kind: "SEND_SERVICE", tool });
      if (tool.condition === "FIT" && !tool.inspectionOverdue)
        a.push({ kind: "RESTORE_ASSET", tool });
    } else if (tool.kind === "SERVICE")
      a.push({ kind: "RETURN_SERVICE", tool });
    else if (["ZONE", "TEMP"].includes(tool.kind))
      a.push({ kind: "QUARANTINE_ASSET", tool });
  }
  return a;
}
export function loanActions(d: Supply, loan: Loan): Operation[] {
  if (!positive(loan.remaining) || positive(loan.returning)) return [];
  if (d.role === "WH" && loan.canRequestReturn)
    return [{ kind: "REQUEST_RETURN", loan }];
  const request = loan.requests.find((x) => x.status === "PENDING");
  if (d.role === "ENG" && loan.canExtend) {
    if (!request) return [{ kind: "EXTEND_LOAN", loan }];
    return request.canDecide
      ? [
          { kind: "APPROVE_EXTENSION", loan, request },
          { kind: "REJECT_EXTENSION", loan, request },
        ]
      : [];
  }
  if (d.role === "BRG") {
    const actions: Operation[] = [{ kind: "PREPARE", loan }];
    if (loan.canRequestExtension && !request)
      actions.push({ kind: "REQUEST_EXTENSION", loan });
    return actions;
  }
  return [];
}
export const extensionDraftKey = (d: Supply, loan: Loan) =>
  [d.draftKey, "REQUEST_EXTENSION", loan.id, loan.version].join(":");
export function positions(d: Supply, op: Operation) {
  const rows = d.shipping?.stockOptions ?? [];
  if (op.kind === "REPORT_CASE")
    return rows.filter(
      (p) =>
        (!op.missing || (p.returnable && p.kind === "BRIGADE")) &&
        (!op.position || positionId(op.position) === positionId(p)),
    );
  if (op.kind !== "PREPARE") return [];
  const { loan } = op;
  return rows.filter(
    (p) =>
      positive(p.available) &&
      p.targets.length > 0 &&
      (!loan ||
        (p.locationId === loan.locationId &&
          p.materialId === loan.materialId &&
          p.assetId === loan.assetId)),
  );
}
const timeZone = "Asia/Bishkek";
export function formatDay(day: string, language: Language) {
  if (language === "ky") return formatInputDate(language, new Date(day));
  return new Intl.DateTimeFormat("ru-KG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  }).format(new Date(day + "T00:00:00+06:00"));
}
export function journalStamp(at: Date, language: Language) {
  const clock = {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  } as const;
  if (language === "ky") {
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(at);
    return (
      formatDay(day, language) +
      " · " +
      new Intl.DateTimeFormat("ky-KG", clock).format(at)
    );
  }
  return new Intl.DateTimeFormat("ru-KG", {
    ...clock,
    day: "numeric",
    month: "long",
  }).format(at);
}
