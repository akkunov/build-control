import { RoleJournal, type JournalProps } from "./journal";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "@build-control/ui";
import { icon_chevron_right } from "@build-control/ui/icons";
import {
  supplyHref,
  supplyTitle,
  type TransferView,
} from "../../../widgets/shell/supply-routes";
import { Heading, columns, Panel } from "../../brigades/index/panels";
import { RowLink } from "../../brigades/index/chooser";
import { Search, Tabs, Filters } from "../../work/controls";
import { workLabels, type Language } from "../../work/labels";
import { supplyLabels } from "../supply/labels";
import { subscribeWidth } from "../supply/search";
import { Dialog } from "../supply/dialog";
import { Editor, readDraft } from "../supply/editor";
import { amount, type Supply } from "../supply/use-supply";
import { Numbers } from "../supply/lists";
import { transferLabels, type Copy } from "./labels";
import { toolActions, type Operation, type Model } from "./model";
import { OperationForm } from "./form";
import { Cases, Equipment, Movements, upcoming, loanEntry } from "./records";
import css from "../supply/supply.module.css";
import s from "../../work/work.module.css";
import c from "../../brigades/index/lists.module.css";

type Props = { d: Supply; language: Language; done: () => void };
const tabsByView = {
  transfers: ["moves", "mine", "travel"],
  quarantine: ["control", "stock", "history"],
  equipment: ["assets", "loans", "inspections"],
  tools: ["own", "handover", "history"],
} as const satisfies Record<TransferView, readonly (keyof Copy)[]>;
const searchByView = {
  transfers: ["moveSearch", "moveShort"],
  quarantine: ["caseSearch", "caseShort"],
  equipment: ["toolSearch", "toolShort"],
  tools: ["crewSearch", "crewShort"],
} as const;
function useModel(
  { d, language, done }: Props,
  q: string,
  filter: string,
  onlyAction: boolean,
) {
  const [op, open] = useState<Operation>();
  const l = transferLabels[language],
    s = supplyLabels[language];
  if (!d.shipping) return null;
  const m: Model = {
    data: d.shipping,
    d,
    l,
    s,
    open,
    q,
    filter,
    language,
    onlyAction,
  };
  const close = () => open(undefined);
  return {
    m,
    form: op && (
      <Dialog close={close} title={l[op.kind]}>
        <OperationForm m={m} op={op} close={close} done={done} />
      </Dialog>
    ),
  };
}
export function JournalSection(props: Props & JournalProps) {
  const [q, search] = useState(""),
    [filter, choose] = useState(""),
    [only, limit] = useState(false);
  const state = useModel(props, q, filter, only);
  if (!state) return null;
  return (
    <>
      <RoleJournal
        {...props}
        m={state.m}
        search={search}
        choose={choose}
        limit={limit}
      />
      {state.form}
    </>
  );
}

function Side({
  m,
  view,
  select,
  action,
}: {
  m: Model;
  view: TransferView;
  select: (tab: string) => void;
  action: () => void;
}) {
  const { l, s: t, d, data } = m;
  const urls = (v: TransferView | "issue" | "supplies") =>
    supplyHref(d.tenantId, v);
  const next = upcoming(m)[0];
  const incoming = data.movements.find((x) => x.canReceive);
  function button(title: string, click: () => void) {
    return (
      <button className={c.rowLink} onClick={click}>
        <span>{title}</span>
        <Icon icon={icon_chevron_right} decorative size={16} />
      </button>
    );
  }

  const [help, show] = useState<"fault" | "loans" | "info" | "drafts">();
  const close = () => show(undefined);
  const prefix = d.draftKey + ":";
  const draft = button(t.drafts, () => show("drafts"));
  const saved =
    help === "drafts"
      ? [
          ...(readDraft(d.draftKey)
            ? [
                button(view === "tools" ? l.askTool : l.register, () => {
                  close();
                  action();
                }),
              ]
            : []),
          ...(readDraft(prefix + "PREPARE")
            ? [
                button(l.return, () => {
                  close();
                  m.open({ kind: "PREPARE" });
                }),
              ]
            : []),
          ...(readDraft(prefix + "REPORT_CASE")
            ? [
                button(l.REPORT_CASE, () => {
                  close();
                  m.open({ kind: "REPORT_CASE" });
                }),
              ]
            : []),
        ]
      : [];
  const faults =
    help === "fault"
      ? data.equipment.filter((x) =>
          toolActions(d, x).some((o) => o.kind === "REPORT_FAULT"),
        )
      : [];
  const subtitle =
    help === "fault"
      ? l.REPORT_FAULT
      : help === "loans"
        ? l.requestExtension
        : help === "info"
          ? l.help
          : t.drafts;
  const popup = help && (
    <Dialog title={subtitle} close={close}>
      <div className={css.editor}>
        <div className={s.spread}>
          <h2>{subtitle}</h2>
          <button onClick={close}>{t.close}</button>
        </div>
        {help === "drafts" &&
          (saved.length ? (
            saved.map((item, index) => <div key={index}>{item}</div>)
          ) : (
            <p>{l.emptyDraft}</p>
          ))}
        {help === "info" && <p>{l.contact}</p>}
        {help === "loans" && (
          <>
            <p>{l.loanHelp}</p>
            {upcoming(m).map((x) => (
              <p key={x.id}>
                {x.name} · {x.document} · {x.holder}
              </p>
            ))}
          </>
        )}
        {help === "fault" &&
          (faults.length ? (
            faults.map((tool) => (
              <button
                key={tool.assetId}
                onClick={() => {
                  close();
                  m.open({ kind: "REPORT_FAULT", tool });
                }}
              >
                {tool.number} · {tool.name}
              </button>
            ))
          ) : (
            <p>{l.none}</p>
          ))}
      </div>
    </Dialog>
  );
  const drafts = (
    <>
      {draft}
      {popup}
    </>
  );
  if (view === "tools")
    return (
      <>
        <Panel title={l.actions}>
          {button(l.return, () => m.open({ kind: "PREPARE" }))}
          {button(l.requestExtension, () => show("loans"))}
          {button(l.REPORT_FAULT, () => show("fault"))}
          {button(l.lost, () => m.open({ kind: "REPORT_CASE", missing: true }))}
          <RowLink title={t.movements} href={urls("tools") + "#handover"} />
        </Panel>
        <Panel title={l.related}>
          <RowLink title={l.myRequests} href={urls("supplies") + "#orders"} />
          {drafts}
          {button(l.help, () => show("info"))}
          <RowLink title={l.back} href={d.home} />
        </Panel>
      </>
    );
  if (view === "transfers")
    return (
      <>
        <Panel title={l.inbox}>
          {incoming ? (
            <>
              <Numbers
                items={[
                  [l.from, incoming.from],
                  [l.to, incoming.to],
                ]}
              />
              <button className={s.primary} onClick={() => select("mine")}>
                {l.review} · {amount(incoming.remaining, incoming.unit)} ·{" "}
                {incoming.document}
              </button>
            </>
          ) : (
            <p className={css.empty}>{t.noRows}</p>
          )}
        </Panel>
        <Panel title={l.quick}>
          {button(l.refresh, () => window.location.reload())}
          {drafts}
          {button(l.moveHistory, () => select("history"))}
          <RowLink title={l.QUARANTINE} href={urls("quarantine")} />
        </Panel>
      </>
    );
  if (view === "quarantine")
    return (
      <>
        <Panel title={l.why}>
          <p className={css.empty}>{l.explain}</p>
        </Panel>
        <Panel title={l.quick}>
          <RowLink
            title={l.restrictions}
            href={urls("equipment") + "#inspections"}
          />
          {button(l.caseStatus, () => select("control"))}
          {button(l.findDoc, () => {
            select("control");
            document
              .querySelector<HTMLInputElement>(
                "[data-supply] input[type=search]",
              )
              ?.focus();
          })}
        </Panel>
        <Panel title={t.stock}>
          <RowLink title={l.receiving} href={urls("issue") + "#receive"} />
          <RowLink title={t.movements} href={urls("transfers")} />
          {button(l.isolatedStock, () => select("stock"))}
          {drafts}
        </Panel>
      </>
    );
  const check = data.equipment.find(
    (x) => x.canInspect || x.blocked || x.inspectionOverdue,
  );
  return (
    <>
      <Panel title={l.tasks}>
        {next && loanEntry(m, next)}
        {check &&
          button(check.name + " · " + l.check, () => select("inspections"))}
        {!check && !next && <p className={css.empty}>{t.noRows}</p>}
      </Panel>
      <Panel title={l.quick}>
        <RowLink title={l.issue} href={urls("issue")} />
        <RowLink title={l.checkReturn} href={urls("transfers") + "#mine"} />
        {drafts}
        <RowLink title={l.QUARANTINE} href={urls("quarantine")} />
      </Panel>
    </>
  );
}

export function Desk(props: Props & { view: TransferView }) {
  const { view, d, language, done } = props;
  const tabs = tabsByView[view],
    crew = view === "tools";
  const [tab, setTab] = useState<string>(tabs[0]),
    [q, search] = useState(""),
    [show, toggle] = useState(false),
    [onlyAction, only] = useState(false),
    [editor, edit] = useState(false);
  const small = useSyncExternalStore(
    subscribeWidth,
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false,
  );
  function select(next: string) {
    setTab(next);
    search("");
    toggle(false);
    only(false);
  }
  useEffect(() => {
    function hash() {
      const key = location.hash.slice(1);
      if (
        tabs.some((k) => key === k) ||
        (key === "history" && view === "transfers")
      )
        select(key);
    }
    hash();
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, [tabs, view]);
  const state = useModel(props, q, "", onlyAction);
  if (!state) return null;
  const { m, form } = state,
    { l, s: t } = m,
    w = workLabels[language];
  const site = crew
    ? (d.orders?.choices?.[0]?.crew ?? d.name)
    : d.stock?.warehouses.length === 1
      ? d.stock.warehouses[0]?.name
      : t.allStores;
  const stamp = new Intl.DateTimeFormat(language + "-KG", {
    timeZone: "Asia/Bishkek",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d.stamp);
  const title = supplyTitle(language, view);
  const label = crew
    ? l.askTool
    : view === "transfers"
      ? l.PREPARE
      : view === "quarantine"
        ? l.isolate
        : l.register;
  function action() {
    if (view === "transfers") m.open({ kind: "PREPARE" });
    else if (view === "quarantine") m.open({ kind: "REPORT_CASE" });
    else edit(true);
  }
  const bar = (
    <div className={css.tabs}>
      <Tabs
        compact
        value={tab === "history" && view === "transfers" ? "moves" : tab}
        onChange={select}
        tabs={tabs.map((key) => ({ key, label: l[key] }))}
      />
    </div>
  );
  const [long, short] = searchByView[view];
  const nearest = upcoming(m)[0];
  const main = (
    <>
      {!crew && bar}
      <div className={[c.search, css.filters].join(" ")}>
        <Search
          label={l[long]}
          value={q}
          placeholder={small ? l[short] : l[long]}
          onChange={search}
        />
        <Filters l={w} shown={show} toggle={() => toggle(!show)} />
      </div>
      {(show || onlyAction) && (
        <div className={s.actions}>
          <button aria-pressed={onlyAction} onClick={() => only(!onlyAction)}>
            {l.pending}
          </button>
          <button onClick={() => select(tab)}>{w.reset}</button>
        </div>
      )}
      {view === "transfers" || tab === "handover" ? (
        <Movements m={m} tab={tab} />
      ) : view === "quarantine" ? (
        <Cases m={m} tab={tab} />
      ) : (
        <Equipment m={m} tab={tab} />
      )}
      {crew && tab === "own" && nearest && (
        <Panel title={l.nearest}>{loanEntry(m, nearest, true)}</Panel>
      )}
      {crew && tab === "history" && <Movements m={m} tab={tab} />}
    </>
  );
  const close = () => edit(false);
  return (
    <>
      {!crew && (
        <Link prefetch={false} className={css.back} href={d.home}>
          ‹ {l.back}
        </Link>
      )}
      <Heading
        title={title}
        subtitle={[site, stamp].join(" · ")}
        action={
          <button data-transfer-cta="" className={s.primary} onClick={action}>
            {label}
          </button>
        }
      />
      {crew && bar}
      {columns(
        main,
        <Side m={m} view={view} select={select} action={action} />,
      )}
      {form}
      {editor && (
        <Dialog title={label} close={close}>
          <Editor
            op={crew ? { kind: "SUBMIT" } : { kind: "EXTERNAL" }}
            d={d}
            l={t}
            close={close}
            done={done}
          />
        </Dialog>
      )}
    </>
  );
}
