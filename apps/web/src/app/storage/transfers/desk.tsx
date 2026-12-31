import { useDocumentSearch } from "../use-document-search";
import { handover } from "../supply/handover-labels";
import { RoleJournal, type JournalProps } from "./journal";
import Link from "next/link";
import {
  type ComponentProps,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { Icon } from "@build-control/ui";
import {
  icon_chevron_right,
  icon_info,
  icon_history,
  icon_save,
  icon_refresh_cw,
  icon_shield_check,
  icon_search,
  icon_package,
  icon_truck,
  icon_boxes,
  icon_file_text,
  icon_clipboard_check,
  icon_clock,
  icon_arrow_left_right,
  icon_wrench,
  icon_triangle_alert,
  icon_chart_no_axes_combined,
  icon_house,
} from "@build-control/ui/icons";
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
import { Editor } from "../supply/editor";
import { equipmentLabels } from "./equipment-labels";
import { quarantineLabels } from "./quarantine-labels";
import { Drafts } from "./drafts";
import { DeskFilters } from "./filters";
import styles from "./desk.module.css";
import { amount, type Supply } from "../supply/use-supply";
import { Entry, Numbers } from "../supply/lists";
import { transferLabels, type Copy } from "./labels";
import {
  toolActions,
  loanActions,
  indexLoans,
  formatDay,
  journalStamp,
  type Operation,
  type Selection,
  type Model,
} from "./model";
import { OperationForm } from "./form";
import {
  Cases,
  Equipment,
  Movements,
  visibleMoves,
  upcoming,
  loanEntry,
  MoveInfo,
} from "./records";
import css from "../supply/supply.module.css";
import s from "../../work/work.module.css";
import c from "../../brigades/index/lists.module.css";

type Props = { d: Supply; language: Language; done: (notice?: string) => void };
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
export function useTransferModel(
  { d, language, done }: Props,
  q: string,
  filter: string,
  onlyAction: boolean,
) {
  const [op, open] = useState<Operation>();
  const loans = d.shipping?.loans;
  const loansByPosition = useMemo(() => indexLoans(loans ?? []), [loans]);
  const l = transferLabels[language],
    s = supplyLabels[language];
  if (!d.shipping) return null;
  const m: Model = {
    data: d.shipping,
    loansByPosition,
    d,
    l,
    s,
    open,
    q,
    filter,
    language,
    onlyAction,
  };
  const close = () => {
    if (op && "move" in op && op.acceptedPart)
      done(handover[language].incomplete);
    else open(undefined);
  };
  return {
    m,
    form: op && (
      <Dialog close={close} title={l[op.kind]}>
        <OperationForm key={op.kind} m={m} op={op} close={close} done={done} />
      </Dialog>
    ),
  };
}
export function JournalSection(props: Props & JournalProps) {
  const [linkedLoan] = useState(() =>
    props.d.role === "ENG" &&
    !props.source.documentId &&
    typeof window !== "undefined"
      ? new URLSearchParams(location.search).get("document")
      : null,
  );
  const [linkedShipment, focus] = useState(props.source.documentId);
  const [q, search] = useState(
      linkedLoan ?? (linkedShipment ? props.source.q : ""),
    ),
    [filter, choose] = useState(""),
    [only, limit] = useState(false);
  const state = useTransferModel(props, q, filter, only);
  if (!state) return null;
  return (
    <>
      <RoleJournal
        {...props}
        initial={linkedLoan ? "loans" : props.initial}
        m={
          linkedShipment
            ? {
                ...state.m,
                data: {
                  ...state.m.data,
                  movements: [],
                  transfers: state.m.data.transfers.filter(
                    (x) => x.id === linkedShipment,
                  ),
                },
              }
            : state.m
        }
        search={(value) => {
          focus(undefined);
          search(value);
        }}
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
  showCases,
  tab,
  viewFilter,
}: {
  m: Model;
  view: TransferView;
  select: (tab: string) => void;
  action: () => void;
  showCases: () => void;
  tab: string;
  viewFilter: (filter: Selection) => void;
}) {
  const { l, s: t, d, data } = m;
  const urls = (v: TransferView | "issue" | "supplies") =>
    supplyHref(d.tenantId, v);
  const next = upcoming(m)[0];
  const incoming =
    view === "transfers"
      ? visibleMoves(m).find((x) => x.canReceive)
      : undefined;
  const [review, reviewing] = useState(false);
  function button(
    title: string,
    click: () => void,
    icon: ComponentProps<typeof Icon>["icon"],
  ) {
    return (
      <button className={c.rowLink + " " + styles.row} onClick={click}>
        <Icon icon={icon} decorative size={20} />
        <span>{title}</span>
        <Icon icon={icon_chevron_right} decorative size={16} />
      </button>
    );
  }

  const [help, show] = useState<
    "fault" | "loans" | "info" | "drafts" | undefined
  >(() => (location.hash === "#drafts" ? "drafts" : undefined));
  const close = () => show(undefined);
  const draft = button(t.drafts, () => show("drafts"), icon_save);
  const eligible =
    help === "loans"
      ? upcoming(m).filter((loan) =>
          loanActions(d, loan).some((o) => o.kind === "REQUEST_EXTENSION"),
        )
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
        ? l.chooseLoan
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
        {help === "drafts" && <Drafts m={m} close={close} action={action} />}
        {help === "info" && <p>{l.contact}</p>}
        {help === "loans" && (
          <>
            <p>{eligible.length ? l.extensionHelp : l.noExtension}</p>
            {eligible.map((x) => (
              <button
                key={x.id}
                onClick={() => {
                  close();
                  m.open({ kind: "REQUEST_EXTENSION", loan: x });
                }}
              >
                {[
                  x.name,
                  x.number,
                  x.document,
                  x.project,
                  l.due + " " + formatDay(x.due, m.language),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </button>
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
          {button(
            l.return,
            () => m.open({ kind: "PREPARE" }),
            icon_arrow_left_right,
          )}
          {button(l.requestExtension, () => show("loans"), icon_clock)}
          {button(l.REPORT_FAULT, () => show("fault"), icon_wrench)}
          {button(
            l.lost,
            () => m.open({ kind: "REPORT_CASE", missing: true }),
            icon_triangle_alert,
          )}
          {button(t.movements, () => select("handover"), icon_history)}
        </Panel>
        <Panel title={l.related}>
          {button(l.extensionHistory, () => select("extensions"), icon_clock)}
          <RowLink
            icon={icon_file_text}
            title={l.myRequests}
            href={urls("supplies") + "#orders"}
          />
          {drafts}
          {button(l.help, () => show("info"), icon_info)}
          <RowLink icon={icon_house} title={l.back} href={d.home} />
        </Panel>
      </>
    );
  if (view === "transfers")
    return (
      <>
        <Panel title={l.inbox}>
          {review && incoming && (
            <Dialog title={incoming.document} close={() => reviewing(false)}>
              <h2>
                {incoming.document} · {incoming.material}
              </h2>
              <MoveInfo
                m={{
                  ...m,
                  open: (op) => {
                    reviewing(false);
                    m.open(op);
                  },
                }}
                x={incoming}
              />
              <button onClick={() => reviewing(false)}>{t.close}</button>
            </Dialog>
          )}
          {incoming ? (
            <>
              <Numbers
                items={[
                  [l.from, incoming.from],
                  [l.to, incoming.to],
                ]}
              />
              <button className={s.primary} onClick={() => reviewing(true)}>
                {l.review} · {amount(incoming.remaining, incoming.unit)} ·{" "}
                {incoming.document}
              </button>
            </>
          ) : (
            <p className={css.empty}>{t.noRows}</p>
          )}
        </Panel>
        <Panel title={l.quick}>
          {button(l.refresh, () => window.location.reload(), icon_refresh_cw)}
          {drafts}
          {button(l.moveHistory, () => select("history"), icon_history)}
          <RowLink
            icon={icon_shield_check}
            title={l.QUARANTINE}
            href={urls("quarantine")}
          />
        </Panel>
      </>
    );
  if (view === "quarantine")
    return (
      <>
        <Panel title={l.quick}>
          <RowLink
            title={l.restrictions}
            icon={icon_shield_check}
            href={urls("equipment") + "#inspections"}
          />
          {button(l.caseStatus, showCases, icon_clock)}
          {button(
            l.findDoc,
            () => {
              select("control");
              document
                .querySelector<HTMLInputElement>(
                  "[data-supply] input[type=search]",
                )
                ?.focus();
            },
            icon_search,
          )}
        </Panel>
        <Panel title={t.wh}>
          <RowLink
            icon={icon_arrow_left_right}
            title={l.receiving}
            href={urls("issue") + "#receive"}
          />
          <RowLink
            icon={icon_truck}
            title={supplyTitle(m.language, "transfers")}
            href={urls("transfers")}
          />
          {button(l.isolatedStock, () => select("stock"), icon_boxes)}
          {drafts}
        </Panel>
        <div className={styles.guide}>
          <Entry
            title={quarantineLabels[m.language].guide}
            icon={icon_clipboard_check}
          >
            <p>{quarantineLabels[m.language].steps}</p>
            {button(l.refresh, () => location.reload(), icon_refresh_cw)}
          </Entry>
        </div>
      </>
    );
  const ready = d.holds.find(
    (line) =>
      line.returnable &&
      line.holds.some(
        (hold) => hold.state === "ACTIVE" || hold.state === "PARTIAL_USED",
      ),
  );
  const eq = equipmentLabels[m.language];
  if (tab === "loans")
    return (
      <>
        <Panel title={eq.group}>
          {button(
            eq.person,
            () => viewFilter({ group: "holder" }),
            icon_clipboard_check,
          )}
          {button(
            eq.project,
            () => viewFilter({ group: "project" }),
            icon_house,
          )}
          {button(eq.overdue, () => viewFilter({ due: "expired" }), icon_clock)}
        </Panel>
        <Panel title={eq.moving}>
          {button(
            eq.incoming,
            () => viewFilter({ group: "incoming" }),
            icon_package,
          )}
          <RowLink
            icon={icon_clipboard_check}
            title={l.issue}
            href={urls("issue") + "#outgoing"}
          />
          {button(l.history, () => select("history"), icon_history)}
          {drafts}
        </Panel>
        <div className={styles.note}>
          <Icon icon={icon_info} decorative size={20} />
          <div>
            <strong>{l.deadline}</strong>
            <p>{eq.dueInfo}</p>
          </div>
        </div>
      </>
    );
  if (tab === "inspections")
    return (
      <>
        <Panel title={eq.condition}>
          {button(
            eq.restrictions,
            () => viewFilter({ state: "blocked" }),
            icon_shield_check,
          )}
          {button(
            eq.dates,
            () => viewFilter({ group: "inspectionDates" }),
            icon_clock,
          )}
          {button(
            eq.serviceFiles,
            () => viewFilter({ group: "serviceFiles" }),
            icon_file_text,
          )}
          <RowLink
            icon={icon_history}
            title={eq.acts}
            href={urls("quarantine") + "#history"}
          />
        </Panel>
        <div className={styles.note + " " + styles.warning}>
          <Icon icon={icon_triangle_alert} decorative size={20} />
          <div>
            <strong>{l.check}</strong>
            <p>{eq.safety}</p>
          </div>
        </div>
        <Panel title={l.quick}>
          <RowLink
            icon={icon_shield_check}
            title={l.QUARANTINE}
            href={urls("quarantine")}
          />
          {drafts}
        </Panel>
      </>
    );
  const check = data.equipment.find(
    (x) =>
      x.assetId &&
      x.kind !== "TRANSIT" &&
      (x.canInspect || x.blocked || x.inspectionOverdue),
  );
  return (
    <>
      <Panel title={l.tasks}>
        {ready && (
          <RowLink
            icon={icon_clipboard_check}
            title={[
              ready.name,
              ready.recipient,
              ready.individual ? eq.verifyKit : eq.outgoing,
            ].join(" · ")}
            href={urls("issue") + "#outgoing"}
          />
        )}
        {!ready && next && loanEntry(m, next)}
        {check &&
          button(
            check.name + " · " + l.check,
            () => select("inspections"),
            icon_clipboard_check,
          )}
        {!ready && !check && !next && <p className={css.empty}>{t.noRows}</p>}
      </Panel>
      <Panel title={l.quick}>
        <RowLink
          icon={icon_arrow_left_right}
          title={l.issue}
          href={urls("issue")}
        />
        <RowLink
          icon={icon_package}
          title={l.checkReturn}
          href={urls("equipment") + "#loans"}
        />
        {drafts}
        <RowLink
          icon={icon_chart_no_axes_combined}
          title={l.toolReport}
          href={d.reportsUrl + "&report=R06"}
        />
        {button(l.history, () => select("history"), icon_history)}
        <RowLink
          icon={icon_shield_check}
          title={l.QUARANTINE}
          href={urls("quarantine")}
        />
      </Panel>
    </>
  );
}

export function Desk(props: Props & { view: TransferView }) {
  const { view, d, language, done } = props;
  const tabs = tabsByView[view],
    crew = view === "tools";
  const { q, documentId, search, locate } = useDocumentSearch();
  const [tab, setTab] = useState<string>(tabs[0]),
    [show, toggle] = useState(false),
    [selection, refine] = useState<Selection>({}),
    [onlyAction, only] = useState(false),
    [editor, edit] = useState<"choose" | "fault" | "receipt" | null>(null);
  const small = useSyncExternalStore(
    subscribeWidth,
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false,
  );
  function reset(next: string) {
    setTab(next);
    search("");
    toggle(false);
    only(false);
    refine({});
  }
  function select(next: string) {
    if (location.hash !== "#" + next)
      window.history.pushState(null, "", "#" + next);
    reset(next);
  }
  useEffect(() => {
    function hash() {
      const key = location.hash.slice(1);
      reset(
        tabs.some((k) => key === k) ||
          key === "history" ||
          (view === "tools" && key === "extensions")
          ? key
          : tabs[0],
      );
      const id = new URLSearchParams(location.search).get("document");
      if (
        id &&
        d.shipping &&
        ((view === "tools" && key === "handover") ||
          (view === "transfers" && key === "moves"))
      ) {
        locate(id, d.shipping.movements.find((x) => x.id === id)?.document);
      } else if (id && d.role === "WH" && d.shipping) {
        // Resolve identifiers against the authorized register, never URL text.
        const data = d.shipping;
        const document =
          view === "quarantine"
            ? data.cases.find((x) => x.id === id)?.document
            : view === "transfers"
              ? data.movements.find((x) => x.id === id)?.document
              : view === "equipment" && key === "loans"
                ? data.loans.find((x) => x.id === id)?.document
                : view === "equipment" && key === "inspections"
                  ? data.equipment.find((x) => x.assetId === id)?.number
                  : undefined;
        if (document) search(document);
      }
    }
    hash();
    window.addEventListener("hashchange", hash);
    window.addEventListener("popstate", hash);
    return () => {
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("popstate", hash);
    };
  }, [tabs, view, d.role, d.shipping, locate, search]);
  const state = useTransferModel(props, q, "", onlyAction);
  if (!state) return null;
  const m = {
      ...state.m,
      selection,
      ...(documentId
        ? {
            data: {
              ...state.m.data,
              movements: state.m.data.movements.filter(
                (x) => x.id === documentId,
              ),
              transfers: [],
            },
          }
        : {}),
    },
    { form } = state,
    { l, s: t } = m,
    w = workLabels[language];
  const site = crew
    ? d.crews.length > 1
      ? w.allCrews
      : (d.crews[0] ?? d.name)
    : d.stock?.warehouses.length === 1
      ? d.stock.warehouses[0]?.name
      : t.allStores;
  const stamp = journalStamp(d.stamp, language);
  const history =
    tab === "history" && (view === "transfers" || view === "equipment");
  const extensions = crew && tab === "extensions";
  const title = extensions
    ? l.extensionHistory
    : history
      ? view === "transfers"
        ? l.moveHistory
        : l.toolHistory
      : supplyTitle(language, view);
  const eq = equipmentLabels[language];
  const label =
    view === "equipment" && tab === "loans"
      ? eq.outgoing
      : view === "equipment" && tab === "inspections"
        ? l.REPORT_FAULT
        : crew
          ? l.askTool
          : view === "transfers"
            ? l.PREPARE
            : view === "quarantine"
              ? l.isolate
              : l.register;
  function action() {
    if (view === "transfers") m.open({ kind: "PREPARE" });
    else if (view === "quarantine") m.open({ kind: "REPORT_CASE" });
    else if (view === "equipment" && tab === "loans")
      location.assign(supplyHref(d.tenantId, "issue") + "#outgoing");
    else if (view === "equipment" && tab === "inspections") edit("fault");
    else edit(crew ? "receipt" : "choose");
  }
  const bar = (
    <div className={css.tabs}>
      <Tabs
        compact
        value={tab}
        onChange={select}
        tabs={tabs.map((key) => ({ key, label: l[key] }))}
      />
    </div>
  );
  const [long, short] = searchByView[view];
  const nearest = upcoming(m)[0];
  const main = (
    <>
      {!crew && !history && bar}
      <div className={[c.search, css.filters].join(" ")}>
        <Search
          label={l[long]}
          value={q}
          placeholder={small ? l[short] : l[long]}
          onChange={search}
        />
        <Filters l={w} shown={show} toggle={() => toggle(!show)} />
      </div>
      {show ? (
        <DeskFilters
          m={m}
          view={view}
          tab={tab}
          change={refine}
          limit={() => only(!onlyAction)}
          reset={() => reset(tab)}
        />
      ) : (
        (onlyAction || Object.values(selection).some(Boolean)) && (
          <div className={s.actions}>
            <button onClick={() => reset(tab)}>{w.reset}</button>
          </div>
        )
      )}
      {view === "transfers" || tab === "handover" ? (
        <Movements m={m} tab={tab} />
      ) : view === "quarantine" ? (
        <Cases m={m} tab={tab} clear={() => reset(tab)} />
      ) : (
        <Equipment m={m} tab={tab} />
      )}
      {crew &&
        tab === "own" &&
        nearest &&
        !q &&
        !onlyAction &&
        !Object.values(selection).some(Boolean) && (
          <Panel title={l.nearest}>{loanEntry(m, nearest, true)}</Panel>
        )}
      {crew && tab === "history" && !selection.tracking && !selection.due && (
        <Movements m={m} tab={tab} />
      )}
    </>
  );
  const close = () => edit(null);
  const choices =
    editor === "choose" || editor === "fault"
      ? m.data.equipment.flatMap((x) =>
          toolActions(d, x).filter(
            (o) =>
              o.kind ===
              (editor === "choose" ? "REGISTER_ASSET" : "REPORT_FAULT"),
          ),
        )
      : [];
  return (
    <>
      {history || extensions ? (
        <button
          className={css.back + " " + s.link}
          onClick={() => select(tabs[0])}
        >
          ‹ {view === "transfers" ? l.backToJournal : l.backToList}
        </button>
      ) : (
        !crew && (
          <Link prefetch={false} className={css.back} href={d.home}>
            ‹ {l.back}
          </Link>
        )
      )}
      <Heading
        title={title}
        subtitle={[site, stamp].join(" · ")}
        action={
          !extensions && (
            <button data-transfer-cta="" className={s.primary} onClick={action}>
              {label}
            </button>
          )
        }
      />
      {crew && !extensions && bar}
      {columns(
        main,
        <Side
          m={m}
          view={view}
          select={select}
          tab={tab}
          viewFilter={(filter) => {
            reset(tab);
            refine(filter);
            document
              .querySelector("[data-supply] h1")
              ?.scrollIntoView({ block: "start" });
          }}
          action={view === "equipment" ? () => edit("receipt") : action}
          showCases={() => {
            select("control");
            refine({ subject: "cases" });
            toggle(true);
          }}
        />,
      )}
      {form}
      {(editor === "choose" || editor === "fault") && (
        <Dialog title={label} close={close}>
          <div className={css.editor} data-equipment-chooser={editor}>
            <div className={s.spread}>
              <h2>{label}</h2>
              <button onClick={close}>{t.close}</button>
            </div>
            {editor === "choose" && (
              <>
                <p>{eq.identify}</p>
                <button
                  className={s.primary}
                  data-equipment-receipt=""
                  onClick={() => edit("receipt")}
                >
                  {eq.external}
                </button>
                <button
                  data-equipment-group=""
                  onClick={() => {
                    close();
                    select("assets");
                    refine({ tracking: "grouped" });
                    toggle(true);
                  }}
                >
                  {l.grouped}
                </button>
                <h3>{l.REGISTER_ASSET}</h3>
              </>
            )}
            {!choices.length && <p>{l.none}</p>}
            {choices.map(
              (op) =>
                "tool" in op && (
                  <button
                    key={op.tool.assetId}
                    onClick={() => {
                      close();
                      m.open(op);
                    }}
                  >
                    {[op.tool.name, op.tool.number, op.tool.location]
                      .filter(Boolean)
                      .join(" · ")}
                  </button>
                ),
            )}
          </div>
        </Dialog>
      )}
      {editor === "receipt" && (
        <Dialog title={crew ? l.askTool : l.register} close={close}>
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
