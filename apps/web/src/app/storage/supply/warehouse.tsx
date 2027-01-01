import Link from "next/link";
import { supplyHref } from "../../../widgets/shell/supply-routes";
import { Icon } from "@build-control/ui";
import { icon_package, icon_chevron_right } from "@build-control/ui/icons";
import { Panel } from "../../brigades/index/panels";
import { matches } from "../../work/labels";
import { amount, positive } from "./use-supply";
import { Commands, Records, Entry, type Screen } from "./lists";
import { Deliveries } from "./orders";
import css from "./supply.module.css";
import { fulfillmentLabels } from "../../projects/fulfillment-labels";

export function ExpectedSupplies({ m }: { m: Screen }) {
  const { d, filter, q, language } = m,
    l = fulfillmentLabels[language];
  const assigned = d.shipping?.fulfillments;
  if (!assigned?.length || !d.stock) return null;
  const catalog = new Map(d.stock.catalog?.map((x) => [x.id, x]));
  const stores = new Map(d.stock.warehouses.map((w) => [w.id, w.name]));
  const rows = assigned.flatMap((line) => {
    const material = catalog.get(line.materialId);
    const store = stores.get(line.warehouseId);
    const scope = line.project ?? l.allSites;
    if (
      !material?.active ||
      !store ||
      (filter && filter !== line.warehouseId) ||
      !matches(q, material.name, store, scope)
    )
      return [];
    const places =
      d.stock?.locations.filter(
        (p) =>
          p.active &&
          p.warehouseId === line.warehouseId &&
          ["TEMP", "ZONE"].includes(p.type),
      ) ?? [];
    return [
      <Entry
        key={line.revisionId + line.materialId}
        title={material.name}
        sub={scope + " · " + l.version + " " + line.revision + " · " + store}
        value={amount(line.remaining, material.unit)}
      >
        <button
          type="button"
          data-expected={line.materialId}
          disabled={!places.length}
          aria-label={
            l.receive +
            " · " +
            material.name +
            " · " +
            scope +
            " · " +
            line.revision
          }
          onClick={() =>
            m.open({
              kind: "EXTERNAL",
              material: line.materialId,
              receipt: {
                warehouse: line.warehouseId,
                location: places.length === 1 ? (places[0]?.id ?? "") : "",
                fulfillment: line.revisionId + "/" + line.version,
              },
            })
          }
        >
          {l.receive}
        </button>
      </Entry>,
    ];
  });
  return rows.length ? (
    <div data-expected-list="">
      <Records l={m.l} title={l.remaining} rows={rows} />
    </div>
  ) : null;
}

export function Stock({ m }: { m: Screen }) {
  const { d, q, l, filter, sort, held } = m;
  const stock = d.stock;
  if (!stock) return null;
  const dir = d.role === "DIR";
  const where = new Map(stock.locations.map((a) => [a.id, a]));
  const stores = new Map(stock.warehouses.map((a) => [a.id, a]));
  const rows = stock.balances.flatMap((b) => {
    const place = where.get(b.locationId),
      wh = place && stores.get(place.warehouseId);
    if (
      !place ||
      !wh ||
      (filter && filter !== (dir ? wh.projectName : wh.id)) ||
      (m.store && wh.id !== m.store) ||
      (m.balance === "free" && !positive(b.available)) ||
      ((held || m.balance === "held") && !positive(b.held)) ||
      !matches(q, b.name, place.name, wh.name, wh.projectName, b.symbol)
    )
      return [];
    return [{ ...b, place, wh }];
  });
  if (sort)
    rows.sort(
      (a, b) =>
        a.name.localeCompare(b.name, "ru-KG") ||
        a.place.name.localeCompare(b.place.name),
    );
  const headings = [
    dir ? l.product : l.materialPlace,
    ...(dir ? [l.location] : []),
    l.physical,
    dir ? l.taken : l.held,
    l.free,
  ];
  return (
    <Panel title={(dir ? l.warehouseStock : l.materials) + " · " + rows.length}>
      <div data-dir={dir} className={css.table}>
        <div aria-hidden className={css.thead}>
          {headings.map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
        {rows.map((x) => (
          <Link
            prefetch={false}
            href={"/storage" + d.query + "&source=" + x.locationId}
            key={x.materialId + x.locationId}
            data-stock-row=""
            className={css.tr}
          >
            <span className={css.name}>
              <span className={css.icon}>
                <Icon decorative size={20} icon={icon_package} />
              </span>
              <span>
                {x.name}
                <small>
                  {dir ? x.symbol : [x.place.name, x.symbol].join(" · ")}
                </small>
              </span>
            </span>
            {dir && (
              <span className={css.place}>
                {x.wh.name}
                <small>{x.place.name}</small>
              </span>
            )}
            <span>
              <small>{l.physical}</small>
              {x.physical}
            </span>
            <span>
              <small>{dir ? l.taken : l.held}</small>
              {x.held}
            </span>
            <span>
              <small>{l.free}</small>
              {x.available}
            </span>
            <Icon icon={icon_chevron_right} size={16} decorative />
          </Link>
        ))}
        {!rows.length && <p className={css.empty}>{l.noRows}</p>}
      </div>
    </Panel>
  );
}
export function Catalog({ m }: { m: Screen }) {
  const { d, l, q, filter, archive, tab } = m;
  const rows = (d.stock?.catalog ?? []).filter(
    (a) =>
      a.active !== archive &&
      (!filter || a.category === filter) &&
      matches(q, a.name, a.unit, a.category),
  );
  if (tab === "categories" || tab === "units") {
    const key = tab === "categories" ? "category" : "unit";
    return (
      <Records
        l={l}
        title={l[tab]}
        rows={Array.from(new Set(rows.map((x) => x[key])), (label) => {
          const list = rows.filter((x) => x[key] === label);
          return (
            <Entry key={label} title={label} value={String(list.length)}>
              {list.map((x) => (
                <p key={x.id}>
                  {x.name} · {x.unit}
                </p>
              ))}
            </Entry>
          );
        })}
      />
    );
  }
  return (
    <Panel title={(archive ? l.archive : l.active) + " · " + rows.length}>
      <div className={css.catalog}>
        <div className={css.thead}>
          <span>{l.category}</span>
          <span>{l.unit}</span>
          <span>{l.tracking}</span>
        </div>
        {rows.map((a) => (
          <details className={css.entry} key={a.id}>
            <summary>
              <span className={css.icon}>
                <Icon decorative icon={icon_package} size={20} />
              </span>
              <span className={css.text}>
                {a.name}
                <small>{a.category}</small>
              </span>
              <span>{a.unit}</span>
              <span>{a.individual ? l.individual : l.byAmount}</span>
              <Icon icon={icon_chevron_right} decorative size={16} />
            </summary>
            <div className={css.body}>
              {d.stock?.balances
                .filter((x) => x.materialId === a.id)
                .map((b) => (
                  <p key={b.locationId}>
                    {
                      d.stock?.locations.find((x) => x.id === b.locationId)
                        ?.name
                    }{" "}
                    · {l.free} {amount(b.available, a.unit)}
                  </p>
                ))}
              {!d.stock?.balances.some((b) => b.materialId === a.id) && (
                <small>{l.noRows}</small>
              )}
              {!archive && (
                <button
                  onClick={() => m.open({ kind: "EXTERNAL", material: a.id })}
                >
                  {l.newReceipt}
                </button>
              )}
            </div>
          </details>
        ))}
        {!rows.length && <p className={css.empty}>{l.noRows}</p>}
      </div>
    </Panel>
  );
}
export function Journal({
  m,
  receipts = false,
}: {
  m: Screen;
  receipts?: boolean;
}) {
  const { d, l, q, filter, day } = m;
  const locations = new Map(d.stock?.locations.map((p) => [p.id, p]));
  const rows = (d.stock?.movements ?? []).filter((a) => {
    const place = locations.get(a.locationId),
      wh = d.stock?.warehouses.find((x) => x.id === place?.warehouseId);
    return (
      (!day || day === a.at.slice(0, 10).split(".").reverse().join("-")) &&
      (!receipts || a.kind === "RECEIPT") &&
      (!filter ||
        filter === (d.role === "DIR" ? wh?.projectName : place?.warehouseId)) &&
      matches(q, a.reference, a.name, place?.name, wh?.name)
    );
  });
  return (
    <Records
      l={l}
      title={receipts ? l.posted : l.movements}
      rows={rows.map((x) => (
        <Entry
          key={x.id + x.locationId}
          title={x.reference + " · " + x.name}
          sub={x.at + " · " + locations.get(x.locationId)?.name}
          value={amount(x.quantity, x.symbol)}
        />
      ))}
    />
  );
}
export function WarehouseList({ m }: { m: Screen }) {
  const { d, l, tab, q, filter } = m;
  switch (tab) {
    case "places":
      return (
        <Records
          l={l}
          title={l.places}
          rows={(d.stock?.locations ?? [])
            .filter(
              (x) =>
                (!filter || x.warehouseId === filter) &&
                matches(q, x.name, x.holder),
            )
            .map((x) => (
              <Entry key={x.id} title={x.name} sub={x.holder}>
                <Link
                  href={"/storage" + d.query + "&source=" + x.id}
                  prefetch={false}
                >
                  {l.stock}
                </Link>
              </Entry>
            ))}
        />
      );
    case "receive":
    case "incoming":
      return (
        <Records
          l={l}
          title={l.incoming}
          rows={(d.shipping?.movements ?? [])
            .filter(
              (x) =>
                x.canReceive &&
                positive(x.remaining) &&
                matches(q, x.document, x.material, x.from, x.to),
            )
            .map((x) => (
              <Entry
                key={x.id}
                title={x.document + " · " + x.material}
                sub={x.from + " → " + x.to}
                value={amount(x.remaining, x.unit)}
              >
                <p>{x.reason}</p>
                {!x.quarantineOnly && (
                  <Commands m={m} items={[{ kind: "ACCEPT", move: x }]} />
                )}
                <Link
                  prefetch={false}
                  href={supplyHref(d.tenantId, "transfers") + "#mine"}
                >
                  {l.movements}
                </Link>
              </Entry>
            ))}
        />
      );
    case "deliveries":
    case "transit":
      return <Deliveries m={m} pending={tab === "transit"} />;
    case "posted":
    case "movements":
      return <Journal m={m} receipts={tab === "posted"} />;
    default:
      return <Stock m={m} />;
  }
}
