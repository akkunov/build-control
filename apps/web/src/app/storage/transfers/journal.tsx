import { supplyTitle } from "../../../widgets/shell/supply-routes";
import { SearchBar } from "../supply/search";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_chevron_right,
  icon_settings,
  icon_truck,
} from "@build-control/ui/icons";
import { Heading, columns, Panel } from "../../brigades/index/panels";
import { Search, Picker, Filters } from "../../work/controls";
import { matches, workLabels } from "../../work/labels";
import { Records, Entry, type Screen } from "../supply/lists";
import { amount, positive } from "../supply/use-supply";
import { Journal } from "../supply/warehouse";
import { Cases, Movements, Equipment } from "./records";
import { Register } from "./register";
import type { Model } from "./model";
import s from "../../work/work.module.css";
import c from "../../brigades/index/lists.module.css";
import j from "./journal.module.css";

export type JournalProps = {
  bar: ReactNode;
  source: Screen;
  sites: Map<string, string>;
  initial: "assets" | "moves" | "loans";
};
type Tab =
  | "moves"
  | "disputes"
  | "assets"
  | "loans"
  | "extensions"
  | "inspections"
  | "documents"
  | "transfer";
function Deliveries({ m }: { m: Model }) {
  const { data, l, s: t } = m;
  const rows = data.transfers.filter(
    (x) =>
      matches(
        m.q,
        x.document,
        x.material,
        x.project,
        x.recipient,
        ...x.events.map((e) => e.document),
      ) && matches(m.filter, x.project),
  );
  function group(pending: boolean) {
    return (
      <Records
        l={t}
        title={pending ? l.travel : l.arrived}
        rows={rows
          .filter((x) => positive(x.remaining) === pending)
          .map((x) => (
            <Entry
              icon={icon_truck}
              key={x.id}
              title={x.material + " · " + amount(x.shipped, x.unit)}
              sub={[x.document, x.project, x.recipient].join(" · ")}
              value={
                pending
                  ? l.travel
                  : positive(x.damaged)
                    ? l.damaged
                    : positive(x.lost)
                      ? l.SHORTAGE
                      : l.arrived
              }
              tone={
                pending
                  ? "blue"
                  : positive(x.damaged) || positive(x.lost)
                    ? "warn"
                    : "ok"
              }
            >
              <p>
                {l.accepted} · {amount(x.received, x.unit)} · {l.damaged} ·{" "}
                {amount(x.damaged, x.unit)} · {t.left} ·{" "}
                {amount(x.remaining, x.unit)}
              </p>
              {x.events.map((e, i) => (
                <small key={i}>
                  {e.document} · {amount(e.quantity, x.unit)} · {e.reason}
                </small>
              ))}
            </Entry>
          ))}
      />
    );
  }
  return (
    <>
      {group(true)}
      {group(false)}
      <Movements m={m} tab="moves" />
    </>
  );
}
export function RoleJournal({
  m,
  search,
  choose,
  limit,
  bar,
  source,
  sites,
  initial,
}: JournalProps & {
  m: Model;
  search: (x: string) => void;
  choose: (x: string) => void;
  limit: (x: boolean) => void;
}) {
  const { d, l, language, s: t } = m,
    w = workLabels[language],
    dir = d.role === "DIR";
  const [tab, set] = useState<Tab>(initial),
    [filter, refine] = useState(""),
    [show, toggle] = useState(false);
  const reviews = dir
    ? 0
    : m.data.loans.filter((loan) => loan.requests.some((r) => r.canDecide))
        .length;
  const assets = tab === "assets",
    table = assets || tab === "moves";
  const stamp = new Intl.DateTimeFormat(language + "-KG", {
    dateStyle: "long",
    timeZone: "Asia/Bishkek",
  }).format(d.stamp);
  const site = (
    <Picker
      value={m.filter}
      items={sites}
      onChange={choose}
      label={t.allSites}
    />
  );
  function select(value: Tab) {
    set(value);
    if (value === "extensions") {
      search("");
      choose("");
    }
    refine("");
    limit(false);
    toggle(false);
  }
  function option(value: Tab, title: string) {
    return (
      <button
        key={value}
        className={dir ? undefined : c.rowLink}
        aria-pressed={tab === value}
        data-journal-tab={value}
        onClick={() => select(value)}
      >
        {title}
        {!dir && <Icon icon={icon_chevron_right} decorative size={16} />}
      </button>
    );
  }
  const pick: [string, string][] = assets
    ? [
        ["blocked", l.blocked],
        ["loan", l.atCrew],
        ["expired", l.expired],
      ]
    : [
        ["travel", l.travel],
        ["accepted", l.arrived],
        ["pending", l.waiting],
      ];
  const filters = (
    <>
      <div className={dir ? j.filters : [c.search, j.lookup].join(" ")}>
        {dir ? (
          <Search
            value={m.q}
            label={assets ? l.toolQuery : l.moveQuery}
            onChange={search}
          />
        ) : (
          <SearchBar
            view="materials"
            l={t}
            q={m.q}
            search={search}
            directorStock={false}
          />
        )}
        {dir && (
          <>
            {site}
            {table ? (
              <Picker
                value={filter}
                onChange={refine}
                items={pick}
                label={assets ? l.allTools : l.allMoves}
              />
            ) : (
              <button
                aria-pressed={m.onlyAction}
                onClick={() => limit(!m.onlyAction)}
              >
                {l.pending}
              </button>
            )}
          </>
        )}
        <Filters l={w} shown={show} toggle={() => toggle(!show)} />
      </div>
      {(show || m.onlyAction || (!dir && m.filter)) && (
        <div className={s.actions}>
          {!dir && site}
          {table && (
            <button
              aria-pressed={m.onlyAction}
              onClick={() => {
                if (!dir && tab === "moves") set("transfer");
                limit(!m.onlyAction);
              }}
            >
              {l.pending}
            </button>
          )}
          <button
            onClick={() => {
              choose("");
              search("");
              select(initial);
            }}
          >
            {w.reset}
          </button>
        </div>
      )}
    </>
  );
  const content =
    tab === "disputes" ? (
      <Cases m={m} tab={tab} />
    ) : tab === "documents" ? (
      <Journal m={{ ...source, q: m.q, filter: m.filter }} />
    ) : dir && table ? (
      <Register m={m} assets={assets} filter={filter} />
    ) : tab === "moves" ? (
      <Deliveries m={m} />
    ) : tab === "transfer" ? (
      <Movements m={m} tab="moves" />
    ) : (
      <Equipment m={m} tab={tab} />
    );
  const links = (
    <>
      {option("assets", t.tools)}
      {option("loans", l.loans)}
      {option("inspections", l.inspections)}
      {option("disputes", l.disputes)}
    </>
  );
  return (
    <>
      <Heading
        title={dir ? supplyTitle(language, "warehouse") : l.journal}
        subtitle={dir ? "" : t.mySites + " · " + stamp}
        action={
          dir ? (
            <div className={s.actions}>
              <Link
                href={"/storage" + d.query}
                prefetch={false}
                className={s.action}
              >
                <Icon icon={icon_settings} decorative size={16} />
                {t.management}
              </Link>
              <button
                className={s.primary}
                data-journal-action={initial}
                onClick={() =>
                  select(initial === "moves" ? "disputes" : "inspections")
                }
              >
                {initial === "moves" ? l.decide : l.checkTools}
              </button>
            </div>
          ) : null
        }
      />
      {bar}
      {dir ? (
        <div className={j.list} data-journal={tab}>
          {filters}
          {content}
          <div className={s.actions}>
            {option("moves", l.journal)}
            {links}
            {option("documents", l.journalDocs)}
          </div>
        </div>
      ) : (
        columns(
          <>
            {filters}
            <div className={c.list} data-journal={tab}>
              {content}
            </div>
          </>,
          <>
            <Panel title={l.plan}>
              {option("moves", t.deliveries)}
              {option("transfer", l.transferReturn)}
            </Panel>
            <Panel title={l.inspect}>
              {reviews > 0 &&
                option("extensions", l.extensionHistory + " · " + reviews)}
              <button
                className={c.rowLink}
                onClick={() => source.select("overview")}
              >
                {l.teamStock}
                <Icon icon={icon_chevron_right} decorative size={16} />
              </button>
              {links}
            </Panel>
          </>,
        )
      )}
    </>
  );
}
