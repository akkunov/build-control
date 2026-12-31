import { useState } from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_boxes,
  icon_clipboard_list,
  icon_users,
  icon_truck,
  icon_wrench,
  icon_shield_check,
  icon_search,
} from "@build-control/ui/icons";
import { supplyHref } from "../../../widgets/shell/supply-routes";
import { Panel } from "../../brigades/index/panels";
import { Search, Picker, Filters } from "../../work/controls";
import { matches, workLabels } from "../../work/labels";
import { Discrepancy } from "./discrepancy";
import { Entry, Records } from "../supply/lists";
import { amount, positive } from "../supply/use-supply";
import {
  stages,
  type Context,
  type Event,
  type Line,
  type Place,
  type Show,
} from "./model";
import styles from "./inventory.module.css";
import s from "../../work/work.module.css";
import list from "../../brigades/index/lists.module.css";
import css from "../supply/supply.module.css";

export function Comparison({
  m,
  lines,
  opening,
  zone,
}: {
  m: Context;
  lines: Line[];
  opening: boolean;
  zone?: Place;
}) {
  const { c, l } = m;
  return (
    <>
      {lines.map((x) =>
        x.actual === null ? null : (
          <div
            key={[x.materialId, x.assetId].join("/")}
            className={styles.line}
          >
            <strong>
              {x.name} {x.number ?? x.assetId}
            </strong>
            <p>
              {c.actual} · {amount(x.actual, x.unit)}
            </p>
            {x.findingNote && (
              <p>
                {l.where} · {x.findingNote}
              </p>
            )}
            {x.checkedNumber && (
              <p>
                {l.checkKit} · {x.checkedNumber} · {x.kit}
              </p>
            )}
            {x.caseDocument && (
              <strong>
                {l.caseFrom} · {x.caseDocument}
              </strong>
            )}
            {!opening && x.expected !== null && x.difference !== null && (
              <>
                <p>
                  {c.expected} · {amount(x.expected, x.unit)}
                </p>
                {x.reserved && x.free !== null && positive(x.reserved) && (
                  <div className={styles.breakdown} data-count-reservation="">
                    <span>
                      {l.free} · {amount(x.free, x.unit)}
                    </span>
                    <span>
                      {l.held} · {amount(x.reserved, x.unit)}
                    </span>
                    <small>{l.noNewQty}</small>
                  </div>
                )}
                <p data-difference={x.difference}>
                  {c.diff} · {amount(x.difference, x.unit)}
                </p>
                {positive(x.difference) && (
                  <p>{positive(x.expected) ? l.extraQuantity : l.findZero}</p>
                )}
                {x.pending && positive(x.pending) && (
                  <small>
                    {c.pending} · {amount(x.pending, x.unit)}
                  </small>
                )}
                {zone && <Discrepancy m={m} zone={zone} line={x} />}
              </>
            )}
          </div>
        ),
      )}
    </>
  );
}
export function Timeline({
  m,
  events,
  opening,
}: {
  m: Context;
  events: Event[];
  opening: boolean;
}) {
  return (
    <ol className={styles.timeline}>
      {events.map((e) => (
        <li key={e.version}>
          <strong>
            {[m.text(e.kind), e.location].filter(Boolean).join(" · ")}
          </strong>
          <small>{[e.at, e.actor, e.document].join(" · ")}</small>
          <p>{e.reason}</p>
          {e.closureCurrent === false && <strong>{m.l.superseded}</strong>}
          {e.kind === "COUNT_ZONE" && (
            <strong>
              {m.l.attempt} ·{" "}
              {
                events.filter(
                  (other) =>
                    other.kind === "COUNT_ZONE" &&
                    other.locationId === e.locationId &&
                    other.version <= e.version,
                ).length
              }
            </strong>
          )}
          {e.kind === "COUNT_ZONE" && e.lines?.length === 0 && (
            <p>{m.l.emptyVerified}</p>
          )}
          {e.lines && <Comparison m={m} lines={e.lines} opening={opening} />}
        </li>
      ))}
    </ol>
  );
}
export function Journal({ m }: { m: Context }) {
  const [q, search] = useState("");
  const [searching, toggle] = useState(false);
  const { l, c, t, count } = m;
  const groups = new Map<string, Event[]>();
  for (const e of count.history) {
    const id = e.sessionId ?? "plan-" + e.version;
    const rows = groups.get(id);
    if (rows) rows.push(e);
    else groups.set(id, [e]);
  }
  const docs = Array.from(groups).filter(([, events]) =>
    events.some((e) =>
      matches(
        q,
        e.document,
        e.location,
        e.reason,
        e.actor,
        e.at,
        ...(e.lines ?? []).flatMap((x) => [
          x.name,
          x.number,
          x.caseDocument,
          x.findingNote,
        ]),
      ),
    ),
  );
  return (
    <>
      {searching && <Search label={l.searchDoc} value={q} onChange={search} />}
      <Records
        title={l.docs}
        l={t}
        action={
          <button
            className={styles.searchToggle}
            aria-label={l.searchDoc}
            aria-expanded={searching}
            onClick={() => {
              search("");
              toggle(!searching);
            }}
          >
            <Icon icon={icon_search} size={16} decorative />
          </button>
        }
        rows={docs.map(([id, events]) => {
          const end = events[0]!,
            start = events[events.length - 1]!;
          const status =
            end.closureCurrent === false
              ? l.superseded
              : end.kind === "ABORT_COUNT"
                ? l.aborted
                : end.kind === "CONFIRM_COUNT"
                  ? l.confirmed
                  : !start.sessionId
                    ? l.schedule
                    : l.ongoing;
          return (
            <Entry
              key={id}
              icon={icon_clipboard_list}
              title={
                start.document +
                " · " +
                (start.mode ? m.text(start.mode) : c.PLAN_COUNT)
              }
              sub={
                start.at +
                " · " +
                (id === count.sessionId
                  ? l.checked +
                    " " +
                    m.progress(m.completed, count.zones.length)
                  : start.actor)
              }
              value={status}
              tone={
                end.closureCurrent === false
                  ? "warn"
                  : end.kind === "CONFIRM_COUNT"
                    ? "ok"
                    : end.kind === "ABORT_COUNT"
                      ? "plain"
                      : "blue"
              }
            >
              <Timeline
                m={m}
                events={events}
                opening={start.mode === "OPENING"}
              />
            </Entry>
          );
        })}
      />
    </>
  );
}
type Props = { m: Context; show: Show };
export function Zone({ m, x, show }: { m: Context; x: Place; show: Show }) {
  const { l, c, r, count, canWork, active } = m;
  const waiting = x.stage === "COUNTING",
    problem = ["RECONCILING", "RECOUNT"].includes(x.stage);
  const icon =
    x.type === "BRIGADE"
      ? icon_users
      : x.type === "TRANSIT"
        ? icon_truck
        : x.type === "SERVICE"
          ? icon_wrench
          : x.type === "QUARANTINE"
            ? icon_shield_check
            : icon_boxes;
  const numbered = x.lines.map((row) => row.number).filter(Boolean);
  return (
    <Entry
      title={x.name}
      icon={icon}
      sub={[r[x.type], ...numbered.slice(0, 2)].join(" · ")}
      value={m.stage(x.stage)}
      tone={
        x.stage === "COUNTED"
          ? "ok"
          : problem
            ? "warn"
            : waiting
              ? "blue"
              : "plain"
      }
    >
      {x.stage === "RECOUNT" && (
        <>
          <p>{l.recount}</p>
          <p>{l.newSnapshot}</p>
        </>
      )}
      {x.stage === "COUNTED" && !x.lines.length && <p>{l.emptyVerified}</p>}
      {x.stage === "RECONCILING" && (
        <>
          <p>{c.help}</p>
          <p>{l.noTotal}</p>
        </>
      )}
      {waiting ? (
        <p>
          {l.hidden} · {l.lock}
        </p>
      ) : (
        <Comparison
          m={m}
          zone={x}
          lines={x.lines}
          opening={count.mode === "OPENING"}
        />
      )}
      {canWork && active && !waiting && <small>{l.other}</small>}
      <div className={s.actions}>
        {canWork && !active && (
          <button
            data-inventory-action="LOCK_ZONE"
            onClick={() => show("LOCK_ZONE", x)}
          >
            {c.LOCK_ZONE}
          </button>
        )}
        {canWork && waiting && (
          <>
            <button className={s.primary} onClick={() => show("COUNT_ZONE", x)}>
              {l.input}
            </button>
            <button onClick={() => show("INTERRUPT_ZONE", x)}>
              {c.INTERRUPT_ZONE}
            </button>
          </>
        )}
        {count.details?.changes.some(
          (change) => change.locationId === x.locationId,
        ) && <button onClick={() => show("changes", x)}>{l.checkMoves}</button>}
        {problem && (
          <Link
            className={s.action}
            prefetch={false}
            href={
              supplyHref(
                m.d.tenantId,
                m.d.role === "WH" ? "quarantine" : "warehouse",
              ) + (m.d.role === "WH" ? "" : "#movements")
            }
          >
            {l.caseLink}
          </Link>
        )}
        {m.current.some((e) => e.locationId === x.locationId) && (
          <button onClick={() => show("events", x)}>{l.attempts}</button>
        )}
      </div>
    </Entry>
  );
}
export function Places({ m, show }: Props) {
  const [q, search] = useState(""),
    [filters, toggle] = useState(false),
    [type, pick] = useState(""),
    [state, choose] = useState("");
  const { count, l, t, r } = m;
  const rows = count.zones.filter(
    (x) =>
      (!type || x.type === type) &&
      (!state || x.stage === state) &&
      matches(
        q,
        x.name,
        r[x.type],
        ...x.lines.flatMap((row) => [row.name, row.number]),
      ),
  );
  function group(checked: boolean) {
    const filtered = rows.filter((x) => (x.stage === "COUNTED") === checked);
    return filtered.length ? (
      <Records
        title={checked ? l.checked : l.remaining}
        l={t}
        rows={filtered.map((x) => (
          <Zone key={x.locationId} m={m} x={x} show={show} />
        ))}
      />
    ) : null;
  }
  return (
    <>
      <div className={list.search + " " + styles.searchRow}>
        <Search label={l.search} value={q} onChange={search} />
        <Filters
          l={workLabels[m.language]}
          shown={filters}
          toggle={() => toggle(!filters)}
        />
      </div>
      {filters && (
        <div className={styles.choices}>
          <Picker
            label={l.filterType}
            value={type}
            onChange={pick}
            items={Array.from(new Set(count.zones.map((x) => x.type))).map(
              (k) => [k, r[k]] as [string, string],
            )}
          />
          <Picker
            label={l.filterState}
            value={state}
            onChange={choose}
            items={stages.map((k) => [k, m.stage(k)] as [string, string])}
          />
        </div>
      )}
      {(filters || q || state || type) && (
        <button
          className={s.link}
          onClick={() => {
            search("");
            choose("");
            pick("");
            toggle(false);
          }}
        >
          {l.clear}
        </button>
      )}
      {rows.length ? (
        <>
          {group(false)}
          {group(true)}
        </>
      ) : (
        <Panel title={l.places}>
          <p className={css.empty}>{count.sessionId ? t.noRows : l.empty}</p>
        </Panel>
      )}
    </>
  );
}
