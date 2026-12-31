import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_arrow_right,
  icon_chevron_right,
  icon_printer,
  icon_clipboard_list,
} from "@build-control/ui/icons";
import { auditSections, type AuditEvent } from "@build-control/contracts/audit";
import { Top, Hint, Avatar, Row } from "../access/parts";
import { overviewTime } from "../reports/model";
import { DateField } from "../date-field";
import { copy, name, textFor } from "./document-labels";
import {
  type Context,
  type Query,
  period,
  conditions,
  join,
  value,
  subject,
  sourceUrl,
  dayAt,
} from "./model";
import type { Delivery } from "./document-panel";
import s from "../access/panel.module.css";
import a from "./documents.module.css";

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className={a.facts}>
      {rows.map(([key, v]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Filters({ ctx }: { ctx: Context }) {
  const {
    lang,
    data,
    view: { query: q, screen },
    go,
    back,
  } = ctx;
  const l = copy[lang],
    justDates = screen === "period";
  const [d, update] = useState<Query>({ ...q, page: 1 });
  const today = dayAt(data.asOf);
  const invalid = !!(d.from && d.through && d.from > d.through);
  const select = (
    title: string,
    field:
      | "role"
      | "projectId"
      | "section"
      | "actorId"
      | "targetId"
      | "action"
      | "brigadeId"
      | "outcome",
    options: { id: string; name: string }[],
  ) => (
    <label>
      {title}
      <select
        data-filter={field}
        value={d[field] ?? ""}
        onChange={(e) => update({ ...d, [field]: e.target.value || undefined })}
      >
        <option value="">{l.any}</option>
        {options.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
    </label>
  );
  const codes = (items: string[]) =>
    items.map((id) => ({ id, name: textFor(lang, id) }));
  const apply = (
    <>
      <button data-primary="" disabled={invalid} type="submit">
        {l.apply}
      </button>
      <button
        type="button"
        className={s.link}
        onClick={() =>
          go(
            justDates
              ? { ...q, from: undefined, through: undefined, page: 1 }
              : {},
            "log",
            true,
          )
        }
      >
        {justDates ? l.whole : l.reset}
      </button>
    </>
  );
  return (
    <>
      <Top
        title={justDates ? l.period : l.filters}
        subtitle={justDates ? l.sub : l.filterHint}
        back={l.title}
        go={back}
      />
      <form
        className={s.split}
        data-filter-form=""
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) go(d, "log", true);
        }}
      >
        <section>
          {!justDates && (
            <>
              <h2>{l.area}</h2>
              {select(l.project, "projectId", data.projects)}
              {select(
                l.section,
                "section",
                auditSections.map((id) => ({ id, name: name(lang, id) })),
              )}
              <label>
                {l.doc}
                <input
                  type="search"
                  maxLength={120}
                  value={d.search ?? ""}
                  onChange={(e) =>
                    update({ ...d, search: e.target.value || undefined })
                  }
                />
              </label>
            </>
          )}
          <h2>{l.period}</h2>
          {justDates && (
            <div className={s.pair}>
              <button
                type="button"
                onClick={() => update({ ...d, from: today, through: today })}
              >
                {l.today}
              </button>
              <button
                type="button"
                onClick={() =>
                  update({ ...d, from: dayAt(data.asOf, -6), through: today })
                }
              >
                {l.week}
              </button>
            </div>
          )}
          <div className={s.fields}>
            <label>
              {l.from}
              <DateField
                name="from"
                value={d.from}
                onValue={(from) => update({ ...d, from: from || undefined })}
              />
            </label>
            <label>
              {l.through}
              <DateField
                name="through"
                value={d.through}
                onValue={(through) =>
                  update({ ...d, through: through || undefined })
                }
              />
            </label>
          </div>
          {invalid && <p role="alert">{l.dates}</p>}
        </section>
        <section>
          {!justDates && (
            <>
              <h2>{l.participants}</h2>
              <div className={s.pair}>
                {select(
                  l.role,
                  "role",
                  (["DIR", "ENG", "BRG", "WH"] as const).map((id) => ({
                    id,
                    name: name(lang, id),
                  })),
                )}
                {select(l.who, "actorId", data.actors)}
              </div>
              {select(l.target, "targetId", data.targets)}
              {select(l.crew, "brigadeId", data.brigades)}
              <div className={s.pair}>
                {select(l.action, "action", codes(data.actions))}
                {select(l.outcome, "outcome", codes(data.outcomes))}
              </div>
              <label className={s.checkbox}>
                <input
                  type="checkbox"
                  checked={!!d.deviations}
                  onChange={(e) =>
                    update({ ...d, deviations: e.target.checked })
                  }
                />
                {l.deviations}
              </label>
            </>
          )}
          {apply}
        </section>
      </form>
    </>
  );
}
export function Details({
  ctx,
  event: e,
}: {
  ctx: Context;
  event: AuditEvent;
}) {
  const { lang, data, tenant, go, back } = ctx,
    l = copy[lang];
  const intro = join(
    e.document ?? subject(lang, e),
    e.project?.name ?? e.brigade?.name ?? name(lang, e.section),
  );
  const outcome = textFor(lang, e.outcome);
  const changes = e.before !== null || e.after !== null;
  const basis: [string, ReactNode][] = [[l.reason, e.reason || l.noReason]];
  if (e.target) basis.push([l.target, e.target.name]);
  if (e.brigade) basis.push([l.crew, e.brigade.name]);
  basis.push([
    l.by,
    <button
      key="actor"
      className={s.link}
      onClick={() => go({ actorId: e.actor.id, asOf: data.asOf })}
    >
      {e.actor.name}
      <Icon decorative icon={icon_chevron_right} />
    </button>,
  ]);
  return (
    <>
      <Top
        title={textFor(lang, e.action)}
        subtitle={intro}
        back={l.back}
        go={back}
      />
      <div className={s.split} data-detail="">
        <section>
          <div className={a.author}>
            <Avatar name={e.actor.name} />
            <span>
              <b>{join(e.actor.name, name(lang, e.role))}</b>
              <small>{join(overviewTime(e.time, lang), l.city)}</small>
            </span>
          </div>
          <h2>{l.change}</h2>
          {changes && (
            <div className={a.change}>
              <span>
                <small>{l.before}</small>
                <b>{value(lang, e.before)}</b>
              </span>
              <Icon decorative icon={icon_arrow_right} />
              <span>
                <small>{l.after}</small>
                <b>{value(lang, e.after)}</b>
              </span>
            </div>
          )}
          {e.counts.map((line, i) => (
            <div className={s.card} key={i}>
              <b>{line.name}</b>
              <div className={s.fields}>
                <span>
                  <small>{l.expected}</small>
                  {line.expected}
                </span>
                <span>
                  <small>{l.actual}</small>
                  {line.actual ?? "—"}
                </span>
              </div>
            </div>
          ))}
          <Hint title={outcome}>
            {join(
              textFor(lang, e.action),
              e.target?.name ?? e.document ?? subject(lang, e),
            )}
          </Hint>
          <h2>{l.basis}</h2>
          <Facts rows={basis} />
        </section>
        <section>
          <h2>{l.links}</h2>
          <div className={a.block}>
            <Link
              prefetch={false}
              className={a.source}
              href={sourceUrl(e, tenant)}
            >
              <span>
                <b>
                  {e.section === "SETTINGS"
                    ? l.accessLog
                    : name(lang, e.section)}
                </b>
                <small>{intro || l.open}</small>
              </span>
              <Icon decorative icon={icon_chevron_right} />
            </Link>
            {e.project && (
              <Row
                title={e.project.name}
                detail={l.all}
                go={() => go({ projectId: e.project?.id, asOf: data.asOf })}
              />
            )}
            {e.target && (
              <Row
                title={e.target.name}
                detail={l.target}
                go={() => go({ targetId: e.target?.id, asOf: data.asOf })}
              />
            )}
          </div>
          <button
            data-history=""
            onClick={() => go({ historyOf: e.id, asOf: data.asOf })}
          >
            {l.history}
          </button>
          <details className={a.help}>
            <summary>{l.help}</summary>
            <p>{l.readOnly}</p>
          </details>
        </section>
      </div>
      <footer className={a.foot}>
        <div>
          <b>
            {join(
              l.record + " " + e.id,
              name(lang, e.section),
              l.version + " " + e.version,
            )}
          </b>
          <small>{join(l.source, e.sourceId)}</small>
        </div>
        <span>{join(data.organization, l.operation + " " + e.operation)}</span>
      </footer>
    </>
  );
}
export function ExportView({
  ctx,
  download,
  status,
}: {
  ctx: Context;
  download: (format: "EXCEL" | "PDF") => void;
  status: Delivery | undefined;
}) {
  const {
      lang,
      view: { query: q },
      data,
      back,
      refresh,
    } = ctx,
    l = copy[lang];
  return (
    <>
      <Top
        title={l.exportTitle}
        subtitle={l.exportSub}
        back={l.back}
        go={back}
      />
      <div className={s.split} data-export-view="">
        <section>
          <h2>{l.include}</h2>
          <Facts
            rows={[
              [l.scope, conditions(ctx) || (q.historyOf ? l.history : l.all)],
              [l.period, period(lang, q)],
              [l.entries, data.total],
              [l.stamp, join(overviewTime(data.asOf, lang), l.city)],
            ]}
          />
          <Hint title={l.privacy}>{l.privacyHint}</Hint>
        </section>
        <section>
          <h2>{l.format}</h2>
          <fieldset
            className={a.block}
            disabled={status === "busy" || status === "stale"}
            aria-label={l.format}
          >
            <Row
              icon={icon_clipboard_list}
              title={l.excel}
              detail={l.excelHint}
              go={() => download("EXCEL")}
            />
            <Row
              icon={icon_printer}
              title={l.pdf}
              detail={l.pdfHint}
              go={() => download("PDF")}
            />
          </fieldset>
          {status && (
            <p
              role={
                status === "failed" || status === "stale" ? "alert" : "status"
              }
            >
              {l[status]}
            </p>
          )}
          {status === "stale" && <button onClick={refresh}>{l.refresh}</button>}
          <button onClick={back}>{l.goBack}</button>
        </section>
      </div>
    </>
  );
}
