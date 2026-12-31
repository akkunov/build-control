import { useState, type ComponentProps, type ReactNode } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_arrow_left_right,
  icon_calendar_days,
  icon_chart_no_axes_combined,
  icon_chevron_right,
  icon_clipboard_list,
  icon_history,
  icon_house,
  icon_info,
  icon_map_pin,
  icon_refresh_cw,
  icon_save,
  icon_shield_check,
  icon_users,
} from "@build-control/ui/icons";
import { supplyHref } from "../../../widgets/shell/supply-routes";
import { Heading, Panel, columns } from "../../brigades/index/panels";
import { RowLink } from "../../brigades/index/chooser";
import { Tabs } from "../../work/controls";
import type { Language } from "../../work/labels";
import type { Supply } from "../supply/use-supply";
import { supplyLabels } from "../supply/labels";
import { inventoryLabels } from "./labels";
import {
  model,
  displayDay,
  type Context,
  type Show,
  type Place,
  type Popup,
} from "./model";
import { Journal, Places, Zone } from "./records";
import { PopupView } from "./popups";
import s from "../../work/work.module.css";
import list from "../../brigades/index/lists.module.css";
import styles from "./inventory.module.css";
type Props = {
  d: Supply;
  language: Language;
  done: () => void;
  bar?: ReactNode;
  refresh: () => void;
  initialPlaces: boolean;
};
type Parts = { m: Context; show: Show; select: (tab: string) => void };
function movements(d: Supply) {
  return d.role === "WH"
    ? supplyHref(d.tenantId, "transfers")
    : supplyHref(d.tenantId, "warehouse") + "#movements";
}
function Plan({ m, show, select }: Parts) {
  const { count, l, c, completed, pending, next } = m;
  const first = next
    ? [next, ...pending.filter((x) => x !== next)].slice(0, 2)
    : [];
  return (
    <>
      <div className={styles.card} data-inventory-progress="">
        {count.sessionId ? (
          <>
            <div className={s.spread}>
              <strong>
                {count.document} · {m.text(count.mode)}
              </strong>
              <strong className={styles.total}>
                {m.progress(completed, count.zones.length)}
              </strong>
            </div>
            <progress
              max={Math.max(1, count.zones.length)}
              value={completed}
              aria-label={l.progress}
            />
            <p>
              {pending.length && completed > 0 && completed <= 3
                ? l.checked +
                  " · " +
                  count.zones
                    .filter((x) => x.stage === "COUNTED")
                    .map((x) => x.name)
                    .join(", ") +
                  ". "
                : ""}
              {pending.length ? (
                <span className={styles.remaining}>
                  {l.left} · {pending.length}
                </span>
              ) : (
                l.allChecked
              )}
            </p>
          </>
        ) : (
          <>
            <strong>{l.empty}</strong>
            {count.history.find((e) => e.kind === "CONFIRM_COUNT")
              ?.closureCurrent === false && <p>{l.again}</p>}
            <p>
              {count.due
                ? c.due + " · " + displayDay(count.due, m.language)
                : l.noPlan}
            </p>
          </>
        )}
        {!count.details?.active ? (
          <p>{l.inactive}</p>
        ) : !count.details.places ? (
          <p>{l.noPlaces}</p>
        ) : null}
        {!!count.details?.unresolved && (
          <p>
            {l.pendingCases} · {count.details.unresolved}
          </p>
        )}
        {m.ready && <p>{c.waiting}</p>}
      </div>
      {count.sessionId && (
        <>
          {first.length > 0 && (
            <Panel
              title={l.next}
              action={
                <button className={s.link} onClick={() => select("places")}>
                  {l.all}
                </button>
              }
            >
              {first.map((x) => (
                <Zone key={x.locationId} x={x} m={m} show={show} />
              ))}
            </Panel>
          )}
          <Panel title={l.before}>
            <Row
              icon={icon_arrow_left_right}
              title={l.checkMoves}
              run={() => show("changes")}
            />
            <Row
              icon={icon_clipboard_list}
              title={l.blockers}
              run={() => show("blockers")}
            />
          </Panel>
        </>
      )}
      {!count.sessionId && count.history.length > 0 && (
        <Panel title={l.docs}>
          <Row
            icon={icon_history}
            title={c.history}
            run={() => select("journal")}
          />
        </Panel>
      )}
    </>
  );
}
function Row({
  title,
  icon,
  run,
}: {
  title: string;
  icon: ComponentProps<typeof Icon>["icon"];
  run: () => void;
}) {
  return (
    <button className={list.rowLink} onClick={run}>
      <Icon icon={icon} size={20} decorative />
      <span>{title}</span>
      <Icon icon={icon_chevron_right} size={16} decorative />
    </button>
  );
}
function Help({ title, text }: { title: string; text: string }) {
  return (
    <div className={styles.help}>
      <Icon icon={icon_info} size={20} decorative />
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
    </div>
  );
}
function Side({
  m,
  show,
  select,
  tab,
  refresh,
}: Parts & { tab: string; refresh: () => void }) {
  const { house, count, l, c, canWork, canConfirm, canPlan, active, next, d } =
    m;
  const canStart = canWork && !count.sessionId && !!count.details?.places;
  const wh = d.role === "WH";
  if (tab === "journal")
    return (
      <>
        {count.sessionId && (
          <button className={s.primary} onClick={() => show("events")}>
            {l.open} {count.document}
          </button>
        )}
        <div className={list.panel}>
          <Row
            icon={icon_clipboard_list}
            title={l.kinds}
            run={() => show("kinds")}
          />
          <Row
            icon={icon_calendar_days}
            title={l.schedule}
            run={() => show("schedule")}
          />
          <RowLink
            icon={icon_arrow_left_right}
            title={l.movementLog}
            href={movements(d)}
          />
          <RowLink
            icon={icon_chart_no_axes_combined}
            title={l.report}
            href={d.reportsUrl + "&report=R05"}
          />
        </div>
        <Help title={l.historyTitle} text={l.historyHint} />
      </>
    );
  return (
    <>
      {canStart && (
        <button className={s.primary} onClick={() => show("START_COUNT")}>
          {c.START_COUNT}
        </button>
      )}
      {canPlan && (
        <button className={s.primary} onClick={() => show("PLAN_COUNT")}>
          {c.PLAN_COUNT}
        </button>
      )}
      {canConfirm && (
        <button className={s.primary} onClick={() => show("CONFIRM_COUNT")}>
          {c.CONFIRM_COUNT}
        </button>
      )}
      {canWork && next && (
        <button
          className={s.primary}
          data-next-zone=""
          onClick={() => show(active ? "COUNT_ZONE" : "LOCK_ZONE", next)}
        >
          {active ? l.input : l.check} · {next.name}
        </button>
      )}
      {tab === "places" ? (
        <>
          <div className={list.panel}>
            <Row icon={icon_map_pin} title={l.refreshPlaces} run={refresh} />
            <Row
              icon={icon_arrow_left_right}
              title={l.checkMoves}
              run={() => show("changes")}
            />
            <Row
              icon={icon_clipboard_list}
              title={count.sessionId ? l.results : l.journal}
              run={() =>
                count.sessionId ? show("blockers") : select("journal")
              }
            />
          </div>
          <Help title={l.walk} text={l.startHint} />
        </>
      ) : (
        <>
          <Help
            title={m.ready ? l.results : count.sessionId ? l.info : l.first}
            text={
              !wh || m.ready
                ? l.independent
                : count.sessionId
                  ? l.hint
                  : l.startHint
            }
          />
          <Panel title={count.sessionId ? l.current : house.name}>
            <Row
              icon={icon_users}
              title={l.scope}
              run={() => show("participants")}
            />
            {count.sessionId && (
              <Row
                icon={icon_history}
                title={l.events + " · " + count.document}
                run={() => show("events")}
              />
            )}
            {wh && (
              <Row
                icon={icon_save}
                title={l.drafts}
                run={() => show("drafts")}
              />
            )}
            {canWork && active && (
              <Row
                icon={icon_refresh_cw}
                title={c.INTERRUPT_ZONE}
                run={() => show("INTERRUPT_ZONE", active)}
              />
            )}
            {canWork && count.sessionId && (
              <Row
                icon={icon_clipboard_list}
                title={c.ABORT_COUNT}
                run={() => show("ABORT_COUNT")}
              />
            )}
          </Panel>
          <div className={list.panel}>
            <Row
              icon={icon_clipboard_list}
              title={l.kinds}
              run={() => show("kinds")}
            />
            <RowLink icon={icon_house} title={l.home} href={d.home} />
            <RowLink
              icon={icon_chart_no_axes_combined}
              title={l.report}
              href={d.reportsUrl + "&report=R05"}
            />
            {wh ? (
              <RowLink
                icon={icon_shield_check}
                title={l.caseLink}
                href={supplyHref(d.tenantId, "quarantine")}
              />
            ) : (
              <RowLink
                icon={icon_shield_check}
                title={m.t.management}
                href={"/storage" + d.query}
              />
            )}
            <Row icon={icon_refresh_cw} title={l.retry} run={refresh} />
          </div>
        </>
      )}
    </>
  );
}
export function Inventory({
  d,
  language,
  done,
  bar,
  refresh,
  initialPlaces,
}: Props) {
  const { stock } = d,
    l = inventoryLabels[language],
    t = supplyLabels[language];
  const key = d.draftKey + ":inventory-house";
  const [selected, choose] = useState(() => {
    const source =
      typeof window === "undefined"
        ? null
        : new URLSearchParams(window.location.search).get("document");
    if (
      d.role === "WH" &&
      source &&
      stock?.counts.some((x) => x.warehouseId === source)
    )
      return source;
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const houses =
    stock?.warehouses.filter((w) =>
      stock.counts.some((x) => x.warehouseId === w.id),
    ) ?? [];
  const house =
    houses.find((w) => w.id === selected) ??
    houses.find((w) =>
      stock?.counts.some((x) => x.warehouseId === w.id && x.sessionId),
    ) ??
    houses[0];
  const count = stock?.counts.find((x) => x.warehouseId === house?.id);
  if (!house || !stock || !count)
    return (
      <>
        <h1>{bar ? t.wh : l.title}</h1>
        {bar}
        <p role="status">{l.emptyScope}</p>
      </>
    );
  const m = model(d, stock, house, count, language);
  const picker =
    houses.length > 1 ? (
      <select
        className={styles.picker}
        aria-label={l.allWarehouses}
        value={house.id}
        onChange={(e) => {
          const value = e.target.value;
          choose(value);
          try {
            sessionStorage.setItem(key, value);
          } catch {
            /* Use the in-memory selection. */
          }
        }}
      >
        {houses.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
            {w.projectName ? " · " + w.projectName : ""}
          </option>
        ))}
      </select>
    ) : null;
  return (
    <Workspace
      key={house.id}
      m={m}
      bar={bar}
      done={done}
      picker={picker}
      refresh={refresh}
      initialPlaces={initialPlaces}
    />
  );
}
function Workspace({
  m,
  bar,
  done,
  picker,
  refresh,
  initialPlaces,
}: {
  m: Context;
  bar: ReactNode;
  done: () => void;
  picker: ReactNode;
  refresh: () => void;
  initialPlaces: boolean;
}) {
  const { d, l, t, house, language } = m;
  const [tab, select] = useState(initialPlaces ? "places" : "plan"),
    [popup, set] = useState<{ action: Popup; zone: Place | undefined }>(),
    [saved, notify] = useState(false);
  const show: Show = (action, zone) => {
    notify(false);
    set({ action, zone });
  };
  const close = () => set(undefined);
  const parts = { m, show, select };
  const date = new Intl.DateTimeFormat(language + "-KG", {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Bishkek",
  }).format(d.stamp);
  return (
    <>
      <Heading
        title={bar ? t.wh : l.title}
        subtitle={
          <>
            {picker ?? house.name} · {date}
          </>
        }
        action={
          <button className={styles.schedule} onClick={() => show("schedule")}>
            {l.schedule}
          </button>
        }
      />
      {bar}
      {saved && (
        <p role="status">
          {t.saved} · {l.local}
        </p>
      )}
      <div data-inventory={tab} className={styles.workspace}>
        {columns(
          <>
            <div className={styles.tabs}>
              <Tabs
                compact
                tabs={[
                  { key: "plan", label: l.plan },
                  { key: "places", label: l.places },
                  { key: "journal", label: l.journal },
                ]}
                value={tab}
                onChange={select}
              />
            </div>
            {tab === "plan" ? (
              <Plan {...parts} />
            ) : tab === "places" ? (
              <Places m={m} show={show} />
            ) : (
              <Journal m={m} />
            )}
          </>,
          <Side
            {...parts}
            tab={tab}
            refresh={
              tab === "places" ? refresh : () => window.location.reload()
            }
          />,
        )}
      </div>
      {popup && (
        <PopupView
          key={popup.action}
          m={m}
          {...popup}
          show={show}
          close={close}
          done={done}
          saved={() => {
            close();
            notify(true);
          }}
        />
      )}
    </>
  );
}
