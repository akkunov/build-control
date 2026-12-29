import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_clipboard_list,
  icon_package_plus,
  icon_chevron_right,
} from "@build-control/ui/icons";
import { matches, workLabels } from "../../work/labels";
import { workHref } from "../../../widgets/shell/work-routes";
import { supplyHref } from "../../../widgets/shell/supply-routes";
import { Records, Entry, Numbers, type Screen } from "./lists";
import { amount, positive, ref } from "./use-supply";
import { Deliveries, Orders } from "./orders";
import { Panel } from "../../brigades/index/panels";
import { RowLink } from "../../brigades/index/chooser";
import { Badge } from "../../work/controls";
import c from "../../brigades/index/lists.module.css";
import s from "../../work/work.module.css";
import css from "./supply.module.css";

export function Expenses({ m }: { m: Screen }) {
  const { d, l, tab, q, filter } = m;
  const rows = d.reports.filter((r) => {
    const x = d.orders?.choices?.find((x) => x.assignmentId === r.assignmentId);
    return (
      (!filter || filter === x?.project) &&
      matches(
        q,
        r.material,
        r.work,
        r.id,
        r.assignmentId,
        x?.project,
        x?.crew,
      ) &&
      (tab === "history"
        ? !positive(r.remaining)
        : tab === "clarify"
          ? r.clarification && positive(r.remaining)
          : positive(r.remaining) && (!r.clarification || tab === "overview"))
    );
  });
  const title =
    tab === "overview"
      ? l.checking
      : tab === "history"
        ? l.history
        : tab === "clarify"
          ? l.clarify
          : l.awaiting;
  return (
    <section className={c.group}>
      <div className={s.spread}>
        <h2>{title}</h2>
        {d.view === "materials" && (
          <Link prefetch={false} href={supplyHref(d.tenantId, "expense")}>
            {l.expense}
          </Link>
        )}
      </div>
      {!rows.length && (
        <div className={c.panel}>
          <p className={css.empty}>{l.noRows}</p>
        </div>
      )}
      {rows.map((x) => {
        const a = d.orders?.choices?.find(
          (a) => a.assignmentId === x.assignmentId,
        );
        return (
          <article key={x.id} className={css.card}>
            <div className={s.spread}>
              <h3>{x.material}</h3>
              <Badge tone="blue">{amount(x.quantity, x.unit)}</Badge>
            </div>
            <p>{[a?.project, a?.crew, x.work].filter(Boolean).join(" · ")}</p>
            <div className={s.spread}>
              <small>
                {l.debit} {amount(x.posted, x.unit)} · {l.left}{" "}
                {amount(x.remaining, x.unit)}
              </small>
              <button className={s.link} onClick={() => m.expense(x.id)}>
                {positive(x.remaining) ? l.reviewExpense : l.history} ›
              </button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
function Positions({ m }: { m: Screen }) {
  const { d, l, q, filter } = m;
  const numbers = new Map(
    d.shipping?.equipment.flatMap((item) =>
      item.assetId && item.number ? [[item.assetId, item.number] as const] : [],
    ),
  );
  const rows = d.positions.filter((x) => {
    const site = d.orders?.choices?.find((a) => a.projectId === x.projectId);
    return (
      (!filter || site?.project === filter) &&
      matches(
        q,
        x.material,
        x.assetId ? numbers.get(x.assetId) : undefined,
        site?.project,
        site?.crew,
        ...x.segments.map((a) => a.work),
        ...x.works.map((a) => a.name),
      )
    );
  });
  return (
    <Records
      title={l.crewStock}
      l={l}
      rows={rows.map((x) => (
        <Entry
          key={x.locationId + x.materialId + x.assetId}
          title={x.material}
          sub={[x.assetId && numbers.get(x.assetId), amount(x.physical, x.unit)]
            .filter(Boolean)
            .join(" · ")}
          value={l.free + " " + amount(x.available, x.unit)}
        >
          {x.segments.map((a) => (
            <p key={a.id}>
              {a.work} ·{" "}
              {a.state === "EXPENSE"
                ? l.expense
                : a.state === "PENDING"
                  ? l.awaiting
                  : l.reservedFor}{" "}
              · {amount(a.quantity, x.unit)}
            </p>
          ))}
          {d.role === "BRG" && x.consumable && (
            <Link prefetch={false} href={workHref(d.tenantId, "submissions")}>
              {l.recordExpense}
            </Link>
          )}
        </Entry>
      ))}
    />
  );
}
export function Materials({ m }: { m: Screen }) {
  const { d, l, tab, q } = m;
  if (tab === "orders" || tab === "requests") return <Orders m={m} />;
  if (tab === "deliveries") return <Deliveries m={m} />;
  if (tab === "movements")
    return (
      <>
        <Deliveries m={m} />
        <Records
          l={l}
          title={l.other}
          rows={(d.shipping?.movements ?? [])
            .filter((x) => matches(q, x.material, x.document, x.from, x.to))
            .map((x) => (
              <Entry
                key={x.id}
                title={x.document + " · " + x.material}
                sub={x.from + " → " + x.to}
              >
                <Numbers
                  items={[
                    [l.qty, x.quantity],
                    [l.received, x.received],
                    [l.left, x.remaining],
                  ]}
                />
              </Entry>
            ))}
        />
      </>
    );
  if (d.view === "expense") return <Expenses m={m} />;
  return (
    <>
      {d.role === "ENG" ? <Expenses m={m} /> : <Deliveries m={m} pending />}
      <Positions m={m} />
    </>
  );
}
function DocumentLink({
  title,
  description,
  href,
  request = false,
}: {
  title: string;
  description: string;
  href: string;
  request?: boolean;
}) {
  return (
    <Link
      prefetch={false}
      href={href}
      className={[css.row, css.entry, css.document].join(" ")}
    >
      <span className={css.icon}>
        <Icon
          icon={request ? icon_clipboard_list : icon_package_plus}
          size={20}
          decorative
        />
      </span>
      <span className={css.text}>
        {title}
        <small>{description}</small>
      </span>
      <Icon icon={icon_chevron_right} size={16} decorative />
    </Link>
  );
}
export function Side({ m }: { m: Screen }) {
  const { d, l } = m;
  const links = (d.shipping?.transfers ?? [])
    .filter((x) =>
      m.q && d.view === "materials"
        ? matches(
            m.q,
            x.document,
            x.material,
            x.project,
            x.recipient,
            ...x.events.map((e) => e.document),
          )
        : positive(x.remaining),
    )
    .slice(0, 3);
  const quick = d.holds.filter((x) => positive(x.outstanding)).slice(0, 3);
  const wh = d.role === "WH";
  return (
    <>
      {d.view === "expense" && <Positions m={m} />}
      <Panel title={wh ? l.related : l.deliveries}>
        {quick.map((x) => (
          <DocumentLink
            request
            key={x.id}
            href={supplyHref(d.tenantId, "reserve")}
            title={[
              l.held,
              x.reserved,
              workLabels[m.language].of,
              amount(x.quantity, x.unit),
            ].join(" ")}
            description={[ref(x.requestId), x.name, x.project].join(" · ")}
          />
        ))}
        {links.map((x) =>
          wh ? (
            <DocumentLink
              key={x.id}
              href={supplyHref(d.tenantId, "issue") + "#transit"}
              title={[x.material, l.transit].join(" · ")}
              description={[
                x.document,
                x.project,
                amount(x.remaining, x.unit),
              ].join(" · ")}
            />
          ) : (
            <RowLink
              key={x.id}
              href={
                supplyHref(
                  d.tenantId,
                  d.role === "ENG" ? "materials" : "supplies",
                ) +
                "#" +
                (d.role === "ENG" ? "movements" : "deliveries")
              }
              title={x.document + " · " + x.material}
              description={x.project}
              value={amount(x.remaining, x.unit)}
            />
          ),
        )}
        {!quick.length && !links.length && (
          <p className={css.empty}>{l.noRows}</p>
        )}
      </Panel>
      {wh && (
        <Link
          className={s.primary}
          prefetch={false}
          href={supplyHref(d.tenantId, "receipts")}
        >
          {l.newReceipt}
        </Link>
      )}
      <div className={c.panel}>
        {wh ? (
          <>
            <RowLink
              href={supplyHref(d.tenantId, "reserve")}
              title={l.requests}
            />
            <RowLink
              href={supplyHref(d.tenantId, "issue")}
              title={l.outgoing}
            />
            <RowLink
              href={"/storage" + d.query + "&group=COUNT"}
              title={l.counts}
            />
            <RowLink href={"/storage" + d.query} title={l.log} />
          </>
        ) : (
          <>
            {d.role === "ENG" ? (
              <>
                <RowLink
                  href={supplyHref(d.tenantId, "materials")}
                  title={l.materials}
                />
                <RowLink
                  href={supplyHref(d.tenantId, "expense")}
                  title={l.expense}
                />
              </>
            ) : (
              <RowLink
                href={workHref(d.tenantId, "submissions")}
                title={l.recordExpense}
              />
            )}
            <RowLink
              href={
                supplyHref(
                  d.tenantId,
                  d.role === "ENG" ? "materials" : "supplies",
                ) +
                "#" +
                (d.role === "ENG" ? "requests" : "orders")
              }
              title={l.requests}
            />
          </>
        )}
      </div>
    </>
  );
}
