import type {
  AuditEvent,
  AuditResponse,
} from "@build-control/contracts/access";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_building_2,
  icon_clipboard_list,
  icon_users,
  icon_warehouse,
  icon_settings,
  icon_chart_column,
  icon_circle_check,
  icon_chevron_right,
} from "@build-control/ui/icons";
import { settingsLabels } from "../access/labels";
import type { AccessLabels } from "@build-control/i18n/messages";
import { Top, Hint, PolicySummary } from "../access/parts";
import type { Labels } from "./labels";
import s from "../access/panel.module.css";
import a from "./audit.module.css";

type Section = AuditEvent["section"];
export function sectionHref(section: Section, tenant: string, e?: AuditEvent) {
  const suffix = "?tenant=" + encodeURIComponent(tenant);
  switch (section) {
    case "settings":
      return (
        "/access?view=history&tenant=" +
        tenant +
        (e?.target ? "#member-" + e.target : "")
      );
    case "projects":
      return "/projects" + suffix + (e?.project ? "&project=" + e.project : "");
    case "work":
      return "/projects" + suffix + (e?.project ? "&project=" + e.project : "");
    case "crews":
      return "/brigades" + suffix + (e?.project ? "&project=" + e.project : "");
    case "approvals":
      return (
        "/requests" +
        suffix +
        (e
          ? "&source=" +
            (e.action === "REPORT_CASE" ? e.factId : e.scopeId) +
            "&group=" +
            (e.operation.startsWith("stock.") ? "EXCEPTION" : "REQUEST")
          : "")
      );
    case "reports":
      return (
        "/reports" +
        suffix +
        (e?.name && /^R0[1-6]$/.test(e.name) ? "&report=" + e.name : "")
      );
    case "storage": {
      if (e?.operation.startsWith("catalog.")) return "/catalog" + suffix;
      if (e?.action.includes("COUNT") || e?.action.includes("ZONE"))
        return "/storage" + suffix + "&source=" + e.scopeId + "&group=COUNT";
      if (e?.operation.startsWith("custody."))
        return (
          "/requests" +
          suffix +
          "&source=" +
          (e.action === "PREPARE" ? e.factId : e.scopeId) +
          "&group=TRANSIT"
        );
      return "/storage" + suffix + "&view=warehouse";
    }
  }
}
const icons = {
  projects: icon_building_2,
  work: icon_clipboard_list,
  crews: icon_users,
  approvals: icon_circle_check,
  storage: icon_warehouse,
  reports: icon_chart_column,
  settings: icon_settings,
};
const arrow = <Icon decorative icon={icon_chevron_right} size={16} />;
export function Areas({
  l,
  data,
  choose,
}: {
  l: Labels;
  data: AuditResponse;
  choose: (section: Section) => void;
}) {
  function column(title: string, items: Section[]) {
    return (
      <section>
        <h2>{title}</h2>
        <div className={s.box}>
          {items.map((section) => (
            <button
              className={s.row}
              key={section}
              data-area={section}
              onClick={() => choose(section)}
            >
              <span data-section-icon="" className={s.square}>
                <Icon icon={icons[section]} decorative size={20} />
              </span>
              <span className={s.grow}>
                <b>{l.sections[section]}</b>
                <small>{l.hints[section]}</small>
              </span>
              <span className={s.badge}>
                {data.sections.find((i) => i.section === section)?.total ?? 0}
              </span>
              {arrow}
            </button>
          ))}
        </div>
      </section>
    );
  }
  return (
    <div className={s.split}>
      {column(l.construction, ["projects", "work", "crews", "storage"])}
      {column(l.control, ["approvals", "reports", "settings"])}
    </div>
  );
}
function Badge({ e, l }: { e: AuditEvent; l: Labels }) {
  return (
    <span
      className={s.badge}
      data-tone={
        e.deviation ? "unassigned" : e.action === "REVOKE" ? "" : "live"
      }
    >
      {l.status(e)}
    </span>
  );
}
export function Events({
  events,
  l,
  open,
  chain = false,
}: {
  events: AuditEvent[];
  l: Labels;
  open: (id: string) => void;
  chain?: boolean;
}) {
  return (
    <div className={s.box}>
      {!chain && (
        <div aria-hidden className={a.columns}>
          {[l.when, l.what, l.where, l.who, l.result].map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
      )}
      <ol>
        {events.map((e) => (
          <li key={e.id}>
            <button
              className={chain ? s.row : a.event}
              data-entry={e.id}
              onClick={() => open(e.id)}
            >
              <span className={a.time}>
                <b>{l.time(e.occurredAt)}</b>
                <small>{l.date(e.occurredAt)}</small>
              </span>
              <span className={s.grow}>
                <b>{l.title(e)}</b>
                <small>
                  {e.subject ?? l.sections[e.section]} · № {e.id.slice(0, 8)}
                </small>
                {chain && (
                  <small>
                    {e.actor} · {l[e.actorRole]}
                  </small>
                )}
              </span>
              {!chain && (
                <>
                  <span className={a.place}>
                    <b>{e.name ?? l.sections[e.section]}</b>
                    <small>{e.document ?? "№ " + e.factId.slice(0, 8)}</small>
                  </span>
                  <span className={a.author}>
                    <span className={s.avatar} aria-hidden>
                      {e.actor
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((x) => x.charAt(0))
                        .join("")
                        .toUpperCase()}
                    </span>
                    <span>
                      <b>{e.actor}</b>
                      <small>{l[e.actorRole]}</small>
                    </span>
                  </span>
                </>
              )}
              <Badge e={e} l={l} />
              {arrow}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
export function Details({
  assignment,
  language,
  labels,
  comparisons,
  e,
  l,
  tenant,
  back,
  chain,
}: {
  e: AuditEvent;
  l: Labels;
  tenant: string;
  back: () => void;
  chain: () => void;
  labels: AccessLabels;
  language: "ru" | "ky";
  assignment: AuditResponse["assignment"];
  comparisons: NonNullable<AuditResponse["comparisons"]>;
}) {
  const policyLabels = { ...labels, ...settingsLabels[language] };
  const transit =
    e.operation.startsWith("transfer.") &&
    ["GOOD", "DAMAGED", "LOSS"].includes(e.action);
  const value = (v: string | null) =>
    e.section !== "settings"
      ? v
      : v === "true"
        ? l.yes
        : v === "false"
          ? l.no
          : v;
  function pair(k: string, v: string | null) {
    return v ? (
      <div className={a.pair}>
        <small>{k}</small>
        <b>{v}</b>
      </div>
    ) : null;
  }
  return (
    <>
      <Top
        title={l.title(e)}
        subtitle={l.sections[e.section] + " · № " + e.id.slice(0, 8)}
        back={l.back}
        go={back}
      />
      <div className={s.split} data-detail="">
        <section>
          <div className={s.box + " " + a.authorCard}>
            <span className={s.avatar} aria-hidden>
              {e.actor
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((word) => word.charAt(0))
                .join("")
                .toUpperCase()}
            </span>
            <div>
              <b>
                {e.actor} · {l[e.actorRole]}
              </b>
              <small>
                {l.date(e.occurredAt)} · {l.time(e.occurredAt)} · {l.zone}
              </small>
            </div>
          </div>
          <h2>{transit ? l.inTransit : l.change}</h2>
          {(e.before || e.after) && (
            <div className={s.box + " " + a.delta}>
              <span>
                <small>{l.before}</small>
                <b>{value(e.before) ?? "—"}</b>
              </span>
              {arrow}
              <span>
                <small>{l.after}</small>
                <b>{value(e.after) ?? "—"}</b>
              </span>
            </div>
          )}
          {assignment &&
            (assignment.previous.length > 0 ||
              assignment.current.length > 0) && (
              <details data-policies="" className={s.card}>
                <summary>
                  {l.policyTitle} · {l[assignment.role]}
                </summary>
                {(["previous", "current"] as const).map((key) => (
                  <div key={key}>
                    <h3>{key === "previous" ? l.before : l.after}</h3>
                    {assignment[key].length ? (
                      assignment[key].map((p, index) => (
                        <PolicySummary
                          key={index}
                          p={p}
                          l={policyLabels}
                          language={language}
                        />
                      ))
                    ) : (
                      <small>{l.empty}</small>
                    )}
                  </div>
                ))}
              </details>
            )}
          {comparisons.map((row, i) => (
            <div className={s.box} key={i}>
              {pair(l.material, row.name)}
              {pair(l.expected, row.before)}
              {pair(l.actual, row.after)}
            </div>
          ))}
          <div className={s.box}>
            {pair(
              l.subject,
              e.subject && assignment
                ? e.subject + " · " + l[assignment.role]
                : e.subject,
            )}
            {pair(l.where, [e.name, e.document].filter(Boolean).join(" · "))}

            {pair(l.result, l.status(e))}
            {pair(l.reason, e.reason)}
          </div>
          <button data-primary="" data-chain="" onClick={chain}>
            {l.chain}
          </button>
        </section>
        <section>
          <h2>{l.doc}</h2>
          <Link
            prefetch={false}
            className={s.row}
            href={sectionHref(e.section, tenant, e)}
          >
            {l.source} · {l.sections[e.section]}
            {arrow}
          </Link>
          <Hint>{l.readOnly}</Hint>
        </section>
      </div>
      <details className={s.card}>
        <summary>{l.record}</summary>
        {pair(l.number, e.id)}
        {pair(l.section, l.sections[e.section])}
        {pair(l.version, String(e.version))}
        {pair(l.tenant, tenant)}
        {pair(l.scope, e.scopeId)}
        {pair(l.doc, e.factId)}
        {pair(l.code, e.operation)}
      </details>
    </>
  );
}
