import { useState } from "react";
import Link from "next/link";
import { matrix, powerDocument } from "@build-control/contracts/access";
import {
  icon_users,
  icon_circle_check,
  icon_history,
  icon_building_2,
  icon_triangle_alert,
  icon_clipboard_list,
} from "@build-control/ui/icons";
import { Hint, Search, Row } from "../access/parts";
import { HelpRows } from "./help-rows";
import { Rules } from "./history";
import { Document } from "./document";
import {
  groups,
  groupNames,
  level,
  levels,
  restriction,
  target,
  type Action,
  type Context,
  type Group,
} from "./model";
import s from "../access/panel.module.css";
import css from "./powers.module.css";

const symbols = {
  site: icon_building_2,
  teams: icon_users,
  reviews: icon_circle_check,
  stock: icon_history,
  usage: icon_history,
  decisions: icon_circle_check,
  disputes: icon_triangle_alert,
};
export function Actions({ ctx }: { ctx: Context }) {
  const { l, data, view, go } = ctx;
  const [query, set] = useState(""),
    [filter, choose] = useState("");
  const p = data.projects.find((p) => p.id === view.projectId);
  const names = view.group ? [view.group] : groupNames;
  const match = (text: string) =>
    text.toLowerCase().includes(query.toLowerCase().trim());
  const filtered = !!(filter || query.trim() || view.group);
  function section(keys: Group[], heading: string) {
    const items = keys.flatMap((g) => {
      const actions = groups[g].filter(
        (a) =>
          (match(l[a]) || match(l[g])) &&
          (!filter || level(a, p, data) === filter),
      );
      if (!actions.length) return [];
      if (!filtered)
        return [
          <Row
            key={g}
            title={l[g]}
            icon={symbols[g]}
            detail={
              g === "site"
                ? l.planWork
                : g === "teams"
                  ? l.assignCrews
                  : g === "reviews"
                    ? l.acceptWork
                    : ""
            }
            go={() => go({ ...view, group: g })}
          />,
        ];
      return actions.map((a) => (
        <Row
          key={a}
          title={l[a]}
          detail={l[level(a, p, data)]}
          icon={symbols[g]}
          go={() => go({ screen: "action", projectId: p?.id, action: a })}
        />
      ));
    });
    return items.length ? (
      <section>
        <h2>{heading}</h2>
        <div className={s.box}>{items}</div>
      </section>
    ) : null;
  }
  const work = section(
    names.filter((k) => groupNames.indexOf(k) < 3),
    l.workGroup,
  );
  const supply = section(
    names.filter((k) => groupNames.indexOf(k) >= 3),
    l.supplyGroup,
  );
  return (
    <>
      <div className={css.search}>
        <Search
          label={l.findAction}
          placeholder={l.findAction}
          value={query}
          set={set}
        />
        <select
          aria-label={l.filters}
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">{l.filters}</option>
          {levels.map((x) => (
            <option key={x} value={x}>
              {l[x]}
            </option>
          ))}
        </select>
      </div>
      <div className={s.split}>
        <div className={css.stack}>
          {p && !filtered && (
            <section>
              <h2>{l.pickDoc}</h2>
              <div className={s.box}>
                {powerDocument.options.map((a) => (
                  <Row
                    key={a}
                    title={l[a]}
                    icon={icon_clipboard_list}
                    go={() =>
                      go({ screen: "action", projectId: p.id, action: a })
                    }
                  />
                ))}
              </div>
            </section>
          )}
          {work}
          {supply}
          {!work && !supply && (
            <div role="status" className={s.card}>
              {l.noActions}
              <button
                onClick={() => {
                  set("");
                  choose("");
                }}
              >
                {l.reset}
              </button>
            </div>
          )}
        </div>
        <section>
          <h2>{l.helpGroup}</h2>
          <HelpRows ctx={ctx} keys={["who", "historyHelp", "contacts"]} />
          <Hint title={l.noSend}>{l.roleHelp}</Hint>
        </section>
      </div>
    </>
  );
}

export function ActionDetail({
  ctx,
  action: a,
}: {
  ctx: Context;
  action: Action;
}) {
  const { l, data, view, go, tenant, language, refresh } = ctx;
  const p = data.projects.find((p) => p.id === view.projectId);
  const blocked = restriction(a, p, data);
  const byDocument = powerDocument.options.some((k) => a === k);
  const last = data.documents.at(-1);
  const link = p ? target(tenant, p.id, a) : undefined;
  if (p && view.documentId && last)
    return <Document ctx={ctx} doc={last} project={p} action={a} />;
  const note =
    a === "assignCrews"
      ? l.planHint
      : a === "approveDemand"
        ? l.technical
        : a === "extendReturn"
          ? l.loans
          : [
                "writeOffOwnLoss",
                "reviewVariance",
                "adjustDiscrepancy",
                "confirmUsage",
                "acceptWork",
              ].includes(a)
            ? l.separate
            : a === "approveException"
              ? l.directorHelp
              : l.rulesHelp;
  return (
    <div className={s.split}>
      <section>
        {blocked ? (
          <Hint title={l.limited}>{l[blocked]}</Hint>
        ) : (
          <Hint title={l[level(a, p, data)]}>{note}</Hint>
        )}
        {p && byDocument && !blocked && (
          <>
            <h2>{l.pickDoc}</h2>
            {data.documents.length ? (
              <div className={s.box}>
                {data.documents.map((d) => (
                  <Row
                    key={d.id}
                    icon={icon_clipboard_list}
                    title={
                      ((language === "ky" && d.nameKy) || d.name) +
                      " · " +
                      d.id.slice(0, 8)
                    }
                    detail={[
                      d.detail,
                      d.amount && d.amount + " " + d.unit,
                      l[d.status],
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    go={() =>
                      go({ ...view, documentId: d.id, after: undefined })
                    }
                  />
                ))}
              </div>
            ) : (
              <p className={s.card}>{l.nothing}</p>
            )}
            {data.more && last && (
              <button onClick={() => go({ ...view, after: last.id })}>
                {l.moreRows}
              </button>
            )}
            <button onClick={refresh}>{l.refresh}</button>
          </>
        )}
        {!p && (
          <button
            data-primary=""
            onClick={() => go({ screen: "check", action: a })}
          >
            {l.pickSite}
          </button>
        )}
        {link && !blocked && (
          <Link className={css.primary} prefetch={false} href={link}>
            {l.toWork}
          </Link>
        )}
        <button
          onClick={() =>
            go({ screen: p ? "actions" : "check", projectId: p?.id })
          }
        >
          {l.another}
        </button>
      </section>
      <section>
        <h2>{l.roleOnly}</h2>
        <div className={s.card}>
          {(["DIR", "ENG", "BRG", "WH"] as const).map((r, i) => (
            <div className={s.result} key={r}>
              <b>{l[r]}</b>
              <span>{l[matrix[a][i] ?? "denied"]}</span>
            </div>
          ))}
          <small>{l.roleHelp}</small>
        </div>
        {p && (
          <>
            <h2>{l.rules}</h2>
            <Rules ctx={ctx} rules={data.rules.filter((r) => r.action === a)} />
          </>
        )}
        <HelpRows ctx={ctx} keys={["limits", "contacts"]} />
      </section>
    </div>
  );
}
