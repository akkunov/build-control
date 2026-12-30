import { useState } from "react";
import {
  icon_arrow_left_right,
  icon_circle_alert,
  icon_triangle_alert,
  icon_wrench,
} from "@build-control/ui/icons";
import { matches } from "../../work/labels";
import s from "../../work/work.module.css";
import { Entry, Records, Numbers } from "../supply/lists";
import { amount, positive } from "../supply/use-supply";
import {
  caseActions,
  formatDay,
  isOpen,
  loanActions,
  moveActions,
  moveState,
  positionId,
  toolActions,
  type Model,
  type Operation,
  type Tool,
  type Loan,
} from "./model";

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
  return (
    <>
      <p>{x.reason}</p>
      <Numbers
        items={[
          [l.accepted, amount(x.received, x.unit)],
          [l.damaged, amount(x.damaged, x.unit)],
          [t.left, amount(x.remaining, x.unit)],
        ]}
      />
      {x.events.map((e, i) => (
        <small key={i}>
          {join(
            l[e.kind],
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
  return (
    <>
      <Numbers
        items={[
          [l.owner, x.holder],
          [t.qty, amount(x.physical, x.unit)],
          [t.held, amount(x.held, x.unit)],
        ]}
      />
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
      <Commands
        m={m}
        items={[...toolActions(d, x), ...(loan ? loanActions(d, loan) : [])]}
      />
    </>
  );
}
export function Movements({ m, tab }: { m: Model; tab: string }) {
  const { l, s: t, data } = m;
  const rows = data.movements.filter(
    (x) =>
      matches(
        m.q,
        x.material,
        x.document,
        x.from,
        x.to,
        ...x.events.map((e) => e.document),
      ) &&
      matches(m.filter, x.from, x.to) &&
      (!m.onlyAction || moveActions(x).length),
  );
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
        rows={visible.map((x) => (
          <Entry
            key={x.id}
            icon={icon_arrow_left_right}
            title={join(x.document, x.material)}
            sub={join(x.from + " → " + x.to, amount(x.quantity, x.unit))}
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
        ))}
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
    matches(
      m.q,
      x.name,
      x.number,
      x.kit,
      x.holder,
      x.location,
      x.inspector,
      ...x.history.map((e) => e.document),
      ...x.serviceHistory.map((e) => e.document),
    ) &&
    matches(m.filter, x.location) &&
    (!m.onlyAction || toolActions(m.d, x).length)
  );
}
function toolEntry(m: Model, x: Tool, control = false) {
  const { l, s: t, language, d } = m;
  const loan = m.data.loans.find(
    (o) =>
      o.assetId === x.assetId &&
      o.materialId === x.materialId &&
      o.locationId === x.locationId &&
      positive(o.remaining),
  );
  const due = loan ? l.due + " " + formatDay(loan.due, language) : null;
  const blocked = x.blocked || x.kind === "QUARANTINE" || x.inspectionOverdue;
  const status =
    x.kind === "SERVICE"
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
                  ? t.held
                  : x.assetId
                    ? l.free
                    : join(l.free, amount(x.physical, x.unit));
  return (
    <Entry
      icon={icon_wrench}
      key={[x.locationId, x.materialId, x.assetId].join("/")}
      title={control ? join(x.number, x.name) : x.name}
      sub={join(
        control ? null : x.number,
        x.location,
        x.kit ?? (!x.assetId ? l.grouped : null),
        d.role === "BRG" ? null : due,
      )}
      value={status}
      tone={blocked || loan?.overdue ? "warn" : loan ? "blue" : "plain"}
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
  return (
    <Entry
      key={x.id}
      icon={reminder ? icon_circle_alert : icon_wrench}
      title={
        reminder
          ? join(l.due + " " + formatDay(x.due, language), x.name)
          : join(x.name, x.number)
      }
      sub={
        reminder
          ? l.loanHelp
          : join(x.document, x.holder, x.location, amount(x.remaining, x.unit))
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
                : l.due + " " + formatDay(x.due, language)
      }
    >
      {reminder && <p>{join(x.number, x.document, x.location, x.holder)}</p>}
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
      <Commands m={m} items={loanActions(d, x)} />
    </Entry>
  );
}
export function Equipment({ m, tab }: { m: Model; tab: string }) {
  const { l, s: t, data, d } = m;
  const [bySite, group] = useState(false);
  const tools = data.equipment.filter((x) => matchesTool(m, x));
  if (tab === "own" && bySite)
    tools.sort((a, b) => a.location.localeCompare(b.location, m.language));
  if (tab === "loans" || tab === "history")
    return (
      <Records
        title={tab === "loans" ? l.loans : l.history}
        l={t}
        rows={data.loans
          .filter(
            (x) =>
              (tab === "loans" || !positive(x.remaining)) &&
              matches(
                m.q,
                x.name,
                x.number,
                x.holder,
                x.location,
                x.document,
              ) &&
              matches(m.filter, x.location) &&
              (!m.onlyAction || loanActions(d, x).length),
          )
          .map((x) => loanEntry(m, x))}
      />
    );
  if (tab === "inspections")
    return (
      <>
        <Records
          title={l.inspections}
          l={t}
          rows={tools
            .filter((x) => x.assetId)
            .map((x) => toolEntry(m, x, true))}
        />
        {!m.onlyAction && data.retiredEquipment.length > 0 && (
          <Records
            title={l.retired}
            l={t}
            rows={data.retiredEquipment
              .filter(
                (x) =>
                  matches(m.q, x.document, x.name, x.number, x.location) &&
                  matches(m.filter, x.location),
              )
              .map((x) => (
                <Entry
                  key={x.assetId}
                  title={join(x.name, x.number)}
                  sub={join(x.at, x.document, x.location)}
                >
                  <p>{x.reason}</p>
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
  if (tab === "own")
    return (
      <Records
        title={l.crewStock}
        action={
          <button
            className={s.link}
            data-sort-tools=""
            onClick={() => group(!bySite)}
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

export function Cases({ m, tab }: { m: Model; tab: string }) {
  const { l, s: t, d, data } = m;
  const tools = data.equipment.filter(
    (x) =>
      (x.blocked ||
        x.kind === "QUARANTINE" ||
        x.inspectionOverdue ||
        x.kind === "SERVICE") &&
      matchesTool(m, x),
  );
  const cases = data.cases.filter(
    (x) =>
      matches(
        m.q,
        x.material,
        x.document,
        x.holder,
        x.location,
        x.reason,
        ...x.history.map((e) => e.document),
      ) &&
      matches(m.filter, x.location) &&
      (!m.onlyAction || caseActions(x, d.role).length) &&
      (tab === "disputes" || (x.stage === "CLOSED") === (tab === "history")),
  );
  const positions = (data.stockOptions ?? []).filter(
    (x) =>
      x.kind === "QUARANTINE" && matches(m.q, x.name, x.number, x.location),
  );
  return (
    <>
      {tab !== "stock" && (
        <Records
          title={tab === "history" ? l.history : l.waitingCases}
          l={t}
          rows={[
            ...(tab === "history"
              ? []
              : tools.map((x) => toolEntry(m, x, true))),
            ...cases.map((x) => (
              <Entry
                key={x.id}
                icon={icon_triangle_alert}
                title={join(x.document, x.material)}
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
                <p>{join(x.reporter, x.reason, x.evidence)}</p>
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
              <Commands m={m} items={[{ kind: "REPORT_CASE", position: x }]} />
            </Entry>
          ))}
        />
      )}
    </>
  );
}
