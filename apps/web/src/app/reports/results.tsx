import { Icon } from "@build-control/ui";
import {
  icon_calendar_days,
  icon_chart_column,
  icon_chevron_right,
  icon_info,
  icon_search,
  icon_sliders_horizontal,
} from "@build-control/ui/icons";
import { Heading, Panel, columns } from "../brigades/index/panels";
import { RowLink } from "../brigades/index/chooser";
import { supplyHref } from "../../widgets/shell/supply-routes";
import { Search, Pager, Picker } from "../work/controls";
import { join, matches } from "../work/labels";
import { displayDate } from "../date-field";
import { Action, Back, Note, Stock, icons, type Props } from "./catalog";
import {
  initial,
  amount,
  flagged,
  metric,
  positive,
  type Row,
  type Model,
  type Metric,
  type Code,
  type ListState,
} from "./model";
import s from "../work/work.module.css";
import list from "../brigades/index/lists.module.css";
import c from "./reports.module.css";
type Column =
  | Metric
  | "status"
  | "date"
  | "material"
  | "route"
  | "dispatched"
  | "where"
  | "holder";
const directorFields: Record<Code, Column[]> = {
  R01: ["physical", "usable", "reserved", "free"],
  R02: ["material", "physical", "held", "free"],
  R03: ["route", "quantity", "dispatched", "status"],
  R04: ["allowance", "posted", "deviation", "pending"],
  R05: ["material", "expected", "actual", "deviation"],
  R06: ["where", "holder", "date", "status"],
};
const fields: Record<Code, Column[]> = {
  R01: ["physical", "reserved", "free"],
  R02: ["physical", "held", "free"],
  R03: ["date", "status", "quantity"],
  R04: ["declared", "posted", "pending"],
  R05: ["expected", "actual", "deviation"],
  R06: ["physical", "status", "date"],
};
const related: Record<Code, Code[]> = {
  R01: ["R03", "R06"],
  R02: ["R04", "R06"],
  R03: ["R01", "R02"],
  R04: ["R02", "R03"],
  R05: ["R01", "R04"],
  R06: ["R02", "R03"],
};
function cell(m: Model, row: Row, key: Column) {
  if (key === "material" || key === "holder") return row[key];
  if (key === "route") return row.description || "—";
  if (key === "where") {
    const place = m.locations.get(row.locationId);
    return place?.brigade || place?.name || "—";
  }
  if (key === "dispatched")
    return row.status === "TRANSIT"
      ? amount(metric(row, "quantity")) + " " + row.unit
      : "—";
  if (key === "status") return m.text(row.status);
  if (key === "date") return row.date ? displayDate(row.date) : "—";
  const value = metric(row, key);
  if (value == null) return m.l.missing;
  const sign = key === "deviation" && positive(value) ? "+" : "";
  return sign + amount(value) + (m.dir ? " " + row.unit : "");
}
function tone(r: Row, key: Column) {
  if (key === "free") return "ok";
  if (key === "deviation" && metric(r, key) != null)
    return flagged(r, metric(r, "actual") != null ? "R05" : "R04")
      ? "warn"
      : "ok";
  if (key === "pending" && positive(metric(r, key))) return "blue";
  return undefined;
}
function identity(m: Model, r: Row) {
  const place = m.locations.get(r.locationId);
  const name = join(r.material, r.asset);
  if (m.dir) {
    switch (m.code) {
      case "R01":
        return [name, join(place?.warehouse, place?.project, place?.name)];
      case "R02":
        return [place?.brigade ?? place?.name, place?.project];
      case "R03":
        return [
          join(r.documents[0]?.ref, m.text(r.status)),
          join(r.material, r.date),
        ];
      case "R05":
        return [place?.name, join(r.description, r.date)];
      case "R06":
        return [
          r.material,
          r.asset ?? join(amount(metric(r, "physical")), r.unit),
        ];
    }
  }
  const where = join(
    m.dir ? place?.project : null,
    place?.name,
    m.dir ? null : r.unit,
  );
  if (m.code === "R03")
    return [
      join(r.documents[0]?.ref, r.material),
      join(r.description, m.dir ? null : r.unit),
    ];
  if (m.code === "R04")
    return m.dir
      ? [r.description, join(place?.project, r.material)]
      : [r.material, join(r.description, r.unit)];
  return [name, join(m.code === "R05" ? r.description : null, where)];
}
function Table({ m, a, rows, start }: { rows: Row[]; start: number } & Props) {
  const { l, code, dir } = m;
  const keys = dir ? directorFields[code] : fields[code];
  const primary = {
    R01: l.material,
    R02: l.brigade,
    R03: l.source,
    R04: l.work,
    R05: l.siteDoc,
    R06: l.tool,
  };
  const label = (k: Column) =>
    k === "date" && code === "R06"
      ? l.due
      : dir && k === "posted"
        ? l.confirmed
        : l[k];
  return (
    <div className={c.table} data-rows="" data-cols={keys.length}>
      <div className={c.head}>
        <span>{dir ? primary[code] : l.row}</span>
        {keys.map((k) => (
          <span key={k}>{label(k)}</span>
        ))}
      </div>
      {rows.map((row, i) => {
        const [title, description] = identity(m, row);
        return (
          <button
            key={start + i}
            data-report-row=""
            className={c.result}
            onClick={() => a.select(row)}
          >
            <span className={c.identity}>
              {dir && (
                <span className={c.tile}>
                  <Icon icon={icons[code]} decorative size={20} />
                </span>
              )}
              <span>
                <b>{title}</b>
                <small>{description}</small>
              </span>
            </span>
            {keys.map((k) => (
              <span key={k} data-tone={tone(row, k)}>
                <small>{label(k)}</small>
                {cell(m, row, k)}
              </span>
            ))}
            <Icon icon={icon_chevron_right} decorative size={16} />
          </button>
        );
      })}
    </div>
  );
}
type ListProps = Props & { state: ListState; set: (v: ListState) => void };
export function Results({ m, a, state, set }: ListProps) {
  const { l, w, code, dir, query, page, area, locations, projects } = m;
  const { search, quick, offset, expanded } = state;
  const rows = page.rows.filter((r) => {
    const x = locations.get(r.locationId);
    return (
      (!quick || flagged(r, code, dir)) &&
      (!search ||
        matches(
          search,
          r.material,
          r.asset,
          r.description,
          r.holder,
          x?.warehouse,
          x?.brigade,
          x?.name,
          x?.project,
          m.text(r.status),
          ...r.documents.map((d) => d.ref),
        ))
    );
  });
  const size = dir ? 12 : 8,
    start = offset < rows.length ? offset : 0;
  const filters = () => a.show("filters");
  const defaults = {
    R01: join(l.asDate, l.cell),
    R02: join(l.asDate, l.anyMaterial),
    R03: join(l.allDates, l.allTypes),
    R04: join(l.allDates, l.anyMaterial),
    R05: join(l.allDates, l.topics.R05),
    R06: join(l.asDate, l.returnable),
  };
  const tools = (
    <div className={c.tools}>
      <Search
        value={search}
        label={
          dir ? l.directorFind[code] : code === "R04" ? l.findWork : l.find
        }
        onChange={(search) => set({ ...state, search, offset: 0 })}
      />
      {dir && (
        <Picker
          label={l.allProjects}
          items={projects}
          value={query.projectId ?? ""}
          onChange={(v) =>
            a.run({
              ...query,
              projectId: v || undefined,
              warehouseId: undefined,
              locationId: undefined,
            })
          }
        />
      )}
      {dir && (
        <button data-period="" onClick={filters}>
          <Icon icon={icon_calendar_days} size={16} decorative />
          {m.range || page.localTime.slice(0, 10)}
        </button>
      )}
      <button
        data-quick=""
        aria-pressed={quick}
        onClick={() => set({ ...state, quick: !quick, offset: 0 })}
      >
        {dir && code === "R02"
          ? l.canReturn
          : dir && code === "R06"
            ? l.checkTool
            : l.quick[code]}
      </button>
      {dir && (
        <button data-filters="" onClick={filters}>
          <Icon icon={icon_sliders_horizontal} decorative size={16} />
          {l.filters}
        </button>
      )}
    </div>
  );
  const results = rows.length ? (
    <>
      <Table m={m} a={a} rows={rows.slice(start, start + size)} start={start} />
      <Pager
        l={w}
        offset={start}
        size={size}
        total={rows.length}
        go={(offset) => set({ ...state, offset })}
      />
    </>
  ) : (
    <div className={c.empty}>
      <p role="status">{page.rows.length ? w.noResults : l.empty}</p>
      {page.rows.length ? (
        <button onClick={() => set(initial)}>{w.reset}</button>
      ) : (
        <>
          <p>{l.noneHint}</p>
          <button onClick={filters}>{l.change}</button>
        </>
      )}
    </div>
  );
  if (dir)
    return (
      <div data-result={code}>
        <div className={c.section}>
          <h2>{l[code]}</h2>
          <button className={s.link} onClick={() => a.show("calc")}>
            <Icon icon={icon_info} decorative size={16} />
            {l.calc}
          </button>
        </div>
        {tools}
        {(query.warehouseId ||
          query.locationId ||
          query.materialId ||
          query.movement) && (
          <p className={c.caption}>{join(area, m.filters)}</p>
        )}
        {results}
        <p className={c.caption}>
          <Icon icon={icon_info} size={16} decorative />
          {l.guide[code]}
        </p>
      </div>
    );
  const x = rows[start],
    wh = query.viewRole === "WH";
  return (
    <div data-result={code}>
      <Back title={l.catalog} run={() => a.show("index")} />
      <Heading
        title={l[code]}
        subtitle={m.subtitle}
        action={
          <button
            data-export=""
            disabled={!page.rows.length}
            className={c.headingAction}
            onClick={() => a.show("export")}
          >
            {l.export}
          </button>
        }
      />
      {columns(
        <>
          <button className={c.filter} data-filters="" onClick={filters}>
            <Icon icon={icon_sliders_horizontal} decorative size={20} />
            <span>
              {area}
              <small>{m.filters || defaults[code]}</small>
            </span>
            <Icon icon={icon_chevron_right} decorative size={16} />
          </button>
          <div className={s.spread}>
            <h2>{l.topics[code]}</h2>
            <button
              aria-expanded={expanded}
              aria-label={l.show}
              onClick={() =>
                set(expanded ? initial : { ...state, expanded: true })
              }
              className={s.link}
            >
              <Icon icon={icon_search} decorative size={16} />
            </button>
          </div>
          {expanded && tools}
          {results}
          <Panel title={l.other}>
            {related[code].map((k) => (
              <Action
                key={k}
                title={l[k]}
                icon={icons[k]}
                run={() => a.open(k)}
              />
            ))}
          </Panel>
        </>,
        <>
          {x && code === "R01" && <Stock m={m} a={a} row={x} />}
          {x && code !== "R01" && (
            <div className={list.panel}>
              <Action
                title={join(x.material, x.asset)}
                description={join(x.holder, m.text(x.status))}
                icon={icons[code]}
                run={() => a.select(x)}
              />
            </div>
          )}
          <button className={s.primary} onClick={filters}>
            {l.change}
          </button>
          <div className={list.panel}>
            <Action
              title={l.dateTitle}
              icon={icon_calendar_days}
              run={filters}
            />
            <Action title={l.calc} run={() => a.show("calc")} />
            {wh && (
              <RowLink
                title={
                  code === "R05" ? l.short.R05 : code === "R06" ? l.R06 : l.log
                }
                icon={icons[code]}
                href={supplyHref(
                  query.tenantId,
                  code === "R05"
                    ? "inventory"
                    : code === "R06"
                      ? "equipment"
                      : "transfers",
                )}
              />
            )}
            <Action
              title={l.catalog}
              icon={icon_chart_column}
              run={() => a.show("index")}
            />
          </div>
          <Note title={l.check}>{l.guide[code]}</Note>
        </>,
      )}
    </div>
  );
}
