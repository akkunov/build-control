import { useState } from "react";
import type { DeliveryState } from "./delivery";
import { Icon } from "@build-control/ui";
import {
  icon_chevron_right,
  icon_file_text,
  icon_file_spreadsheet,
} from "@build-control/ui/icons";
import { DateField, displayDate } from "../date-field";
import { Heading, Panel, columns } from "../brigades/index/panels";
import { join } from "../work/labels";
import {
  codes,
  movements,
  period,
  amount,
  metric,
  positive,
  type ListState,
  type Row,
  type Format,
} from "./model";
import { Back, Facts, Note, Action, type Props } from "./catalog";
import s from "../work/work.module.css";
import list from "../brigades/index/lists.module.css";
import c from "./reports.module.css";
import { reportTime } from "./measures";

export function Filters({ m, a }: Props) {
  const { l, w, page, projects, query } = m;
  const [form, set] = useState<typeof query>({ ...query, asOf: undefined });
  const { report, projectId, warehouseId, from, through } = form;
  const [version, reset] = useState(0);
  const warehouses = new Map<string, string>(),
    places = new Map<string, string>();
  for (const x of page.locations) {
    if (projectId && x.projectId !== projectId) continue;
    warehouses.set(x.warehouseId, x.warehouse);
    if (!warehouseId || x.warehouseId === warehouseId)
      places.set(x.id, join(warehouseId ? undefined : x.warehouse, x.name));
  }
  const invalid = !!from && !!through && from > through;
  const throughTime = reportTime(form.throughTime);
  function select(
    key: "projectId" | "warehouseId" | "locationId" | "materialId",
    label: string,
    items: Map<string, string>,
    all = l.anyPlace,
  ) {
    return (
      <label>
        {label}
        <select
          name={key}
          value={form[key] ?? ""}
          onChange={(e) => {
            const value = e.target.value || undefined;
            set({
              ...form,
              [key]: value,
              ...(key === "projectId"
                ? { warehouseId: undefined, locationId: undefined }
                : key === "warehouseId"
                  ? { locationId: undefined }
                  : {}),
            });
          }}
        >
          <option value="">{all}</option>
          {Array.from(items, ([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <>
      <Back title={l.back} run={a.back} />
      <Heading
        title={l.reportFilters}
        subtitle={join(report, l[report])}
        action={null}
      />
      {columns(
        <form
          className={c.form}
          data-report-form=""
          onSubmit={(e) => {
            e.preventDefault();
            if (!invalid && throughTime !== null)
              a.run({ ...form, throughTime });
          }}
        >
          <div key={version}>
            <label>
              {l.select}
              <select
                name="report"
                value={report}
                onChange={(e) => {
                  const code = codes.find((k) => k === e.target.value);
                  if (code)
                    set({
                      ...form,
                      report: code,
                      movement: undefined,
                      from: period(code) ? from : undefined,
                    });
                }}
              >
                {codes.map((k) => (
                  <option value={k} key={k}>
                    {l[k]}
                  </option>
                ))}
              </select>
            </label>
            {(m.dir || projects.size > 1) &&
              select("projectId", l.project, projects, l.allProjects)}
            {select("warehouseId", l.warehouse, warehouses)}
            {select("locationId", l.location, places)}
            {select(
              "materialId",
              l.material,
              new Map(page.materials.map((x) => [x.id, x.name])),
              l.anyMaterial,
            )}
            {report === "R03" && (
              <label>
                {l.movement}
                <select
                  name="movement"
                  value={form.movement ?? ""}
                  onChange={(e) =>
                    set({
                      ...form,
                      movement: movements.find((k) => k === e.target.value),
                    })
                  }
                >
                  <option value="">{l.allTypes}</option>
                  {movements.map((k) => (
                    <option key={k} value={k}>
                      {l[k]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {period(report) && (
              <label key="from">
                {l.from}
                <DateField
                  name="from"
                  value={from}
                  onValue={(v) => set({ ...form, from: v || undefined })}
                />
              </label>
            )}
            <label key="through">
              {period(report) ? l.through : l.asDate}
              <DateField
                name="through"
                value={through}
                onValue={(v) =>
                  set({
                    ...form,
                    through: v || undefined,
                    throughTime: v ? form.throughTime : undefined,
                  })
                }
              />
            </label>
            {query.viewRole === "WH" && through && (
              <label>
                {l.cutTime}
                <input
                  name="throughTime"
                  type="text"
                  placeholder="15:41:20"
                  autoComplete="off"
                  aria-invalid={throughTime === null}
                  value={form.throughTime ?? ""}
                  onChange={(e) =>
                    set({ ...form, throughTime: e.target.value })
                  }
                />
                {throughTime === null ? (
                  <small role="alert">{l.timeError}</small>
                ) : (
                  <small>{l.endDay}</small>
                )}
              </label>
            )}
            {invalid && <p role="alert">{l.rangeError}</p>}
          </div>
          <button
            type="submit"
            className={s.primary}
            disabled={invalid || throughTime === null}
          >
            {l.run}
          </button>
          <div className={s.spread}>
            <button type="button" onClick={a.back}>
              {l.cancel}
            </button>
            <button
              type="button"
              className={s.link}
              onClick={() => {
                set({
                  report,
                  viewRole: query.viewRole,
                  tenantId: query.tenantId,
                });
                reset((n) => n + 1);
              }}
            >
              {w.reset}
            </button>
          </div>
        </form>,
        <>
          <Note title={l.dateTitle}>{l.dateInfo}</Note>
          <div className={list.panel}>
            <Action title={l.scope} run={() => a.show("scope")} />
            <Action title={l.none} run={() => a.show("none")} />
          </div>
        </>,
      )}
    </>
  );
}
export function Detail({ m, a, row }: Props & { row: Row }) {
  const { l, code, text } = m,
    x = m.locations.get(row.locationId);
  const description = row.description ? text(row.description) : null;
  const attempts = row.documents.filter(
    (doc) => doc.kind === "COUNT_ZONE" && doc.quantity !== null,
  );
  const wh = m.query.viewRole === "WH";
  return (
    <div id="report-detail">
      <Back title={l.back} run={a.back} />
      <Heading
        title={join(row.material, row.asset)}
        subtitle={m.subtitle}
        action={null}
      />
      {columns(
        <>
          <Panel title={join(x?.warehouse, x?.name)}>
            <Facts
              rows={[
                [l.project, x?.project],
                [l.brigade, x?.brigade],
                [l.holder, row.holder],
                [l.status, text(row.status)],
                [l.description, description],
                [
                  code === "R06" ? l.due : l.date,
                  row.date && displayDate(row.date),
                ],
                [l.unit, row.unit],
                [
                  l.inspectionDue,
                  code === "R06" && row.inspectionDue
                    ? displayDate(row.inspectionDue)
                    : null,
                ],
              ]}
            />
            <Facts
              rows={row.measures.map(({ key, value }) => [
                l[key],
                value === null
                  ? l.missing
                  : (["deviationPercent", "deviation"].includes(key) &&
                    positive(value)
                      ? "+"
                      : "") +
                    amount(value) +
                    (key === "revision" ||
                    key === "rate" ||
                    key === "deviationPercent"
                      ? ""
                      : " " + row.unit),
              ])}
            />
          </Panel>
          {wh && code === "R05" && attempts.length > 1 && (
            <Panel title={l.attempts}>
              <Facts
                rows={attempts.map((doc, index) => [
                  join(String(index + 1), doc.at),
                  amount(doc.quantity) + " " + row.unit,
                ])}
              />
              <p className={c.paragraph}>{l.attemptNote}</p>
            </Panel>
          )}
          <Panel title={join(l.docs, String(row.documents.length))}>
            {row.documents.map((doc, index) => (
              <details key={doc.id + index} className={c.document}>
                <summary>
                  {join(doc.ref, text(doc.kind))}
                  <small>
                    {join(
                      doc.at,
                      doc.quantity && amount(doc.quantity) + " " + row.unit,
                    )}
                  </small>
                </summary>
                <ul>
                  <li>{join(l.action, text(doc.kind))}</li>
                  <li>{join(l.date, doc.at, l.time)}</li>
                  {doc.quantity !== null && (
                    <li>
                      {join(l.quantity, amount(doc.quantity) + " " + row.unit)}
                    </li>
                  )}
                  {doc.note && <li>{join(l.note, displayDate(doc.note))}</li>}
                  <li>{join(l.id, doc.id)}</li>
                </ul>
              </details>
            ))}
            {!row.documents.length && <small>{l.missing}</small>}
          </Panel>
        </>,
        <>
          <Note title={l.check}>{l.guide[code]}</Note>
          {wh && code === "R02" && positive(metric(row, "pending")) && (
            <Note title={l.pending}>{l.heldInfo}</Note>
          )}
          {wh &&
            code === "R06" &&
            (row.returnOverdue || !positive(metric(row, "usable"))) && (
              <Note
                title={row.returnOverdue ? l.returnOverdue : l.serviceBlock}
              >
                {join(
                  row.date && displayDate(row.date),
                  text(row.status),
                  row.inspectionDue && displayDate(row.inspectionDue),
                )}
              </Note>
            )}
          {code === "R01" && metric(row, "free") !== undefined && (
            <button
              className={s.primary}
              onClick={() =>
                a.run({
                  tenantId: m.query.tenantId,
                  viewRole: m.query.viewRole,
                  report: "R03",
                  locationId: row.locationId,
                  materialId: row.materialId,
                  through: m.query.through,
                  throughTime: m.query.throughTime,
                  asOf: m.page.asOf,
                })
              }
            >
              {l.log}
            </button>
          )}
          <button onClick={a.back}>{l.back}</button>
        </>,
      )}
    </div>
  );
}

export function ExportView({
  m,
  selected,
  state,
  a,
  progress,
  format,
  start,
  again,
}: Props & {
  selected: Row[];
  state: ListState;
  progress: DeliveryState | undefined;
  format: Format | undefined;
  start: (v: Format) => void;
  again: () => void;
}) {
  const { l, page } = m;
  const wh = m.query.viewRole === "WH",
    first = selected[0];
  const ready = progress === "ready",
    changed = progress === "changed",
    tooLarge = progress === "tooLarge",
    failed = progress === "exhausted" || progress === "expiredFile",
    check = progress === "waitingFile";
  return (
    <>
      <Back title={l.back} run={a.back} />
      <Heading
        title={ready ? l.ready : l.send}
        subtitle={m.title}
        action={null}
      />
      {columns(
        <>
          {progress && (
            <Note title={format === "EXCEL" ? l.excel : l.print}>
              <span role={changed || failed || tooLarge ? "alert" : "status"}>
                {ready ? l.sent : l[progress]}
              </span>{" "}
              {!ready && !changed && !failed && !tooLarge && !check && l.stay}
            </Note>
          )}
          <Panel title={l.params}>
            <Facts
              rows={[
                [l.timeOf, page.localTime],
                [l.zone, l.time],
                [l.area, m.area],
                [
                  l.filters,
                  join(m.filters, wh && state.quick ? l.quick[m.code] : null),
                ],
                [l.lookup, wh ? state.search.trim() : null],
                [wh ? l.selectedRows : l.rows, selected.length],
              ]}
            />
          </Panel>
          {wh && first && (
            <Panel title={l.firstRow}>
              <Facts
                rows={[
                  [l.material, join(first.material, first.asset)],
                  [l.location, m.locations.get(first.locationId)?.name],
                  [l.status, m.text(first.status)],
                  [l.unit, first.unit],
                ]}
              />
            </Panel>
          )}
          {ready ? (
            <>
              <button className={s.primary} onClick={a.back}>
                {l.back}
              </button>
              <button onClick={again} data-again="">
                {l.again}
              </button>
            </>
          ) : tooLarge ? (
            <button className={s.primary} onClick={() => a.show("filters")}>
              {l.change}
            </button>
          ) : changed ? (
            <button onClick={() => a.run(m.query)}>{l.run}</button>
          ) : (failed || check) && format ? (
            <button className={s.primary} onClick={() => start(format)}>
              {check ? l.checkReady : l.newFile}
            </button>
          ) : (
            !progress && (
              <Panel title={l.choose}>
                {(["PDF", "EXCEL"] as const).map((v) => {
                  const pdf = v === "PDF",
                    name = pdf ? l.print : l.excel;
                  return (
                    <button
                      aria-label={name}
                      key={v}
                      className={list.rowLink}
                      onClick={() => start(v)}
                    >
                      <Icon
                        icon={pdf ? icon_file_text : icon_file_spreadsheet}
                        decorative
                        size={20}
                      />
                      <span>
                        {name}
                        <small>{pdf ? l.pdfHint : l.xlsHint}</small>
                      </span>
                      <Icon icon={icon_chevron_right} decorative size={16} />
                    </button>
                  );
                })}
              </Panel>
            )
          )}
        </>,
        <>
          <Note title={l.contents}>{l.included}</Note>
          {wh && <Note title={l.formats}>{l.limits}</Note>}
          {!progress && (
            <>
              <div className={list.panel}>
                <Action title={l.reportFilters} run={() => a.show("filters")} />
                <Action title={l.back} run={a.back} />
              </div>
              <Note title={l.before}>{l.stay}</Note>
            </>
          )}
        </>,
      )}
    </>
  );
}
