import { useState } from "react";
import {
  auditSection,
  auditKind,
  role,
  type AuditRequest,
} from "@build-control/contracts/access";
import { Icon } from "@build-control/ui";
import { icon_search } from "@build-control/ui/icons";
import { DateField, displayDate } from "../date-field";
import { Top } from "../access/parts";
import type { Labels } from "./labels";
import s from "../access/panel.module.css";
import a from "./audit.module.css";
export type Filters = Pick<
  AuditRequest,
  | "site"
  | "crew"
  | "kind"
  | "role"
  | "section"
  | "from"
  | "to"
  | "oldest"
  | "person"
  | "subject"
  | "query"
  | "deviations"
>;
type Props = { l: Labels; f: Filters; apply: (v: Filters) => void };
export function summary(f: Filters, l: Labels) {
  return [
    f.section && l.sections[f.section],
    f.deviations && l.deviations,
    f.query,
    f.site,
    f.crew,
    f.kind && l.kinds[f.kind],
    f.role && l[f.role],
    f.person && (f.subject ? l.subject : l.who) + " · " + f.person,
    f.from && l.start + " " + displayDate(f.from),
    f.to && l.end + " " + displayDate(f.to),
    f.oldest && l.oldFirst,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function Tools({
  l,
  f,
  apply,
  show,
}: { show: (mode: "period" | "filters") => void } & Props) {
  const active = summary({ ...f, deviations: false }, l);
  return (
    <>
      <form
        role="search"
        aria-label={l.list}
        className={a.tools}
        onSubmit={(e) => {
          e.preventDefault();
          apply({
            ...f,
            query: String(
              new FormData(e.currentTarget).get("query") ?? "",
            ).trim(),
          });
        }}
      >
        <div className={s.search}>
          <button className={a.find} aria-label={l.find}>
            <Icon decorative icon={icon_search} />
          </button>
          <input
            aria-label={l.find}
            type="search"
            name="query"
            placeholder={l.compact}
            maxLength={160}
            defaultValue={f.query}
          />
        </div>
        <button type="button" data-period="" onClick={() => show("period")}>
          {f.from || f.to ? l.period + " •" : l.anyTime}
          <span aria-hidden>▾</span>
        </button>
        <button type="button" data-filter="" onClick={() => show("filters")}>
          {l.filters}
          {active ? " •" : ""}
          <span aria-hidden>▾</span>
        </button>
      </form>
      {active && (
        <div className={s.result}>
          <b>{active}</b>
          <button
            className={s.link}
            onClick={() => apply({ deviations: f.deviations })}
          >
            {l.reset}
          </button>
        </div>
      )}
    </>
  );
}
export function FilterForm({
  f,
  l,
  apply,
  period,
  back,
}: Props & { period: boolean; back: () => void }) {
  const [invalid, setInvalid] = useState(false);
  return (
    <>
      <Top
        title={period ? l.period : l.filters}
        subtitle={l.zone}
        back={l.back}
        go={back}
      />
      <form
        className={s.card}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const text = (key: string) =>
            String(data.get(key) ?? "").trim() || undefined;
          const from = text("from"),
            to = text("to");
          if (from && to && from > to) {
            setInvalid(true);
            return;
          }
          apply({
            ...f,
            from,
            to,
            ...(period
              ? {}
              : {
                  site: text("site"),
                  crew: text("crew"),
                  kind: auditKind.safeParse(text("kind")).data,
                  query: text("query"),
                  role: role.safeParse(text("role")).data,
                  section: auditSection.safeParse(text("section")).data,
                  person: text("person"),
                  subject: text("participation") === "subject",
                  oldest: text("order") === "old",
                }),
          });
        }}
      >
        <div className={s.fields}>
          <label>
            {l.start}
            <DateField name="from" defaultValue={f.from} />
          </label>
          <label>
            {l.end}
            <DateField name="to" defaultValue={f.to} />
          </label>
        </div>
        {!period && (
          <div className={s.fields}>
            <label>
              {l.project}
              <input name="site" defaultValue={f.site} maxLength={160} />
            </label>
            <label>
              {l.crew}
              <input name="crew" defaultValue={f.crew} maxLength={160} />
            </label>
            <label>
              {l.find}
              <input name="query" defaultValue={f.query} maxLength={160} />
            </label>
            <label>
              {l.what}
              <select name="kind" defaultValue={f.kind}>
                <option value="">{l.any}</option>
                {auditKind.options.map((k) => (
                  <option key={k} value={k}>
                    {l.kinds[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l.section}
              <select name="section" defaultValue={f.section}>
                <option value="">{l.any}</option>
                {auditSection.options.map((x) => (
                  <option key={x} value={x}>
                    {l.sections[x]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l.role}
              <select name="role" defaultValue={f.role}>
                <option value="">{l.any}</option>
                {role.options.map((x) => (
                  <option value={x} key={x}>
                    {l[x]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l.person}
              <input name="person" maxLength={120} defaultValue={f.person} />
            </label>
            <label>
              {l.participation}
              <select
                name="participation"
                defaultValue={f.subject ? "subject" : "actor"}
              >
                <option value="actor">{l.who}</option>
                <option value="subject">{l.subject}</option>
              </select>
            </label>
            <label>
              {l.order}
              <select name="order" defaultValue={f.oldest ? "old" : "new"}>
                <option value="new">{l.newFirst}</option>
                <option value="old">{l.oldFirst}</option>
              </select>
            </label>
          </div>
        )}
        {invalid && <p role="alert">{l.wrong}</p>}
        <div className={s.pair}>
          <button data-primary="" type="submit">
            {l.apply}
          </button>
          <button
            type="button"
            onClick={() =>
              apply(
                period
                  ? { ...f, from: undefined, to: undefined }
                  : { deviations: f.deviations },
              )
            }
          >
            {l.reset}
          </button>
        </div>
      </form>
    </>
  );
}
