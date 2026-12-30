import { useState, type ReactNode } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_arrow_left_right,
  icon_wrench,
  icon_chevron_right,
} from "@build-control/ui/icons";
import { matches } from "../../work/labels";
import { Badge } from "../../work/controls";
import { amount, positive } from "../supply/use-supply";
import { formatDay, moveState, isOpen, moveActions, type Model } from "./model";
import { ToolInfo, MoveInfo, matchesTool } from "./records";
import css from "../supply/supply.module.css";
import j from "./journal.module.css";

type Row = {
  key: string;
  title: string;
  sub: string;
  address: string;
  detail?: string;
  value: string;
  status: string;
  warn: boolean;
  body: ReactNode;
};
function tools(m: Model, filter: string): Row[] {
  const { l, data, language } = m;
  return data.equipment
    .filter(
      (x) =>
        matchesTool(m, x) &&
        (!filter ||
          (filter === "blocked"
            ? x.blocked
            : filter === "loan"
              ? x.kind === "BRIGADE"
              : x.inspectionOverdue)),
    )
    .map((x) => {
      const loan = data.loans.find(
        (o) =>
          o.locationId === x.locationId &&
          o.assetId === x.assetId &&
          o.materialId === x.materialId &&
          positive(o.remaining),
      );
      const status =
        x.kind === "SERVICE"
          ? l.withdraw
          : x.kind === "TRANSIT"
            ? l.travel
            : x.blocked
              ? l.blocked
              : loan?.overdue
                ? l.expired
                : x.kind === "BRIGADE"
                  ? l.atCrew
                  : l.staged;
      return {
        key: [x.locationId, x.materialId, x.assetId].join("/"),
        title: x.name,
        sub: x.number ?? amount(x.physical, x.unit),
        address: x.holder,
        detail: x.location,
        value: loan ? formatDay(loan.due, language) : "—",
        status,
        warn: x.blocked || !!loan?.overdue,
        body: <ToolInfo m={m} x={x} loan={loan} />,
      };
    });
}
function transfers(m: Model, filter: string): Row[] {
  const { l, data } = m;
  const moves = data.movements.filter(
    (x) =>
      matches(
        m.q,
        x.document,
        x.material,
        x.from,
        x.to,
        ...x.events.map((e) => e.document),
      ) &&
      matches(m.filter, x.from, x.to) &&
      (!m.onlyAction || moveActions(x).length) &&
      (!filter ||
        (filter === "travel"
          ? x.shipped && isOpen(x)
          : filter === "accepted"
            ? !isOpen(x) && !x.canceled
            : x.canApprove)),
  );
  return [
    ...moves.map((x) => ({
      key: x.id,
      title: x.material,
      sub: x.document,
      address: x.from + " → " + x.to,
      value: amount(x.quantity, x.unit),
      status: moveState(l, x),
      warn: positive(x.damaged) || x.canApprove,
      body: <MoveInfo m={m} x={x} />,
    })),
    ...data.transfers
      .filter(
        (x) =>
          !m.onlyAction &&
          matches(m.q, x.document, x.material, x.project, x.recipient) &&
          matches(m.filter, x.project) &&
          (!filter ||
            (filter === "travel"
              ? positive(x.remaining)
              : filter === "accepted" && positive(x.received))),
      )
      .map((x) => ({
        key: x.id,
        title: x.material,
        sub: x.document + " · " + l.shipping,
        address: x.recipient,
        detail: x.project,
        value: amount(x.shipped, x.unit),
        status: positive(x.remaining)
          ? l.travel
          : positive(x.damaged)
            ? l.damaged
            : positive(x.lost)
              ? l.SHORTAGE
              : l.arrived,
        warn: positive(x.damaged) || positive(x.lost),
        body: (
          <>
            <p>
              {l.accepted} · {amount(x.received, x.unit)} · {l.damaged} ·{" "}
              {amount(x.damaged, x.unit)} · {l.SHORTAGE} ·{" "}
              {amount(x.lost, x.unit)}
            </p>
            {x.events.map((e, i) => (
              <small key={i}>
                {e.document} · {amount(e.quantity, x.unit)} · {e.reason}
              </small>
            ))}
          </>
        ),
      })),
  ];
}
export function Register({
  m,
  assets,
  filter,
}: {
  m: Model;
  assets: boolean;
  filter: string;
}) {
  const { l, s } = m,
    [limit, show] = useState(20);
  const rows = assets ? tools(m, filter) : transfers(m, filter);
  const title = assets ? l.inventory : l.itemDocument,
    place = assets ? l.where : l.route,
    qty = assets ? l.deadline : s.qty;
  return (
    <section className={j.register} aria-label={title}>
      <div className={j.head}>
        <span>{title}</span>
        <span>{place}</span>
        <span>{qty}</span>
        <span>{l.condition}</span>
      </div>
      {!rows.length && <p className={css.empty}>{s.noRows}</p>}
      {rows.slice(0, limit).map((x) => (
        <details key={x.key}>
          <summary className={j.tr}>
            <span className={j.name}>
              <span className={css.icon}>
                <Icon
                  icon={assets ? icon_wrench : icon_arrow_left_right}
                  size={20}
                  decorative
                />
              </span>
              <span>
                {x.title}
                <small>{x.sub}</small>
              </span>
            </span>
            <span className={j.place}>
              {x.address}
              {x.detail && <small>{x.detail}</small>}
            </span>
            <span>
              <small>{qty}</small>
              {x.value}
            </span>
            <span>
              <small>{l.condition}</small>
              <Badge tone={x.warn ? "warn" : "plain"}>{x.status}</Badge>
            </span>
            <Icon icon={icon_chevron_right} size={16} decorative />
          </summary>
          <div className={css.body}>{x.body}</div>
        </details>
      ))}
      {rows.length > limit && (
        <button className={css.more} onClick={() => show(limit + 20)}>
          {s.more}
        </button>
      )}
    </section>
  );
}
