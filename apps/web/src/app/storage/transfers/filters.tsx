import { subtractVolume } from "../../projects/progress";
import { quarantineLabels } from "./quarantine-labels";
import { shipmentRoute, shipmentStatus } from "../supply/shipment";
import { handover } from "../supply/handover-labels";
import type { TransferView } from "../../../widgets/shell/supply-routes";
import { Picker } from "../../work/controls";
import { workLabels } from "../../work/labels";
import { positive } from "../supply/use-supply";
import {
  formatDay,
  linkedLoans,
  type Model,
  type Selection,
  type Loan,
  type Tool,
  moveStatus,
} from "./model";
import s from "../../work/work.module.css";
import css from "../supply/supply.module.css";
import styles from "./desk.module.css";

export function matchesLoan(selection: Selection, loan: Loan) {
  const { due, holder, project, tracking, place } = selection;
  return (
    (!holder || loan.holder === holder) &&
    (!project || loan.project === project) &&
    (!tracking || (tracking === "numbered") === !!loan.assetId) &&
    (!place || loan.location === place) &&
    (!due ||
      (due === "expired"
        ? loan.overdue
        : due === "returning"
          ? positive(loan.returning)
          : loan.due === due))
  );
}
export function blocked(x: Tool) {
  return (
    x.blocked ||
    x.inspectionOverdue ||
    x.kind === "QUARANTINE" ||
    x.kind === "SERVICE"
  );
}
export function matchesEquipment(m: Model, x: Tool) {
  const f = m.selection;
  if (!f) return true;
  return (
    !f.category &&
    (!f.project || f.project === x.project) &&
    (!f.place || f.place === x.location) &&
    (!f.holder || f.holder === x.holder) &&
    (!f.tracking || (f.tracking === "numbered") === !!x.assetId) &&
    (!f.due || linkedLoans(m, x).some((loan) => matchesLoan(f, loan))) &&
    (!f.state ||
      (f.state === "blocked"
        ? blocked(x)
        : f.state === "free"
          ? ["ZONE", "TEMP"].includes(x.kind) &&
            !blocked(x) &&
            !x.counting &&
            (!x.assetId || !!x.number) &&
            positive(subtractVolume(x.physical, x.held) ?? "0")
          : f.state === x.kind))
  );
}

export function warehouseFor(m: Model, id: string | null) {
  return m.d.stock?.warehouses.find((w) => w.id === id)?.name ?? m.s.wh;
}
export function routeName(x: { from: string; to: string }) {
  return x.from + " → " + x.to;
}
function options(values: (string | null | undefined)[]) {
  return Array.from(new Set(values.filter((v): v is string => !!v)))
    .sort()
    .map((v): [string, string] => [v, v]);
}

export function DeskFilters({
  m,
  view,
  tab,
  change,
  limit,
  reset,
}: {
  m: Model;
  view: TransferView;
  tab: string;
  change: (f: Selection) => void;
  limit: () => void;
  reset: () => void;
}) {
  const { data, l, language, selection: f = {}, s: t } = m;
  const gu = quarantineLabels[language];
  const shipments = view === "transfers" ? data.transfers : [];
  const journal = view === "transfers" || tab === "handover";
  const quarantine = view === "quarantine";
  const loans = tab === "loans" || tab === "history" || tab === "extensions";
  const inventory =
    tab === "history" && view === "equipment"
      ? [...data.loans, ...data.equipment]
      : loans
        ? data.loans
        : data.equipment;
  const places =
    tab === "stock"
      ? (data.stockOptions ?? []).filter((x) => x.kind === "QUARANTINE")
      : [...data.cases, ...data.equipment];
  const due = Array.from(new Set(data.loans.map((x) => x.due)))
    .sort()
    .map((day): [string, string] => [day, formatDay(day, language)]);
  function pick(
    key: keyof Selection,
    title: string,
    items: [string, string][],
  ) {
    return (
      <Picker
        label={title}
        items={items}
        value={f[key] ?? ""}
        onChange={(value) => change({ ...f, [key]: value })}
      />
    );
  }
  function date(key: "start" | "end", title: string) {
    return (
      <label>
        {title}
        <input
          type="date"
          value={f[key] ?? ""}
          onChange={(e) => change({ ...f, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <div data-desk-filters="" className={styles.filters}>
      <div className={[styles.choices, css.date].join(" ")}>
        {journal ? (
          <>
            {view === "transfers" &&
              pick(
                "direction",
                handover[language].directions,
                Array.from(
                  new Set([
                    ...data.movements.map((x) => x.direction),
                    ...shipments.map(() => "ISSUE" as const),
                  ]),
                ).map((key) => [key, handover[language][key]]),
              )}
            {pick(
              "route",
              l.anyRoute,
              options([
                ...data.movements.map(routeName),
                ...shipments.map((x) =>
                  shipmentRoute(x, warehouseFor(m, x.warehouseId)),
                ),
              ]),
            )}
            {pick(
              "state",
              l.allMoves,
              Array.from(
                new Set([
                  ...data.movements.map(moveStatus),
                  ...shipments.map(shipmentStatus),
                ]),
              ).map((key) => [key, l[key]]),
            )}
            {pick(
              "project",
              t.allSites,
              options([
                ...data.movements.flatMap((x) => [x.fromProject, x.toProject]),
                ...shipments.map((x) => x.project),
              ]),
            )}
            <div className={styles.period}>
              {date("start", l.fromDay)}
              {date("end", l.throughDay)}
            </div>
          </>
        ) : quarantine ? (
          <>
            {tab === "control" &&
              pick("subject", gu.all, [
                ["cases", gu.reports],
                ["tools", gu.tools],
              ])}
            {pick("place", l.anyPlace, options(places.map((x) => x.location)))}
            {tab !== "stock" && (
              <>
                {pick(
                  "category",
                  l.anyCategory,
                  Array.from(new Set(data.cases.map((x) => x.category))).map(
                    (k) => [k, l[k]],
                  ),
                )}
                {pick("state", l.anyCondition, [
                  ...(tab === "control"
                    ? [["blocked", l.checkStock] as [string, string]]
                    : []),
                  ...Array.from(new Set(data.cases.map((x) => x.stage)))
                    .filter((x) => tab === "history" || x !== "CLOSED")
                    .map((k): [string, string] => [k, l[k]]),
                ])}
                {pick(
                  "holder",
                  l.anyHolder,
                  options([
                    ...data.cases.flatMap((x) => [
                      x.holder,
                      x.assignedReviewer,
                      x.investigator,
                    ]),
                    ...data.equipment.map((x) => x.holder),
                  ]),
                )}
                <div className={styles.period}>
                  {date("start", l.fromDay)}
                  {date("end", l.throughDay)}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            {pick(
              "project",
              t.allSites,
              options(inventory.map((x) => x.project)),
            )}
            {pick("due", l.anyDue, [
              ["expired", l.expired],
              ["returning", l.returning],
              ...due,
            ])}
            {pick("tracking", l.tracking, [
              ["numbered", l.numbered],
              ["grouped", l.grouped],
            ])}
            {view !== "tools" && (
              <>
                {pick(
                  "holder",
                  l.anyHolder,
                  options(inventory.map((x) => x.holder)),
                )}
                {pick(
                  "place",
                  l.anyPlace,
                  options(inventory.map((x) => x.location)),
                )}
              </>
            )}
            {!loans &&
              pick(
                "state",
                l.allTools,
                view === "tools"
                  ? [["blocked", l.blocked]]
                  : [
                      ["free", l.free],
                      ["blocked", l.blocked],
                      ["BRIGADE", l.atCrew],
                      ["TRANSIT", l.travel],
                      ["QUARANTINE", l.QUARANTINE],
                      ["SERVICE", l.withdraw],
                    ],
              )}
            {view === "tools" &&
              tab === "history" &&
              pick("route", l.anyRoute, options(data.movements.map(routeName)))}
          </>
        )}
      </div>
      {f.start && f.end && f.start > f.end && (
        <p role="alert">{l.invalidPeriod}</p>
      )}
      <div className={s.actions}>
        <button aria-pressed={m.onlyAction} onClick={limit}>
          {l.pending}
        </button>
        <button onClick={reset}>{workLabels[language].reset}</button>
      </div>
    </div>
  );
}
