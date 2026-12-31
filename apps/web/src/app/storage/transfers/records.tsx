import { Icon } from "@build-control/ui";
import { icon_info } from "@build-control/ui/icons";
import { Evidence } from "./evidence";
import { quarantineLabels } from "./quarantine-labels";
import qc from "./quarantine.module.css";
import { subtractVolume, sumVolume } from "../../projects/progress";
import {
  ShipmentEntry,
  shipmentStatus,
  shipmentRoute,
} from "../supply/shipment";
import { handover } from "../supply/handover-labels";
import { useState } from "react";
import styles from "./desk.module.css";
import {
  icon_arrow_left_right,
  icon_circle_alert,
  icon_triangle_alert,
  icon_boxes,
  icon_clipboard_list,
  icon_wrench,
} from "@build-control/ui/icons";
import { matches } from "../../work/labels";
import s from "../../work/work.module.css";
import { Entry, Records, Numbers } from "../supply/lists";
import { amount, positive } from "../supply/use-supply";
import {
  blocked as isBlocked,
  matchesEquipment,
  matchesLoan,
  routeName,
  warehouseFor,
} from "./filters";
import {
  caseActions,
  formatDay,
  isOpen,
  loanActions,
  linkedLoans,
  groupBy,
  moveActions,
  moveState,
  moveStatus,
  positionId,
  toolActions,
  type Model,
  type Dispute,
  type Operation,
  type Tool,
  type Loan,
} from "./model";

import { equipmentLabels } from "./equipment-labels";

const join = (...xs: (string | null | undefined)[]) =>
  xs.filter(Boolean).join(" · ");
function Commands({ m, items }: { m: Model; items: Operation[] }) {
  if (!items.length) return null;
  return (
    <div className={s.actions}>
      {items.map((op) => (
        <button key={op.kind} data-command={op.kind} onClick={() => m.open(op)}>
          {op.kind === "PREPARE" && op.loan ? m.l.return : m.l[op.kind]}
        </button>
      ))}
    </div>
  );
}
export function MoveInfo({
  m,
  x,
}: {
  m: Model;
  x: Model["data"]["movements"][number];
}) {
  const { l, s: t } = m;
  const h = handover[m.language],
    eq = equipmentLabels[m.language];
  return (
    <>
      <p>{join(formatDay(x.createdDay, m.language), x.reason)}</p>
      <h3>
        {h[x.direction]} · {x.document}
      </h3>
      <p>
        {x.from} → {x.to}
      </p>
      <Numbers
        items={[
          [x.shipped ? h.sent : t.qty, amount(x.quantity, x.unit)],
          [h.good, amount(x.received, x.unit)],
          [l.damaged, amount(x.damaged, x.unit)],
          ...(isOpen(x)
            ? [
                [
                  x.shipped ? h.remaining : t.left,
                  amount(x.remaining, x.unit),
                ] as [string, string],
              ]
            : []),
        ]}
      />
      {x.shipped &&
        isOpen(x) &&
        (positive(x.received) || positive(x.damaged)) && (
          <small>
            {h.late} · {amount(x.remaining, x.unit)}
          </small>
        )}
      {x.number && <p>{join(x.number, x.kit)}</p>}
      {!!x.checks.length && (
        <div className={styles.history}>
          <h3>{eq.checks}</h3>
          {x.checks.map((c) => (
            <div key={c.revision}>
              <strong>
                {join(
                  c.outcome === "ACCEPT"
                    ? eq.accepted
                    : c.outcome === "ISOLATE"
                      ? eq.isolated
                      : eq[c.outcome],
                  c.observed,
                )}
              </strong>
              <small>{join(c.at, c.actor, c.document)}</small>
              <p>{c.reason}</p>
            </div>
          ))}
        </div>
      )}
      {x.events.length > 0 && <h3>{h.result}</h3>}
      {x.events.map((e, i) => (
        <small key={i}>
          {join(
            e.at,
            h[e.kind],
            e.document,
            e.quantity ? amount(e.quantity, x.unit) : null,
            e.reason,
          )}
        </small>
      ))}
      <Commands m={m} items={moveActions(x)} />
    </>
  );
}
function ExtensionHistory({ loan, m }: { loan: Loan; m: Model }) {
  const { l, language } = m;
  const eq = equipmentLabels[language];
  if (!loan.requests.length && !loan.earlyReturns.length) return null;
  return (
    <div className={styles.history}>
      {loan.earlyReturns.map((r, i) => (
        <div key={i} data-early-return={r.current ? "active" : "past"}>
          <strong>
            {join(
              r.current ? eq.early : eq.past,
              formatDay(r.requested, language),
            )}
          </strong>
          <small>
            {join(r.at, r.actor, l.deadline, formatDay(r.planned, language))}
          </small>
          <p>{r.reason}</p>
        </div>
      ))}
      {!!loan.requests.length && <h3>{l.extensionHistory}</h3>}
      {loan.requests.map((r) => (
        <div key={r.id} data-review={r.status}>
          <strong>
            {l[r.status]} · {formatDay(r.currentDue, language)} →{" "}
            {formatDay(r.requestedDue, language)}
          </strong>
          <small>{join(r.at, r.actor, r.document)}</small>
          <p>{r.reason}</p>
          {r.decidedAt && (
            <small>{join(r.decidedAt, r.reviewer, r.decisionReason)}</small>
          )}
          {r.status === "PENDING" && <small>{l.extensionHelp}</small>}
        </div>
      ))}
    </div>
  );
}
export function ToolInfo({
  m,
  x,
  loan,
}: {
  m: Model;
  x: Tool;
  loan: Loan | undefined;
}) {
  const { d, language, l, s: t } = m;
  const eq = equipmentLabels[language];
  const group =
    !x.assetId && d.role === "WH"
      ? m.data.equipment.filter(
          (y) => y.materialId === x.materialId && !y.assetId,
        )
      : [];
  return (
    <>
      <Numbers
        items={[
          [l.owner, x.holder],
          [t.qty, amount(x.physical, x.unit)],
          [t.held, amount(x.held, x.unit)],
        ]}
      />
      {(x.number || x.crew || x.project) && (
        <p>{join(x.number, x.kit, x.project, x.crew)}</p>
      )}
      {x.counting && <p>{eq.counting}</p>}
      {!!group.length && (
        <div className={styles.history}>
          <h3>{eq.locations}</h3>
          {group.map((y) => (
            <div key={y.locationId}>
              <strong>
                {join(y.location, y.crew, amount(y.physical, y.unit))}
              </strong>
              <small>
                {join(
                  y.holder,
                  positive(y.held)
                    ? t.held + " " + amount(y.held, y.unit)
                    : null,
                  y.counting ? eq.counting : null,
                )}
              </small>
            </div>
          ))}
          <strong>
            {join(
              eq.total,
              amount(sumVolume(group.map((y) => y.physical)), x.unit),
            )}
          </strong>
        </div>
      )}
      {x.condition && (
        <p>
          {join(
            l[x.condition],
            x.inspector,
            x.inspectionDue
              ? l.inspectDue + " " + formatDay(x.inspectionDue, language)
              : null,
          )}
        </p>
      )}
      {x.history.map((e, i) => (
        <small key={i}>
          {join(
            e.at,
            e.document,
            e.from && e.to ? e.from + " → " + e.to : (e.to ?? e.from),
            amount(e.quantity, x.unit),
          )}
        </small>
      ))}
      {x.serviceHistory.map((e, i) => (
        <small key={i}>
          {join(
            e.at,
            e.document,
            e.actor,
            e.reason,
            e.inspector,
            e.passed === null ? null : e.passed ? l.passed : l.failed,
          )}
        </small>
      ))}
      <Commands m={m} items={toolActions(d, x)} />
      {(x.assetId
        ? loan
          ? [loan]
          : []
        : linkedLoans(m, x).filter((row) => matchesLoan(m.selection ?? {}, row))
      ).map((row) => (
        <div className={styles.history} key={row.id}>
          <strong>
            {join(
              row.document,
              amount(row.remaining, row.unit),
              l.due + " " + formatDay(row.due, language),
            )}
          </strong>
          <ExtensionHistory loan={row} m={m} />
          <Commands m={m} items={loanActions(d, row)} />
        </div>
      ))}
    </>
  );
}
export function visibleMoves(m: Model) {
  const { data, selection: f = {} } = m;
  return data.movements.filter(
    (x) =>
      matches(
        m.q,
        x.material,
        x.number,
        x.kit,
        ...x.checks.flatMap((c) => [c.document, c.observed, c.reason]),
        x.document,
        x.reason,
        x.fromProject,
        x.toProject,
        x.from,
        x.to,
        ...x.events.map((e) => e.document),
      ) &&
      matches(m.filter, x.from, x.to) &&
      (!f.direction || x.direction === f.direction) &&
      (!f.route || routeName(x) === f.route) &&
      (!f.state || moveStatus(x) === f.state) &&
      (!f.project ||
        x.fromProject === f.project ||
        x.toProject === f.project) &&
      (!f.start || x.createdDay >= f.start) &&
      (!f.end || x.createdDay <= f.end) &&
      (!m.onlyAction || moveActions(x).length),
  );
}
export function Movements({ m, tab }: { m: Model; tab: string }) {
  const { l, s: t } = m;
  const rows = visibleMoves(m);
  const f = m.selection ?? {};
  const shipments =
    m.d.view === "transfers" && !m.onlyAction && tab !== "mine"
      ? m.data.transfers.filter((x) => {
          const route = shipmentRoute(x, warehouseFor(m, x.warehouseId));
          return (
            (!f.direction || f.direction === "ISSUE") &&
            (!f.route || f.route === route) &&
            (!f.state || f.state === shipmentStatus(x)) &&
            (!f.project || f.project === x.project) &&
            (!f.start || x.createdDay >= f.start) &&
            (!f.end || x.createdDay <= f.end) &&
            matches(
              m.q,
              x.document,
              x.material,
              x.carrier,
              route,
              ...x.events.map((e) => e.document),
            )
          );
        })
      : [];
  function group(open: boolean) {
    const visible = rows.filter(
      (x) =>
        isOpen(x) === open &&
        (tab !== "mine" || x.canReceive) &&
        (tab !== "travel" || x.shipped),
    );
    return (
      <Records
        l={t}
        title={open ? l.open : l.completed}
        rows={[
          ...visible.map((x) => (
            <Entry
              key={x.id}
              icon={icon_arrow_left_right}
              title={join(x.document, x.material)}
              sub={join(
                routeName(x),
                amount(x.quantity, x.unit),
                open && (positive(x.damaged) || positive(x.received))
                  ? t.left + " " + amount(x.remaining, x.unit)
                  : null,
              )}
              value={moveState(l, x)}
              tone={
                x.canceled
                  ? "plain"
                  : !open
                    ? positive(x.damaged)
                      ? "warn"
                      : "ok"
                    : x.canReceive
                      ? "blue"
                      : x.shipped
                        ? "plain"
                        : "warn"
              }
            >
              <MoveInfo m={m} x={x} />
            </Entry>
          )),
          ...shipments
            .filter((x) => positive(x.remaining) === open)
            .map((x) => (
              <ShipmentEntry
                x={x}
                key={"dispatch-" + x.id}
                language={m.language}
                warehouse={warehouseFor(m, x.warehouseId)}
              />
            )),
        ]}
      />
    );
  }
  return (
    <>
      {tab !== "history" && group(true)}
      {["moves", "handover", "history"].includes(tab) && group(false)}
    </>
  );
}

export function matchesTool(m: Model, x: Tool) {
  return (
    matchesEquipment(m, x) &&
    matches(
      m.q,
      x.name,
      x.number,
      x.kit,
      x.crew,
      x.project,
      x.holder,
      x.location,
      x.inspector,
      ...x.history.map((e) => e.document),
      ...x.serviceHistory.map((e) => e.document),
    ) &&
    matches(m.filter, x.location) &&
    (!m.onlyAction ||
      toolActions(m.d, x).length ||
      linkedLoans(m, x).some((loan) => loanActions(m.d, loan).length))
  );
}
function toolEntry(m: Model, x: Tool, control = false) {
  const { l, s: t, language, d } = m;
  const loan = linkedLoans(m, x).find((o) => matchesLoan(m.selection ?? {}, o));
  const due = loan ? l.due + " " + formatDay(loan.due, language) : null;
  const pending = linkedLoans(m, x).some((o) =>
    o.requests.some((r) => r.status === "PENDING"),
  );
  const blocked = isBlocked(x);
  const free = subtractVolume(x.physical, x.held);
  const status = x.counting
    ? equipmentLabels[language].counting
    : x.kind === "SERVICE"
      ? l.withdraw
      : x.kind === "TRANSIT"
        ? l.travel
        : control && x.canInspect
          ? l.check
          : blocked
            ? l.blocked
            : loan?.overdue
              ? l.expired
              : x.kind === "BRIGADE"
                ? d.role === "BRG" && due
                  ? due
                  : l.atCrew
                : positive(x.held)
                  ? free && positive(free)
                    ? join(l.free, amount(free, x.unit))
                    : t.held
                  : x.assetId
                    ? l.free
                    : join(l.free, amount(x.physical, x.unit));
  return (
    <Entry
      icon={x.assetId ? icon_wrench : icon_boxes}
      key={[x.locationId, x.materialId, x.assetId].join("/")}
      title={control ? join(x.number, x.name) : x.name}
      sub={join(
        control ? null : x.number,
        x.crew ?? x.location,
        control && x.inspectionDue
          ? join(l.inspectDue, formatDay(x.inspectionDue, language))
          : loan && d.role === "WH"
            ? null
            : (x.kit ?? (!x.assetId ? l.grouped : null)),
        d.role === "BRG" ? null : due,
        pending ? l.PENDING : null,
      )}
      value={status}
      tone={
        x.counting || blocked || loan?.overdue
          ? "warn"
          : loan || x.kind === "TRANSIT"
            ? "blue"
            : positive(x.held)
              ? "plain"
              : "ok"
      }
    >
      <ToolInfo m={m} x={x} loan={loan} />
    </Entry>
  );
}
export function upcoming(m: Model) {
  return m.data.loans
    .filter((x) => positive(x.remaining))
    .sort((a, b) => a.due.localeCompare(b.due));
}
export function loanEntry(m: Model, x: Loan, reminder = false) {
  const { l, d, language } = m;
  const active = positive(x.remaining);
  const compact = d.view === "equipment" && active;
  const review = x.requests[0],
    eq = equipmentLabels[language];
  const days = (Date.parse(x.due) - Date.parse(x.today)) / 86400000;
  const forms = { one: "день", few: "дня", many: "дней" };
  const plural = new Intl.PluralRules("ru").select(days);
  const dueIn =
    days === 0
      ? eq.today
      : days < 0
        ? l.expired
        : days +
          " " +
          (language === "ky"
            ? "күн"
            : plural === "one" || plural === "few"
              ? forms[plural]
              : forms.many);
  const deadline =
    days === 0
      ? eq.today
      : join(days < 0 ? eq.late : eq.left, String(Math.abs(days)));
  return (
    <Entry
      key={x.id}
      icon={reminder ? icon_circle_alert : icon_wrench}
      title={
        reminder || compact
          ? join(l.due + " " + formatDay(x.due, language), x.name)
          : join(x.name, x.number)
      }
      sub={
        reminder
          ? l.loanHelp
          : compact
            ? join(
                x.number ?? amount(x.remaining, x.unit),
                x.project ?? x.location,
                x.holder,
                x.earlyReturns.some((r) => r.current) ? eq.early : null,
              )
            : join(
                x.document,
                x.crew,
                x.project,
                x.holder,
                x.location,
                amount(x.remaining, x.unit),
                x.earlyReturns.some((r) => r.current)
                  ? eq.early
                  : review && l[review.status],
              )
      }
      tone={!active ? "ok" : x.overdue ? "error" : "blue"}
      value={
        reminder
          ? ""
          : !active
            ? l.returned
            : x.overdue
              ? l.expired
              : positive(x.returning)
                ? l.returning
                : compact
                  ? dueIn
                  : l.due + " " + formatDay(x.due, language)
      }
    >
      {(reminder || compact) && (
        <p>{join(x.number, x.document, x.crew, x.location, x.holder)}</p>
      )}
      {active && <strong>{deadline}</strong>}
      <p>{join(x.kit, m.s.qty, amount(x.quantity, x.unit))}</p>
      {x.extensions.length > 0 && (
        <p>{join(l.originalDue, formatDay(x.originalDue, language))}</p>
      )}
      <p>
        {join(
          l.onLoan,
          amount(x.remaining, x.unit),
          l.returning,
          amount(x.returning, x.unit),
          l.due,
          formatDay(x.due, language),
        )}
      </p>
      {x.extensions.map((e, i) => (
        <small key={i}>
          {join(e.document, e.actor, e.reason, formatDay(e.due, language))}
        </small>
      ))}
      <ExtensionHistory m={m} loan={x} />
      <Commands m={m} items={loanActions(d, x)} />
    </Entry>
  );
}
export function Equipment({ m, tab }: { m: Model; tab: string }) {
  const { l, s: t, data, d } = m;
  const [bySite, setBySite] = useState(false);
  const returns =
    d.role === "WH" && (tab === "loans" || tab === "history")
      ? data.movements.filter(
          (x) =>
            x.returnable &&
            x.direction === "RETURN" &&
            (tab === "history" ? !!x.checks.length : x.canReceive) &&
            (!m.onlyAction || x.canReceive) &&
            (!m.selection?.tracking ||
              (m.selection.tracking === "numbered") === x.individual) &&
            (!m.selection?.project ||
              [x.fromProject, x.toProject].includes(m.selection.project)) &&
            (!m.selection?.place ||
              [x.from, x.to].includes(m.selection.place)) &&
            !m.selection?.holder &&
            !m.selection?.due &&
            !m.selection?.route &&
            matches(
              m.q,
              x.document,
              x.from,
              x.to,
              x.material,
              x.number,
              x.kit,
              ...x.checks.flatMap((c) => [c.observed, c.document, c.reason]),
            ),
        )
      : [];
  const eq = equipmentLabels[m.language],
    group = m.selection?.group;
  if (tab === "loans" || tab === "history" || tab === "extensions") {
    const heading =
      tab === "extensions" && d.role === "ENG"
        ? l.extensionHistory
        : tab === "loans"
          ? d.role === "WH"
            ? eq.toStore
            : l.loans
          : l.issued;
    const loans = data.loans
      .filter(
        (x) =>
          (tab !== "loans" || d.role !== "WH" || positive(x.remaining)) &&
          (tab !== "extensions" ||
            (d.role === "ENG"
              ? x.requests.some((r) => r.canDecide)
              : x.requests.length > 0)) &&
          matchesLoan(m.selection ?? {}, x) &&
          !m.selection?.route &&
          matches(
            m.q,
            x.name,
            x.number,
            x.crew,
            x.id,
            x.kit,
            x.project,
            ...x.earlyReturns.flatMap((r) => [r.reason, r.actor]),
            x.holder,
            x.location,
            x.document,
            ...x.extensions.map((e) => e.document),
            ...x.requests.flatMap((r) => [
              r.reason,
              r.actor,
              r.reviewer,
              r.decisionReason,
            ]),
          ) &&
          matches(m.filter, x.location) &&
          (!m.onlyAction || loanActions(d, x).length),
      )
      .sort((a, b) =>
        d.role === "WH" && tab === "loans"
          ? a.due.localeCompare(b.due)
          : Number(b.requests.some((r) => r.status === "PENDING")) -
            Number(a.requests.some((r) => r.status === "PENDING")),
      );
    const groups = groupBy(loans, (x) =>
      group === "holder"
        ? x.holder
        : group === "project"
          ? (x.project ?? x.location)
          : heading,
    );
    return (
      <>
        {(!!returns.length || group === "incoming") && (
          <Records
            title={group === "incoming" ? eq.incoming : eq.returns}
            l={t}
            rows={returns.map((x) => (
              <Entry
                key={x.id}
                icon={icon_arrow_left_right}
                title={join(x.material, x.number)}
                sub={join(
                  x.document,
                  routeName(x),
                  amount(x.remaining, x.unit),
                )}
                value={moveState(l, x)}
                tone={x.canReceive ? "blue" : "plain"}
              >
                <MoveInfo m={m} x={x} />
              </Entry>
            ))}
          />
        )}
        {tab === "history" &&
          !m.onlyAction &&
          !m.selection?.route &&
          d.role === "WH" && (
            <ToolHistory
              m={m}
              tools={data.equipment.filter((x) => matchesEquipment(m, x))}
            />
          )}
        {group !== "incoming" &&
          Array.from(groups, ([title, rows]) => (
            <Records
              key={title}
              title={title}
              l={t}
              rows={rows.map((x) => loanEntry(m, x))}
            />
          ))}
        {group !== "incoming" && !groups.size && (
          <Records title={heading} l={t} rows={[]} />
        )}
      </>
    );
  }
  const tools = data.equipment.filter((x) => matchesTool(m, x));
  if (
    tab === "inspections" &&
    (group === "inspectionDates" || group === "serviceFiles")
  ) {
    const dates = group === "inspectionDates";
    return (
      <Records
        title={dates ? eq.dates : eq.serviceFiles}
        l={t}
        rows={tools
          .filter(
            (x) =>
              x.assetId && (dates ? x.inspectionDue : x.serviceHistory.length),
          )
          .sort((a, b) =>
            dates
              ? (a.inspectionDue ?? "").localeCompare(b.inspectionDue ?? "")
              : a.name.localeCompare(b.name, m.language),
          )
          .map((x) => toolEntry(m, x, true))}
      />
    );
  }
  if (tab === "inspections")
    return (
      <>
        {[true, false].map((restricted) => (
          <Records
            key={String(restricted)}
            title={restricted ? l.checkStock : l.watch}
            l={t}
            rows={tools
              .filter((x) => x.assetId && isBlocked(x) === restricted)
              .map((x) => toolEntry(m, x, true))}
          />
        ))}
        {!m.onlyAction &&
          !Object.values(m.selection ?? {}).some(Boolean) &&
          data.retiredEquipment.length > 0 && (
            <Records
              title={l.retired}
              l={t}
              rows={data.retiredEquipment
                .filter(
                  (x) =>
                    matches(
                      m.q,
                      x.document,
                      x.name,
                      x.number,
                      x.location,
                      ...x.history.map((e) => e.document),
                      ...x.serviceHistory.map((e) => e.document),
                    ) && matches(m.filter, x.location),
                )
                .map((x) => (
                  <Entry
                    key={x.assetId}
                    title={join(x.name, x.number)}
                    sub={join(x.at, x.document, x.location)}
                  >
                    <p>{x.reason}</p>
                    {x.history.map((e, i) => (
                      <small key={i}>
                        {join(
                          e.at,
                          e.document,
                          e.from && e.to
                            ? e.from + " → " + e.to
                            : (e.to ?? e.from),
                          amount(e.quantity, x.unit),
                        )}
                      </small>
                    ))}
                    {x.serviceHistory.map((e, i) => (
                      <small key={i}>
                        {join(e.at, e.document, e.actor, e.reason)}
                      </small>
                    ))}
                  </Entry>
                ))}
            />
          )}
      </>
    );
  if (tab === "own" && bySite) {
    tools.sort((a, b) => a.location.localeCompare(b.location, m.language));
    const groups = groupBy(
      tools.filter((x) => x.kind === "BRIGADE"),
      (x) => x.project ?? x.location,
    );
    return (
      <>
        <div className={s.spread}>
          <h2>{l.bySite}</h2>
          <button
            className={s.link}
            data-sort-tools=""
            onClick={() => setBySite(false)}
          >
            {l.byName}
          </button>
        </div>
        {Array.from(groups, ([name, rows]) => (
          <Records
            key={name}
            title={name}
            l={t}
            rows={rows.map((x) => toolEntry(m, x))}
          />
        ))}
        {!groups.size && <p role="status">{t.noRows}</p>}
      </>
    );
  }
  if (tab === "own")
    return (
      <Records
        title={l.crewStock}
        action={
          <button
            className={s.link}
            data-sort-tools=""
            onClick={() => setBySite(!bySite)}
          >
            {bySite ? l.byName : l.bySite}
          </button>
        }
        l={t}
        rows={tools
          .filter((x) => x.kind === "BRIGADE")
          .map((x) => toolEntry(m, x))}
      />
    );
  return (
    <>
      <Records
        title={l.numbered}
        l={t}
        rows={tools.filter((x) => x.assetId).map((x) => toolEntry(m, x))}
      />
      <Records
        title={l.grouped}
        l={t}
        rows={tools.filter((x) => !x.assetId).map((x) => toolEntry(m, x))}
      />
    </>
  );
}

function ToolHistory({ m, tools }: { m: Model; tools: Tool[] }) {
  const { l, s: t } = m;
  const rows = tools
    .flatMap((tool) => {
      const title = join(tool.name, tool.number);
      const events = [
        ...tool.history.map((e) => ({
          at: e.at,
          document: e.document,
          detail: join(
            e.from && e.to
              ? routeName({ from: e.from, to: e.to })
              : (e.to ?? e.from),
            amount(e.quantity, tool.unit),
          ),
        })),
        ...tool.serviceHistory.map((e) => ({
          at: e.at,
          document: e.document,
          detail: join(
            e.actor,
            e.location,
            e.reason,
            e.inspector,
            e.passed === null ? null : e.passed ? l.passed : l.failed,
          ),
        })),
      ];
      return events
        .filter((e) =>
          matches(
            m.q,
            title,
            e.document,
            e.at,
            e.detail,
            tool.holder,
            tool.location,
          ),
        )
        .map((e, i) => ({
          ...e,
          title,
          key: [tool.locationId, tool.materialId, tool.assetId, i].join("/"),
          // The API returns localized Bishkek wall time as DD.MM.YYYY HH:mm.
          order:
            e.at.slice(6, 10) +
            e.at.slice(3, 5) +
            e.at.slice(0, 2) +
            e.at.slice(11),
        }));
    })
    .sort((a, b) => b.order.localeCompare(a.order));
  return (
    <Records
      title={l.events}
      l={t}
      rows={rows.map((x) => (
        <Entry
          key={x.key}
          icon={icon_clipboard_list}
          title={x.title}
          sub={join(x.at, x.document)}
        >
          <p>{x.detail}</p>
        </Entry>
      ))}
    />
  );
}

export function Cases({
  m,
  tab,
  clear,
}: {
  m: Model;
  tab: string;
  clear?: () => void;
}) {
  const { l, s: t, d, data, selection: f = {} } = m;
  const [uploads, remember] = useState<Record<string, Dispute["attachments"]>>(
    {},
  );
  const journal = d.view === "quarantine",
    q = quarantineLabels[m.language];
  const filtered = !!(m.q || m.onlyAction || Object.values(f).some(Boolean));
  const onDay = (day: string) =>
    (!f.start || day >= f.start) && (!f.end || day <= f.end);
  const tools = data.equipment.filter(
    (x) =>
      f.subject !== "cases" &&
      ((!f.start && !f.end) ||
        x.serviceHistory.some((e) =>
          onDay(e.at.slice(0, 10).split(".").reverse().join("-")),
        )) &&
      (x.blocked ||
        x.kind === "QUARANTINE" ||
        x.inspectionOverdue ||
        x.kind === "SERVICE") &&
      matchesTool(m, x),
  );
  const cases = data.cases.filter(
    (x) =>
      f.subject !== "tools" &&
      onDay(x.createdDay) &&
      matches(
        m.q,
        x.material,
        x.document,
        x.holder,
        x.number,
        x.source,
        x.reporter,
        x.evidence,
        x.assignedReviewer,
        x.investigator,
        x.target,
        x.location,
        x.reason,
        ...x.history.flatMap((e) => [
          e.document,
          e.actor,
          e.reason,
          e.evidence,
        ]),
      ) &&
      matches(m.filter, x.location) &&
      (!f.place || f.place === x.location) &&
      (!f.category || f.category === x.category) &&
      (!f.state || f.state === x.stage) &&
      (!f.holder ||
        [x.holder, x.assignedReviewer, x.investigator].includes(f.holder)) &&
      (!m.onlyAction || caseActions(x, d.role).length) &&
      (tab === "disputes" ||
        (journal && tab === "history") ||
        (x.stage === "CLOSED") === (tab === "history")),
  );
  const positions = (data.stockOptions ?? []).filter(
    (x) =>
      x.kind === "QUARANTINE" &&
      (!m.onlyAction ||
        (!x.counting && positive(subtractVolume(x.physical, x.held) ?? "0"))) &&
      (!f.place || f.place === x.location) &&
      matches(m.q, x.name, x.number, x.location),
  );
  const docs =
    tab === "stock" && !m.onlyAction && !f.place
      ? data.movements.filter(
          (x) =>
            positive(x.damaged) &&
            matches(
              m.q,
              x.document,
              x.material,
              x.from,
              x.to,
              ...x.events.map((e) => e.document),
            ),
        )
      : [];
  const receipts =
    tab === "stock" && !m.onlyAction && !f.place
      ? data.transfers.filter(
          (x) =>
            positive(x.damaged) &&
            matches(
              m.q,
              x.document,
              x.material,
              x.project,
              x.recipient,
              ...x.events.map((e) => e.document),
            ),
        )
      : [];
  if (journal && f.start && f.end && f.start > f.end) return null;
  const noEntries =
    tab === "stock"
      ? !positions.length && !docs.length && !receipts.length
      : !cases.length && (tab === "history" || !tools.length);
  if (journal && filtered && noEntries)
    return (
      <div className={qc.empty} role="status">
        <strong>{q.noResults}</strong>
        <button onClick={clear}>{q.reset}</button>
      </div>
    );
  return (
    <>
      {tab !== "stock" && (
        <Records
          title={tab === "history" ? q.log : l.waitingCases}
          l={t}
          rows={[
            ...(tab === "history"
              ? []
              : tools.map((x) => toolEntry(m, x, true))),
            ...cases.map((x) => (
              <Entry
                key={x.id}
                icon={
                  x.stage === "ESCALATED"
                    ? icon_triangle_alert
                    : icon_clipboard_list
                }
                title={join(x.document, x.number, x.material)}
                sub={join(
                  l[x.category],
                  x.location,
                  amount(x.quantity, x.unit),
                )}
                value={l[x.stage]}
                tone={
                  x.stage === "CLOSED"
                    ? "ok"
                    : x.stage === "ESCALATED"
                      ? "error"
                      : "warn"
                }
              >
                <p>{join(x.createdAt, x.reporter, x.reason, x.evidence)}</p>
                {x.source && (
                  <p>
                    {q.origin} · {x.source} → {x.location}
                  </p>
                )}
                <Numbers
                  items={[
                    [q.holder, x.holder],
                    [q.review, x.assignedReviewer ?? x.investigator ?? "—"],
                    [l.type, l[x.category]],
                  ]}
                />
                {x.stage === "OPEN" && x.category === "SHORTAGE" && (
                  <small>{q.shortage}</small>
                )}
                {x.stage === "RESOLUTION_APPROVED" && (
                  <small>{q.reviewOnly}</small>
                )}
                {x.resolution === "WRITE_OFF" &&
                  ["RESOLVED", "CLOSED"].includes(x.stage) && (
                    <small>{q.loss}</small>
                  )}
                <Evidence
                  m={m}
                  record={x}
                  files={
                    x.canAttach
                      ? (uploads[x.id] ?? x.attachments)
                      : x.attachments
                  }
                  onSaved={(files) =>
                    remember((previous) => ({ ...previous, [x.id]: files }))
                  }
                />
                <p>
                  {join(
                    x.investigator,
                    x.assignedReviewer,
                    x.resolution && l[x.resolution],
                    x.target,
                  )}
                </p>
                {x.history.map((e, i) => (
                  <small key={i}>
                    {join(
                      e.at,
                      l[e.action],
                      e.document,
                      e.actor,
                      e.reason,
                      e.evidence,
                      e.resolution && l[e.resolution],
                    )}
                  </small>
                ))}
                <Commands m={m} items={caseActions(x, d.role)} />
              </Entry>
            )),
          ]}
        />
      )}
      {journal && tab === "control" && (
        <div className={styles.note}>
          <Icon decorative icon={icon_info} size={20} />
          <div>
            <strong>{l.why}</strong>
            <p>{q.reason}</p>
          </div>
        </div>
      )}
      {!!(docs.length + receipts.length) && (
        <>
          <Records
            l={t}
            title={q.stockDocs}
            rows={[
              ...docs.map((x) => (
                <Entry
                  icon={icon_boxes}
                  key={x.id}
                  title={join(x.document, x.material)}
                  sub={routeName(x)}
                  value={amount(x.damaged, x.unit)}
                  tone="warn"
                >
                  <MoveInfo m={m} x={x} />
                </Entry>
              )),
              ...receipts.map((x) => (
                <ShipmentEntry
                  key={x.id}
                  x={x}
                  language={m.language}
                  warehouse={warehouseFor(m, x.warehouseId)}
                />
              )),
            ]}
          />
          <small>{q.stockHelp}</small>
        </>
      )}
      {tab === "stock" && (
        <Records
          l={t}
          title={l.isolatedStock}
          rows={positions.map((x) => (
            <Entry
              key={positionId(x)}
              title={join(x.name, x.number)}
              sub={x.location}
              value={amount(x.physical, x.unit)}
              tone="warn"
            >
              <Numbers
                items={[
                  [q.current, amount(x.physical, x.unit)],
                  [q.disputed, amount(x.held, x.unit)],
                  [
                    q.reviewable,
                    amount(subtractVolume(x.physical, x.held) ?? "0", x.unit),
                  ],
                ]}
              />
              {x.assetId && <small>{q.tool}</small>}
              {x.counting ? (
                <p role="status">{q.count}</p>
              ) : (
                positive(subtractVolume(x.physical, x.held) ?? "0") && (
                  <Commands
                    m={m}
                    items={[{ kind: "REPORT_CASE", position: x }]}
                  />
                )
              )}
            </Entry>
          ))}
        />
      )}
    </>
  );
}
