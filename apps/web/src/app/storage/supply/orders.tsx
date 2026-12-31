import { formatDay } from "../transfers/model";
import { matches } from "../../work/labels";
import { positive, amount, ref } from "./use-supply";
import { Commands, Numbers, Records, Entry, type Screen } from "./lists";
import { Badge } from "../../work/controls";
import c from "../../brigades/index/lists.module.css";
import s from "../../work/work.module.css";
import css from "./supply.module.css";

export function Orders({ m }: { m: Screen }) {
  const { d, l, q, filter } = m;
  const rows = (d.orders?.requests ?? []).filter(
    (x) =>
      (!filter || x.project === filter) &&
      matches(
        q,
        x.id,
        x.project,
        x.recipient,
        x.author,
        x.warehouse,
        x.reason,
        ...x.lines.map((a) => a.name),
      ),
  );
  return (
    <Records
      l={l}
      title={d.role === "BRG" ? l.orders : l.requests}
      rows={rows.map((x) => (
        <Entry
          key={x.id}
          title={ref(x.id) + " · " + x.lines.map((a) => a.name).join(", ")}
          sub={[x.project, x.recipient, x.due].join(" · ")}
          value={l[x.state]}
          active={x.state === "REVIEW" || x.state === "SUBMITTED"}
        >
          <p>
            {x.author} · {x.warehouse} · {x.priority}
          </p>
          <p>{x.reason}</p>
          {x.lines.map((line, i) => (
            <div key={line.name + i}>
              <h3>
                {line.name} · {amount(line.quantity, line.unit)}
              </h3>
              <Numbers
                items={[
                  [l.plan, line.planned],
                  [l.extra, line.extra],
                  [l.held, line.reserved],
                  [l.transit, line.transit],
                  [l.received, line.received],
                  [l.left, line.outstanding],
                ]}
              />
              {line.deliveries.map((a) => (
                <p key={a.id}>
                  {a.document} · {a.sender} · {amount(a.shipped, line.unit)}
                </p>
              ))}
            </div>
          ))}
          {x.decision && x.decision !== x.reason && <p>{x.decision}</p>}
          {d.role === "ENG" && x.state === "SUBMITTED" && (
            <Commands m={m} items={[{ kind: "CHECK", order: x }]} />
          )}
          {x.canDecide && (
            <Commands
              m={m}
              items={[
                { kind: "CONFIRM", order: x },
                { kind: "RETURN", order: x },
                { kind: "REJECT", order: x },
              ]}
            />
          )}
          {d.role === "ENG" &&
            x.state === "APPROVED" &&
            x.lines.some((a) => positive(a.outstanding)) && (
              <Commands m={m} items={[{ kind: "CANCEL", order: x }]} />
            )}
        </Entry>
      ))}
    />
  );
}

export function Reservations({
  m,
}: {
  m: Pick<Screen, "d" | "l" | "q" | "tab" | "language" | "open" | "filter">;
}) {
  const { d, l, q, tab, filter } = m;
  const rows = d.holds.filter(
    (a) =>
      (!filter || filter === a.warehouseId) &&
      matches(
        q,
        a.requestId,
        a.name,
        a.project,
        a.recipient,
        ...a.holds.map((h) => h.location),
      ) &&
      (tab === "history"
        ? a.holds.length > 0
        : tab === "outgoing" || tab === "reserves"
          ? positive(a.reserved)
          : positive(a.outstanding)),
  );
  return (
    <Records
      l={l}
      title={
        tab === "history"
          ? l.history
          : tab === "reserves"
            ? l.reserves
            : l.assembly
      }
      rows={rows.map((line) => (
        <Entry
          key={line.id}
          title={ref(line.requestId) + " · " + line.name}
          value={
            amount(line.reserved, "").trim() +
            " / " +
            amount(line.quantity, line.unit)
          }
          sub={[
            line.project,
            line.recipient,
            formatDay(line.due, m.language),
          ].join(" · ")}
          active={positive(line.reserved)}
        >
          <h3>
            {line.name} · {amount(line.quantity, line.unit)}
          </h3>
          <Numbers
            items={[
              [l.held, line.reserved],
              [l.shortage, line.shortage],
              [l.left, line.outstanding],
            ]}
          />
          {tab !== "history" && positive(line.shortage) && (
            <Commands m={m} items={[{ kind: "RESERVE", line }]} />
          )}
          {line.holds.map((hold) => (
            <div key={hold.holdId} className={css.hold}>
              <strong>
                {hold.location} · {l[hold.state]}
              </strong>
              <small>
                {l.expiresAt} ·{" "}
                {new Intl.DateTimeFormat([m.language + "-KG", "ru-KG"], {
                  dateStyle: "short",
                  timeStyle: "short",
                  timeZone: "Asia/Bishkek",
                  hourCycle: "h23",
                }).format(new Date(hold.expiresAt))}
              </small>
              <Numbers
                items={[
                  [l.sent, hold.dispatched],
                  [l.left, hold.remaining],
                ]}
              />
              {tab !== "history" &&
                ["ACTIVE", "PARTIAL_USED"].includes(hold.state) &&
                positive(hold.remaining) && (
                  <Commands
                    m={m}
                    items={[
                      { kind: "DISPATCH", line, hold },
                      { kind: "RELEASE", line, hold },
                    ]}
                  />
                )}
            </div>
          ))}
        </Entry>
      ))}
    />
  );
}

export function Deliveries({
  m,
  pending = false,
}: {
  m: Screen;
  pending?: boolean;
}) {
  const { d, l, q, filter } = m;
  const rows = (d.shipping?.transfers ?? []).filter(
    (a) =>
      (!pending || positive(a.remaining)) &&
      (!filter ||
        (d.role === "WH"
          ? d.holds.some((h) => h.id === a.lineId && h.warehouseId === filter)
          : a.project === filter)) &&
      matches(
        q,
        a.document,
        a.material,
        a.project,
        a.recipient,
        ...a.events.map((e) => e.document),
      ),
  );
  if (pending && d.role === "BRG")
    return (
      <section className={c.group}>
        <div className={s.spread}>
          <h2>{l.transit}</h2>
          <button className={s.link} onClick={() => m.select("deliveries")}>
            {l.allDeliveries}
          </button>
        </div>
        {!rows.length && (
          <div className={c.panel}>
            <p className={css.empty}>{l.noRows}</p>
          </div>
        )}
        {rows.map((a) => (
          <article className={css.card} key={a.id}>
            <div className={s.spread}>
              <h3>
                {a.material} · {a.document}
              </h3>
              <Badge tone="blue">{l.transit}</Badge>
            </div>
            <p>
              {[a.project, a.recipient, amount(a.shipped, a.unit)].join(" · ")}
            </p>
            <div className={s.spread}>
              <small>
                {l.left} {amount(a.remaining, a.unit)}
              </small>
              <button
                className={s.link}
                onClick={() => m.viewDelivery(a.document)}
              >
                {l.checkDelivery} ›
              </button>
            </div>
          </article>
        ))}
      </section>
    );
  return (
    <Records
      l={l}
      title={l.deliveries}
      rows={rows.map((a) => (
        <Entry
          key={a.id}
          title={a.material + " · " + a.document}
          sub={[a.project, a.recipient, amount(a.shipped, a.unit)].join(" · ")}
          active={positive(a.remaining)}
          value={positive(a.remaining) ? l.transit : l.received}
        >
          <Numbers
            items={[
              [l.sent, a.shipped],
              [l.received, a.received],
              [l.left, a.remaining],
            ]}
          />
          {a.events.map((e) => (
            <p key={e.id}>
              {e.document} · {amount(e.quantity, a.unit)} {e.reason}
            </p>
          ))}
          {d.role === "BRG" && positive(a.remaining) && (
            <Commands
              m={m}
              items={[
                { kind: "GOOD", shipment: a },
                { kind: "DAMAGED", shipment: a },
                { kind: "REFUSE", shipment: a },
              ]}
            />
          )}
        </Entry>
      ))}
    />
  );
}
