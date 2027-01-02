import Link from "next/link";
import { Invoices } from "./invoices";
import { Icon } from "@build-control/ui";
import { icon_settings } from "@build-control/ui/icons";
import { useState, useEffect } from "react";
import {
  supplyHref,
  supplyTitle,
  type StockView,
  isTransferView,
} from "../../../widgets/shell/supply-routes";
import { ConsumptionPanel } from "../../brigades/consumption";
import { Heading, columns } from "../../brigades/index/panels";
import { Handover } from "./handover";
import { SearchBar } from "./search";
import { Picker, Filters, Tabs } from "../../work/controls";
import { workLabels, type Language } from "../../work/labels";
import { Journal, Catalog, WarehouseList, ExpectedSupplies } from "./warehouse";
import { Materials, Side } from "./materials";
import { Orders, Reservations } from "./orders";
import { Dialog } from "./dialog";
import { Desk, JournalSection } from "../transfers/desk";
import { useDocumentSearch } from "../use-document-search";
import { Inventory } from "../inventory/view";
import { Editor, readDraft } from "./editor";
import { supplyLabels, type Labels } from "./labels";
import type { Operation } from "./commands";
import { positive, type Supply, type Shipment } from "./use-supply";
import { Entry, Records, type Screen } from "./lists";
import s from "../../work/work.module.css";
import c from "../../brigades/index/lists.module.css";
import css from "./supply.module.css";

const groups = {
  warehouse: ["stock", "requests", "movements", "tools", "counts"],
  stock: ["materials", "places", "deliveries"],
  catalog: ["positions", "categories", "units"],
  receipts: ["incoming", "drafts", "posted"],
  reserve: ["requests", "reserves", "history"],
  supplies: ["supplies", "deliveries", "orders"],
  materials: ["overview", "requests", "movements"],
  expense: ["verify", "clarify", "history"],
} as const satisfies Record<
  Exclude<StockView, "issue">,
  readonly (keyof Labels)[]
>;
function Results({ m }: { m: Screen }) {
  const { d, tab, l } = m;
  if (d.role === "ENG" || d.role === "BRG") return <Materials m={m} />;
  if (d.view === "catalog") return <Catalog m={m} />;
  if (d.view === "receipts" && tab === "incoming")
    return (
      <>
        <ExpectedSupplies m={m} />
        <WarehouseList m={m} />
      </>
    );
  if (tab === "drafts") {
    const draft = readDraft(d.draftKey);
    return (
      <Records
        title={l.drafts}
        l={l}
        rows={
          draft
            ? [
                <Entry
                  key={d.draftKey}
                  title={draft.document || l.newReceipt}
                  sub={draft.supplier ?? ""}
                >
                  <button onClick={() => m.open({ kind: "EXTERNAL" })}>
                    {l.newReceipt}
                  </button>
                </Entry>,
              ]
            : []
        }
      />
    );
  }
  if (d.role === "DIR" && tab === "requests") return <Orders m={m} />;
  if (tab === "journal") return <Journal m={m} />;
  if (d.view === "reserve") return <Reservations m={m} />;
  return <WarehouseList m={m} />;
}
type BoardProps = {
  d: Supply;
  language: Language;
  done: (notice?: string) => void;
  refresh: () => void;
  initialPlaces: boolean;
};
export function Board(props: BoardProps) {
  const view = props.d.view;
  if (view === "issue") return <Handover {...props} />;
  if (view === "inventory") return <Inventory {...props} />;
  return isTransferView(view) ? (
    <Desk {...props} view={view} />
  ) : (
    <StockBoard {...props} view={view} />
  );
}
function StockBoard({
  view,
  d,
  language,
  done,
  refresh,
  initialPlaces,
}: BoardProps & { view: Exclude<StockView, "issue"> }) {
  const { role } = d,
    l = supplyLabels[language],
    w = workLabels[language],
    wh = role === "WH",
    dir = role === "DIR";
  const tabs = groups[view],
    title = supplyTitle(language, view);
  const { q, search, locate, documentId } = useDocumentSearch();
  const [tab, setTab] = useState<string>(tabs[0]),
    [filter, change] = useState(""),
    [show, toggle] = useState(false),
    [sort, order] = useState(false),
    [store, chooseStore] = useState(""),
    [balance, chooseBalance] = useState(""),
    [held, only] = useState(false),
    [archive, archived] = useState(false),
    [day, date] = useState(""),
    [operation, open] = useState<Operation>(),
    [focus, expense] = useState("");
  function select(next: string) {
    if (dir && (next === "counts" || location.hash === "#counts"))
      window.history.replaceState(null, "", "#" + next);
    setTab(next);
    toggle(false);
    search("");
    change("");
    date("");
    only(false);
    chooseStore("");
    chooseBalance("");
  }
  useEffect(() => {
    function hash() {
      const raw = location.hash.slice(1);
      const key =
        raw === "dispatch" && view === "materials" ? "movements" : raw;
      if (
        key === "draft" &&
        d.role === "BRG" &&
        d.view === "supplies" &&
        readDraft(d.draftKey)
      )
        open({ kind: "SUBMIT" });
      if (tabs.some((t) => t === key)) {
        select(key);
        const id = new URLSearchParams(location.search).get("document");
        if (id && /^[a-f0-9-]{36}$/.test(id)) {
          if (
            (d.role === "BRG" && key === "deliveries") ||
            (view === "materials" && raw === "dispatch")
          ) {
            locate(
              id,
              d.shipping?.transfers.find((x) => x.id === id)?.document,
            );
          } else if (
            (d.role === "BRG" && key === "orders") ||
            (d.role === "ENG" && key === "requests") ||
            view === "expense"
          ) {
            locate(id, id);
          } else if (d.role === "ENG") search(id);
        }
        if (
          id &&
          d.role === "WH" &&
          d.view === "reserve" &&
          key === "requests"
        ) {
          const line = d.holds.find((x) => x.id === id);
          locate(id, line?.requestId.slice(0, 8));
        }
      }
    }
    hash();
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, [
    tabs,
    d.role,
    d.draftKey,
    d.view,
    d.holds,
    d.shipping,
    view,
    locate,
    search,
  ]);
  const m = {
    d,
    l,
    language,
    tab,
    q,
    filter,
    show,
    sort,
    held,
    store,
    balance,
    archive,
    day,
    open,
    select,
    documentId,
    viewDelivery: (shipment: Shipment) => {
      select("deliveries");
      locate(shipment.id, shipment.document);
    },
    expense,
  };
  const stamp = new Intl.DateTimeFormat(language + "-KG", {
    timeZone: "Asia/Bishkek",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d.stamp);
  const recipient =
    tab === "deliveries"
      ? d.shipping?.transfers.find((x) => x.id === documentId)?.recipient
      : tab === "orders"
        ? d.orders?.requests.find((x) => x.id === documentId)?.recipient
        : undefined;
  const crews = new Map(d.orders?.choices?.map((x) => [x.recipientId, x.crew]));
  const site = wh
    ? (d.stock?.warehouses.find((x) => x.id === filter)?.name ??
      (d.stock?.warehouses.length === 1
        ? d.stock.warehouses[0]?.name
        : l.allStores))
    : role === "BRG"
      ? (recipient ??
        (crews.size > 1
          ? w.allCrews
          : (d.orders?.choices?.[0]?.crew ?? d.name)))
      : l.mySites;
  const locations = new Map<string, string>();
  if (view === "catalog") {
    for (const x of d.stock?.catalog ?? [])
      locations.set(x.category, x.category);
  } else if (wh) {
    for (const x of d.stock?.warehouses ?? []) locations.set(x.id, x.name);
  } else {
    for (const x of [
      ...(d.orders?.choices ?? []),
      ...(d.orders?.requests ?? []),
      ...(d.shipping?.transfers ?? []),
    ])
      locations.set(x.project, x.project);
    for (const x of d.stock?.warehouses ?? [])
      if (x.projectName) locations.set(x.projectName, x.projectName);
  }
  const action = () => {
    switch (view) {
      case "catalog":
        return (
          <button aria-pressed={archive} onClick={() => archived(!archive)}>
            {archive ? l.active : l.archive}
          </button>
        );
      case "receipts":
        return (
          <button
            className={s.primary}
            onClick={() => open({ kind: "EXTERNAL" })}
          >
            {l.newReceipt}
          </button>
        );
      case "reserve":
        return (
          <Link
            prefetch={false}
            className={s.action}
            href={supplyHref(d.tenantId, "receipts")}
          >
            {l.replenish}
          </Link>
        );
      case "stock":
        return (
          <div className={css.dates}>
            <button
              onClick={() => select(tab === "journal" ? tabs[0] : "journal")}
            >
              {l.date}
            </button>
            <button aria-pressed={sort} onClick={() => order(!sort)}>
              {l.sort}
            </button>
          </div>
        );
      case "expense":
        return (
          <Link
            className={s.action}
            prefetch={false}
            href={supplyHref(d.tenantId, "materials")}
          >
            {l.materials}
          </Link>
        );
      default:
        return (
          <div className={s.actions}>
            {dir && (
              <Link
                href={"/storage" + d.query}
                className={s.action}
                prefetch={false}
              >
                <Icon icon={icon_settings} decorative size={16} />
                {l.management}
              </Link>
            )}
            <button
              className={s.primary}
              onClick={() => open({ kind: "SUBMIT" })}
            >
              {dir && <span aria-hidden="true">＋</span>}
              {role === "BRG" ? l.ask : l.newRequest}
            </button>
          </div>
        );
    }
  };
  const pending = d.shipping?.transfers.filter((x) =>
    positive(x.remaining),
  ).length;
  const bar = (
    <div className={css.tabs}>
      <Tabs
        compact={!dir}
        value={tab}
        onChange={select}
        tabs={tabs.map((key) => ({
          key,
          label:
            view === "supplies" && key === "deliveries" && pending
              ? [l[key], pending].join(" · ")
              : l[key],
        }))}
      />
    </div>
  );
  if (dir && tab === "counts")
    return (
      <Inventory
        d={d}
        language={language}
        done={done}
        bar={bar}
        refresh={refresh}
        initialPlaces={initialPlaces}
      />
    );
  if (
    (tab === "movements" && (dir || role === "ENG")) ||
    (dir && tab === "tools")
  )
    return (
      <JournalSection
        key={tab + (documentId ?? "")}
        d={d}
        language={language}
        done={done}
        bar={bar}
        source={m}
        sites={locations}
        initial={tab === "tools" ? "assets" : "moves"}
      />
    );
  const directorStock = dir && tab === "stock";
  const picker = (
    <Picker
      label={
        wh ? (view === "catalog" ? l.categories : l.allStores) : l.allSites
      }
      items={locations}
      value={filter}
      onChange={change}
    />
  );
  const results = (
    <>
      {wh && bar}
      <div
        className={
          directorStock ? css.stockFilters : [c.search, css.filters].join(" ")
        }
      >
        <SearchBar {...{ view, l, q, search, directorStock }} />
        {dir && picker}
        {directorStock && (
          <>
            <Picker
              label={l.allStores}
              items={(d.stock?.warehouses ?? []).map((x): [string, string] => [
                x.id,
                x.name,
              ])}
              value={store}
              onChange={chooseStore}
            />
            <Picker
              label={l.balances}
              items={[
                ["free", l.free],
                ["held", l.heldOnly],
              ]}
              value={balance}
              onChange={chooseBalance}
            />
          </>
        )}
        {(!dir || directorStock) && (
          <Filters l={w} shown={show} toggle={() => toggle(!show)} />
        )}
      </div>
      {show && (
        <div className={s.actions}>
          {directorStock ? (
            <button aria-pressed={sort} onClick={() => order(!sort)}>
              {l.sort}
            </button>
          ) : (
            picker
          )}
          <button
            onClick={() => {
              select(tab);
              order(false);
              toggle(false);
            }}
          >
            {w.reset}
          </button>
        </div>
      )}
      {tab === "journal" && (
        <div className={css.date}>
          <label>
            {l.postDate}
            <input
              type="date"
              value={day}
              onChange={(e) => date(e.target.value)}
            />
          </label>
          <small>{l.periodHelp}</small>
        </div>
      )}
      {wh && view === "receipts" && tab !== "drafts" && (
        <Invoices
          role="WH"
          d={d}
          key={d.tenantId}
          language={language}
          tenantId={d.tenantId}
          done={done}
        />
      )}
      <Results m={m} />
      {view === "stock" && tab === "materials" && (
        <div className={css.options}>
          <button aria-pressed={sort} onClick={() => order(!sort)}>
            {l.sort}
          </button>
          <button aria-pressed={held} onClick={() => only(!held)}>
            {l.heldOnly}
          </button>
          <details>
            <summary>{l.help}</summary>
            {l.rule}
          </details>
        </div>
      )}
    </>
  );
  const report = d.reports.find((x) => x.id === focus);
  return (
    <>
      {wh && (
        <Link className={css.back} prefetch={false} href={d.home}>
          ‹ {w.home}
        </Link>
      )}
      <Heading
        title={title}
        subtitle={dir ? "" : [site, stamp].join(" · ")}
        action={view === "expense" ? null : action()}
      />
      {dir && (
        <div className={css.metrics}>
          <button onClick={() => select("requests")}>
            <span>{l.low}</span>
            <strong>
              {
                d.orders?.requests.filter((r) =>
                  r.lines.some((x) => positive(x.shortage)),
                ).length
              }
            </strong>
          </button>
          <button onClick={() => select("movements")}>
            <span>{l.transit}</span>
            <strong>{pending}</strong>
          </button>
          <button onClick={() => select("tools")}>
            <span>{l.inspect}</span>
            <strong>
              {d.shipping?.equipment.filter((x) => x.inspectionOverdue).length}
            </strong>
          </button>
        </div>
      )}
      {!wh && bar}
      {dir ? (
        <div className={c.list}>
          {results}
          <div className={s.actions}>
            <Link href={"/catalog" + d.query} prefetch={false}>
              {supplyTitle(language, "catalog")}
            </Link>
            <Link href={"/requests" + d.query} prefetch={false}>
              {l.requests}
            </Link>
          </div>
        </div>
      ) : (
        columns(results, <Side m={m} />)
      )}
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
      {report && role === "ENG" && (
        <Dialog title={l.expense} close={() => expense("")}>
          <button onClick={() => expense("")}>{l.close}</button>
          <ConsumptionPanel
            role={role}
            tenantId={d.tenantId}
            ky={language === "ky"}
            assignmentIds={[report.assignmentId]}
            focusReport={report.id}
            labels={{ [report.assignmentId]: report.work }}
            onDecision={done}
          />
        </Dialog>
      )}
    </>
  );
}
