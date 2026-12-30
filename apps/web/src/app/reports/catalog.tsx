import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_arrow_left_right,
  icon_boxes,
  icon_chevron_left,
  icon_chevron_right,
  icon_clipboard_check,
  icon_clipboard_list,
  icon_download,
  icon_history,
  icon_info,
  icon_layers,
  icon_user_check,
  icon_users,
  icon_wrench,
} from "@build-control/ui/icons";
import { Heading, Panel, columns } from "../brigades/index/panels";
import { join } from "../work/labels";
import {
  codes,
  metric,
  splitStock,
  amount,
  stamp,
  type Model,
  type Actions,
  type Code,
  type Help,
  type Row,
  positive,
} from "./model";
import s from "../work/work.module.css";
import list from "../brigades/index/lists.module.css";
import c from "./reports.module.css";
export const icons = {
  R01: icon_boxes,
  R02: icon_users,
  R03: icon_arrow_left_right,
  R04: icon_clipboard_list,
  R05: icon_clipboard_check,
  R06: icon_wrench,
};
export type Props = { m: Model; a: Actions };
export function Back({ title, run }: { title: string; run: () => void }) {
  return (
    <div className={c.back}>
      <button className={s.link} data-back="" onClick={run}>
        <Icon icon={icon_chevron_left} size={16} decorative />
        {title}
      </button>
    </div>
  );
}
export function Action({
  icon = icon_info,
  title,
  run,
  description,
}: {
  icon?: ComponentProps<typeof Icon>["icon"];
  title: string;
  run: () => void;
  description?: string;
}) {
  return (
    <button className={list.rowLink} onClick={run}>
      <Icon icon={icon} decorative size={20} />
      <span>
        {title}
        {description && <small>{description}</small>}
      </span>
      <Icon icon={icon_chevron_right} decorative size={16} />
    </button>
  );
}
export function Note({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={c.note}>
      <Icon icon={icon_info} decorative size={20} />
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className={c.facts}>
      {rows.map(
        ([title, value]) =>
          value !== null &&
          value !== undefined &&
          value !== "" && (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
export function Stock({
  m,
  a,
  row,
  home = false,
}: Props & { row: Row; home?: boolean }) {
  const { l, locations, page } = m,
    place = locations.get(row.locationId)?.name;
  const total = amount(metric(row, "physical")) + " " + row.unit,
    parts = splitStock(row);
  return (
    <button data-stock="" className={c.stock} onClick={() => a.select(row)}>
      <strong>
        {home ? join(row.material, place) : join(place, total)}
        <Icon icon={icon_chevron_right} decorative size={16} />
      </strong>
      <span>
        {home
          ? join(
              l.at + " " + page.localTime.slice(11, 16),
              l.total + " " + total,
            )
          : row.material}
      </span>
      {parts.length > 0 && (
        <span className={c.bar} aria-hidden>
          {parts.map((x) => (
            <i key={x.key} style={{ flexGrow: x.width }} />
          ))}
        </span>
      )}
      {parts.map((x) => (
        <span key={x.key} className={c.legend}>
          {l[x.key]}
          <b>{x.value}</b>
        </span>
      ))}
    </button>
  );
}
function Choices({
  m,
  a,
  items,
  title,
}: Props & { items: readonly Code[]; title: string }) {
  return (
    <Panel title={title}>
      {items.map((k) => (
        <button
          key={k}
          className={c.choice}
          data-code={k}
          onClick={() => a.open(k)}
        >
          <span className={c.tile}>
            <Icon icon={icons[k]} decorative size={24} />
          </span>
          <span>
            <b>{m.l[k]}</b>
            <small>{m.l.hints[k]}</small>
          </span>
          <span>{k}</span>
          <Icon icon={icon_chevron_right} decorative size={16} />
        </button>
      ))}
    </Panel>
  );
}
export function Catalog({ m, a }: { m: Model; a: Actions }) {
  const { l, code, page, area, language } = m;
  const row =
    page.rows.find((r) => positive(metric(r, "free"))) ?? page.rows[0];
  return (
    <>
      {m.dir && <Back title={l.overviewFull} run={() => a.open()} />}
      <Heading
        title={l.title}
        subtitle={join(area, stamp(page.asOf, language, true))}
        action={
          <button
            data-help=""
            className={c.headingAction}
            onClick={() => a.show("read")}
          >
            {l.read}
          </button>
        }
      />
      {columns(
        <>
          <Choices m={m} a={a} title={l.stock} items={codes.slice(0, 3)} />
          <Choices m={m} a={a} title={l.control} items={codes.slice(3)} />
        </>,
        <>
          {code === "R01" && row ? (
            <Stock m={m} a={a} row={row} home />
          ) : (
            <Note title={l[code]}>{row ? l.guide[code] : l.empty}</Note>
          )}
          <button className={s.primary} onClick={() => a.show("filters")}>
            {code === "R01" ? l.setup : l.reportFilters}
          </button>
          <Panel title={m.query.viewRole === "WH" ? l.help : l.read}>
            <Action
              title={l.scope}
              icon={icon_user_check}
              run={() => a.show("scope")}
            />
            <Action
              title={l.formats}
              icon={icon_download}
              run={() => a.show("formats")}
            />
            <Action
              title={l.log}
              icon={icon_history}
              run={() => a.open("R03")}
            />
            <Action
              title={l.map}
              icon={icon_layers}
              run={() => a.show("map")}
            />
          </Panel>
        </>,
      )}
    </>
  );
}
export function Guide({ m, a, view }: Props & { view: Help }) {
  const { l, locations, area } = m;
  return (
    <>
      <Back title={l.back} run={a.back} />
      <Heading title={l[view]} subtitle={area} action={null} />
      {columns(
        <>
          {view === "scope" ? (
            <Panel title={l.location}>
              <p className={c.paragraph}>{l.scopeInfo}</p>
              {[...locations.values()].map((x) => (
                <div className={c.paragraph} key={x.id}>
                  {join(x.project, x.warehouse, x.name)}
                </div>
              ))}
            </Panel>
          ) : view === "formats" ? (
            <Panel title={l.choose}>
              <Facts
                rows={[
                  [l.print, l.pdfHint],
                  [l.excel, l.xlsHint],
                ]}
              />
              <p className={c.paragraph}>{l.included}</p>
            </Panel>
          ) : view === "none" ? (
            <Note title={l.empty}>{l.noneHint}</Note>
          ) : (
            <Panel title={l.catalog}>
              {codes.map((k) => (
                <Action
                  key={k}
                  icon={icons[k]}
                  title={join(k, l[k])}
                  description={view === "map" ? l.hints[k] : l.guide[k]}
                  run={() => a.open(k)}
                />
              ))}
            </Panel>
          )}
        </>,
        <>
          <Note title={l.dateTitle}>{l.dateInfo}</Note>
          <button className={s.primary} onClick={a.back}>
            {l.back}
          </button>
        </>,
      )}
    </>
  );
}
