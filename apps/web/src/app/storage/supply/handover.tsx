import { useDocumentSearch } from "../use-document-search";
import { useEffect, useState } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_arrow_left_right,
  icon_chevron_right,
  icon_clipboard_list,
  icon_save,
  icon_truck,
  icon_wrench,
  icon_history,
} from "@build-control/ui/icons";
import Link from "next/link";
import { supplyHref, supplyTitle } from "../../../widgets/shell/supply-routes";
import { columns, Heading, Panel } from "../../brigades/index/panels";
import { RowLink } from "../../brigades/index/chooser";
import { Filters, Picker, Tabs } from "../../work/controls";
import { matches, workLabels, type Language } from "../../work/labels";
import { progressWidth } from "../../projects/progress";
import { useTransferModel } from "../transfers/desk";
import { Drafts } from "../transfers/drafts";
import { isOpen, journalStamp, moveState } from "../transfers/model";
import { MoveInfo } from "../transfers/records";
import { type Operation } from "./commands";
import { Entry, Records, Numbers, type Screen } from "./lists";
import { Dialog } from "./dialog";
import { Editor, readDraft } from "./editor";
import { reportKey } from "../../brigades/queue";
import { SearchBar } from "./search";
import { Reservations } from "./orders";
import { ShipmentEntry } from "./shipment";
import { amount, positive, ref, type Supply, type Line } from "./use-supply";
import { handover } from "./handover-labels";
import s from "../../work/work.module.css";
import c from "../../brigades/index/lists.module.css";
import styles from "../transfers/desk.module.css";
import css from "./supply.module.css";
import a from "./handover.module.css";

const tabs = ["outgoing", "receive", "transit"] as const;
function Assembly({
  m,
  line,
}: {
  m: Pick<Screen, "language" | "open">;
  line: Line;
}) {
  const l = handover[m.language],
    current = line.holds.filter(
      (x) =>
        ["ACTIVE", "PARTIAL_USED"].includes(x.state) && positive(x.remaining),
    );
  const first = current[0];
  function assemble() {
    if (!first) return;
    if (current.length === 1) m.open({ kind: "DISPATCH", line, hold: first });
    else {
      const row = document.querySelector<HTMLDetailsElement>(
        "[data-assembly] details",
      );
      if (row) {
        row.open = true;
        row.querySelector("summary")?.focus();
      }
    }
  }
  const label = l.by + " " + ref(line.requestId);
  return (
    <>
      <section className={a.split} data-reservation="">
        <div className={s.spread}>
          <strong>{label}</strong>
          <strong>{amount(line.outstanding, line.unit)}</strong>
        </div>
        <small>
          {[line.name, ...current.map((x) => x.location)].join(" · ")}
        </small>
        <div aria-hidden className={a.track}>
          <div
            style={{ width: progressWidth(line.reserved, line.outstanding) }}
          />
        </div>
        <Numbers
          items={[
            [l.pieces, amount(line.reserved, line.unit)],
            [l.unheld, amount(line.shortage, line.unit)],
          ]}
        />
      </section>
      {first && (
        <button className={s.primary} data-assemble="" onClick={assemble}>
          {l.pack} {ref(line.requestId)}
        </button>
      )}
    </>
  );
}

export function Handover(props: {
  d: Supply;
  language: Language;
  done: (notice?: string) => void;
}) {
  const { d, language, done } = props;
  const { q, documentId, search, locate } = useDocumentSearch();
  const [tab, setTab] = useState<string>("outgoing"),
    [show, toggle] = useState(false),
    [store, chooseStore] = useState(""),
    [project, site] = useState(""),
    [kind, choose] = useState(""),
    [start, from] = useState(""),
    [end, until] = useState(""),
    [operation, open] = useState<Operation>(),
    [drafts, saved] = useState(false);
  const state = useTransferModel(props, q, "", false);
  function clear() {
    search("");
    site("");
    chooseStore("");
    choose("");
    from("");
    until("");
    toggle(false);
  }
  function select(key: string) {
    if (location.hash !== "#" + key) history.pushState(null, "", "#" + key);
    setTab(key);
    clear();
  }
  useEffect(() => {
    function hash() {
      const key = location.hash.slice(1);
      saved(key === "drafts");
      setTab([...tabs, "journal", "archive"].includes(key) ? key : "outgoing");
      clear();
      if (key === "transit" && d.role === "WH") {
        const id = new URLSearchParams(location.search).get("document");
        const match = d.shipping?.transfers.find((x) => x.id === id);
        if (id) locate(id, match?.document);
      }
    }
    hash();
    window.addEventListener("hashchange", hash);
    window.addEventListener("popstate", hash);
    return () => {
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("popstate", hash);
    };
  }, [d.role, d.shipping, locate, search]);
  if (!state) return null;
  const { m, form } = state,
    { s: l, l: t, data } = m,
    h = handover[language],
    w = workLabels[language];
  const archive = tab === "archive",
    journal = tab === "journal",
    overview = tab === "outgoing";
  const projects = new Set([
    ...d.holds.map((x) => x.project),
    ...data.transfers.map((x) => x.project),
    ...data.movements
      .flatMap((x) => [x.fromProject, x.toProject])
      .filter((x): x is string => !!x),
  ]);
  function fits(day: string, ...names: (string | null)[]) {
    return (
      (!project || names.includes(project)) &&
      (!start || day >= start) &&
      (!end || day <= end)
    );
  }
  const badPeriod = !!(start && end && start > end);
  const filtered = !!(q || kind || project || store || start || end);
  const lines =
    archive || (kind && kind !== "pack")
      ? []
      : d.holds.filter(
          (x) =>
            (!store || x.warehouseId === store) &&
            positive(x.reserved) &&
            fits(x.createdDay, x.project) &&
            matches(
              q,
              x.requestId,
              ref(x.requestId),
              x.project,
              x.name,
              x.recipient,
              ...x.holds.map((p) => p.location),
            ),
        );
  const inbound = documentId
    ? []
    : data.movements.filter(
        (x) =>
          (archive
            ? !isOpen(x)
            : journal
              ? isOpen(x)
              : x.canReceive && isOpen(x)) &&
          (!store || x.warehouseIds.includes(store)) &&
          (!kind || kind === x.direction) &&
          fits(x.createdDay, x.fromProject, x.toProject) &&
          matches(
            q,
            x.document,
            x.material,
            x.from,
            x.to,
            x.reason,
            ...x.events.map((e) => e.document),
          ),
      );
  const shipped =
    kind && kind !== "delivery"
      ? []
      : data.transfers.filter(
          (x) =>
            (!documentId || x.id === documentId) &&
            (!store || x.warehouseId === store) &&
            positive(x.remaining) !== archive &&
            fits(x.createdDay, x.project) &&
            matches(
              q,
              x.document,
              x.material,
              x.project,
              x.recipient,
              ...x.events.map((e) => e.document),
            ),
        );
  const locations = new Map(d.stock?.locations.map((p) => [p.id, p]));
  const warehouses = new Map(d.stock?.warehouses.map((x) => [x.id, x]));
  const receipts =
    (archive || journal) && (!kind || kind === "external")
      ? (d.stock?.movements ?? []).filter((x) => {
          if (x.kind !== "RECEIPT") return false;
          const place = locations.get(x.locationId);
          const wh = place && warehouses.get(place.warehouseId);
          return (
            (!store || place?.warehouseId === store) &&
            fits(
              x.at.slice(0, 10).split(".").reverse().join("-"),
              wh?.projectName ?? null,
            ) &&
            matches(q, x.reference, x.name, place?.name, wh?.name)
          );
        })
      : [];
  const draft = readDraft(reportKey(d.actor, d.tenantId, "supply", "WH"));
  const draftLocation = locations.get(draft?.location ?? "");
  const draftName = d.stock?.catalog?.find(
    (x) => x.id === draft?.material,
  )?.name;
  const showDraft =
    !!draft &&
    !archive &&
    tab !== "transit" &&
    (!kind || kind === "external") &&
    !start &&
    !end &&
    (!store || draftLocation?.warehouseId === store) &&
    (!project ||
      (draftLocation &&
        warehouses.get(draftLocation.warehouseId)?.projectName === project)) &&
    matches(q, draft.supplier, draft.document, draftName, draftLocation?.name);
  const out = {
    d: { ...d, holds: lines },
    l,
    language,
    tab: "outgoing",
    q: "",
    filter: "",
    open,
  };
  const label = archive
    ? h.archive
    : journal
      ? h.journal
      : supplyTitle(language, "issue");
  const stamp = journalStamp(d.stamp, language);
  const warehouse =
    d.stock?.warehouses.find((x) => x.id === store)?.name ??
    (d.stock?.warehouses.length === 1
      ? d.stock.warehouses[0]?.name
      : l.allStores);
  const header = (
    <Heading
      title={label}
      subtitle={[warehouse, stamp].join(" · ")}
      action={
        <button
          aria-pressed={journal}
          onClick={() => select(journal || archive ? "outgoing" : "journal")}
        >
          {archive || journal ? t.backToList : l.log}
        </button>
      }
    />
  );
  const directions = ["RETURN", "ISSUE", "CREWS", "STORES", "SERVICE"] as const;
  const controls = (
    <>
      {!archive && !journal && (
        <div className={css.tabs}>
          <Tabs
            compact
            tabs={tabs.map((key) => ({ key, label: l[key] }))}
            value={tab}
            onChange={select}
          />
        </div>
      )}
      <div className={[c.search, css.filters].join(" ")}>
        <SearchBar
          view="issue"
          q={q}
          search={search}
          l={l}
          directorStock={false}
        />
        <Filters l={w} shown={show} toggle={() => toggle(!show)} />
      </div>
      {show ? (
        <div className={styles.filters} data-issue-filters="">
          <div className={styles.choices + " " + css.date}>
            <Picker
              label={h.any}
              items={[
                ...(!archive && tab !== "receive" && tab !== "transit"
                  ? [["pack", h.issue] as [string, string]]
                  : []),
                ...(tab !== "receive"
                  ? [["delivery", h.delivery] as [string, string]]
                  : []),
                ...(tab !== "transit"
                  ? [["external", l.receivedOn] as [string, string]]
                  : []),
                ...(tab !== "transit"
                  ? directions.map((k): [string, string] => [k, h[k]])
                  : []),
              ]}
              value={kind}
              onChange={choose}
            />
            <Picker
              label={l.allStores}
              items={
                d.stock?.warehouses.map((x): [string, string] => [
                  x.id,
                  x.name,
                ]) ?? []
              }
              value={store}
              onChange={chooseStore}
            />
            <Picker
              label={l.allSites}
              value={project}
              onChange={site}
              items={Array.from(projects)
                .sort()
                .map((x): [string, string] => [x, x])}
            />
            <div className={styles.period}>
              <label>
                {t.fromDay}
                <input
                  type="date"
                  value={start}
                  onChange={(e) => from(e.target.value)}
                />
              </label>
              <label>
                {t.throughDay}
                <input
                  type="date"
                  value={end}
                  onChange={(e) => until(e.target.value)}
                />
              </label>
            </div>
          </div>
          {badPeriod && <p role="alert">{h.invalidPeriod}</p>}
          <button onClick={clear}>{w.reset}</button>
        </div>
      ) : (
        filtered && <button onClick={clear}>{h.reset}</button>
      )}
    </>
  );
  const receive = (
    <Records
      title={archive || journal ? h.movements : h.accept}
      l={l}
      rows={[
        ...inbound.map((x) => (
          <Entry
            key={x.id}
            icon={icon_arrow_left_right}
            title={x.document + " · " + x.material}
            sub={
              x.from +
              " → " +
              x.to +
              " · " +
              amount(isOpen(x) ? x.remaining : x.quantity, x.unit)
            }
            value={moveState(t, x)}
            tone={
              x.canReceive
                ? "blue"
                : x.canceled
                  ? "plain"
                  : positive(x.damaged)
                    ? "warn"
                    : "ok"
            }
          >
            <MoveInfo m={m} x={x} />
          </Entry>
        )),
        ...(showDraft
          ? [
              <Entry
                key="external"
                title={draft.document || l.newReceipt}
                sub={[draft.supplier, draftName, draftLocation?.name]
                  .filter(Boolean)
                  .join(" · ")}
                value={l.drafts}
              >
                <RowLink
                  href={supplyHref(d.tenantId, "receipts") + "#drafts"}
                  title={l.newReceipt}
                />
              </Entry>,
            ]
          : []),
      ]}
    />
  );
  const inboundCount = inbound.length + (showDraft ? 1 : 0);
  const transit = (
    <Records
      title={archive ? h.delivery : l.transit}
      l={l}
      rows={shipped.map((x) => (
        <ShipmentEntry key={x.id} x={x} language={language} />
      ))}
    />
  );
  const nothing =
    tab === "receive"
      ? !inboundCount
      : tab === "transit"
        ? !shipped.length
        : !(lines.length + inboundCount + shipped.length + receipts.length);
  const main = (
    <>
      {controls}
      {!badPeriod &&
        (nothing ? (
          <div className={a.empty} role="status">
            <strong>
              {filtered ? h.empty : archive ? l.noRows : h.noActive}
            </strong>
            {filtered && <button onClick={clear}>{h.again}</button>}
          </div>
        ) : (
          <>
            {(overview || journal) && (!filtered || lines.length > 0) && (
              <div data-assembly="">
                <Reservations m={out} />
              </div>
            )}
            {overview && lines[0] && <Assembly m={out} line={lines[0]} />}
            {(tab === "receive" || journal || archive) &&
              inboundCount > 0 &&
              receive}
            {(tab === "transit" || journal || archive) &&
              shipped.length > 0 &&
              transit}
            {receipts.length > 0 && (
              <Records
                l={l}
                title={l.receivedOn}
                rows={receipts.map((x) => (
                  <Entry
                    key={x.id + x.locationId}
                    title={x.reference + " · " + x.name}
                    sub={[x.at, locations.get(x.locationId)?.name]
                      .filter(Boolean)
                      .join(" · ")}
                    value={amount(x.quantity, x.symbol)}
                    tone="ok"
                  />
                ))}
              />
            )}
          </>
        ))}
    </>
  );
  const side = (
    <>
      {overview && !badPeriod && (!filtered || inboundCount > 0) && receive}
      {overview && !badPeriod && (!filtered || shipped.length > 0) && transit}
      <Panel title={t.quick}>
        <RowLink
          title={h.tools}
          href={supplyHref(d.tenantId, "equipment")}
          icon={icon_wrench}
        />
        <RowLink
          title={h.requests}
          href={supplyHref(d.tenantId, "reserve")}
          icon={icon_clipboard_list}
        />
        <button
          className={c.rowLink + " " + styles.row}
          onClick={() => saved(true)}
        >
          <Icon icon={icon_save} size={20} decorative />
          <span>{l.drafts}</span>
          <Icon icon={icon_chevron_right} size={16} decorative />
        </button>
        <RowLink
          title={archive ? t.backToList : h.archive}
          href={archive ? "#outgoing" : "#archive"}
          icon={icon_history}
        />
        <RowLink
          title={l.newReceipt}
          href={supplyHref(d.tenantId, "receipts")}
          icon={icon_truck}
        />
      </Panel>
    </>
  );
  return (
    <>
      <Link className={css.back} href={d.home} prefetch={false}>
        ‹ {t.back}
      </Link>
      {header}
      {columns(main, side)}
      {operation && (
        <Dialog title={l[operation.kind]} close={() => open(undefined)}>
          <Editor
            op={operation}
            d={d}
            l={l}
            close={() => open(undefined)}
            done={done}
          />
        </Dialog>
      )}
      {drafts && (
        <Dialog title={l.drafts} close={() => saved(false)}>
          <h2>{l.drafts}</h2>
          <Drafts m={m} dispatch={open} close={() => saved(false)} />
          <button onClick={() => saved(false)}>{l.close}</button>
        </Dialog>
      )}
      {form}
    </>
  );
}
