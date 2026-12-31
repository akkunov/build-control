import { useState } from "react";
import { quantity } from "../brigades/index/model";
import { taskLink, type Context, type Item, type Task } from "./model";
import { Columns, Group, Note, Row } from "./parts";
import { Rules } from "./warehouse-guide";
import { shiftDocuments } from "./shift";
import { ShiftChecks, ShiftList } from "./shift-documents";
import s from "./profile.module.css";

function Jobs({ c, items }: { c: Context; items: Task[] }) {
  const { l, totals, language, tenant } = c;
  if (!items.length) return <Note title={l.noTasks}>{l.emptyHint}</Note>;
  return (
    <Group title={l.projects}>
      {items.map((t) => {
        const a = totals.get(t.id);
        const parts = [
          t.crew,
          t.segment,
          a &&
            l.accepted +
              " " +
              a.accepted.replace(".", ",") +
              " / " +
              quantity(a.quantity, a.unit),
          a?.foreman && l.lead + " · " + a.foreman,
          t.obstacle,
        ];
        return (
          <Row
            key={t.id}
            icon="task"
            title={
              t.project +
              " · " +
              (language === "ky" && t.workKy ? t.workKy : t.work)
            }
            detail={parts.filter(Boolean).join(" · ")}
            tag={
              t.completed
                ? l.accepted
                : t.obstacle
                  ? l.obstacle
                  : t.checks.length
                    ? l.progress
                    : c.w.active
            }
            to={taskLink(tenant, t)}
          />
        );
      })}
    </Group>
  );
}
function Documents({ c, items }: { c: Context; items: Item[] }) {
  const { l, supplyLink } = c;
  if (!items.length) return <Note title={l.empty}>{l.emptyHint}</Note>;
  return (
    <Group title={l.documents}>
      {items.map((i) => (
        <Row
          key={i.source + i.kind + i.id}
          title={[i.document, i.name].filter(Boolean).join(" · ")}
          tag={l[i.kind]}
          icon="doc"
          detail={[
            i.project,
            i.detail,
            i.quantity && i.unit && quantity(i.quantity, i.unit),
            i.reserved &&
              i.unit &&
              l.reserved + " " + quantity(i.reserved, i.unit),
          ]
            .filter(Boolean)
            .join(" · ")}
          to={supplyLink(i)}
        />
      ))}
    </Group>
  );
}
function Warehouse({ c }: { c: Context }) {
  const {
    l,
    w,
    place: { view, id },
    resources,
    sites,
    supply,
    go,
    stock,
    reports,
    refresh,
    home,
  } = c;
  const [house, choose] = useState("");
  const [project, select] = useState("");
  const [kind, filter] = useState<Item["kind"]>();
  const [search, find] = useState("");
  const selected = view === "resource" ? id : house;
  const site = view === "project" ? id : project;
  const events = c.profile.warehouseEvents ?? [];
  const { documents, controls } = shiftDocuments(supply, events, {
    warehouseId: selected,
    projectId: site,
    search,
  });
  const visible = kind
    ? documents.filter(({ item }) => item.kind === kind)
    : documents;
  const active = search || kind || house || project;
  function reset() {
    choose("");
    select("");
    find("");
    filter(undefined);
  }
  const shift = ["RECEIVE", "ISSUE", "TRANSIT", "CASE"] as const;
  const summary = (
    <div className={s.card}>
      <div className={s.stats}>
        {shift.slice(0, view === "work" ? 3 : 4).map((k) => (
          <button
            key={k}
            aria-pressed={kind === k}
            onClick={() => filter(k === kind ? undefined : k)}
          >
            <b>{documents.filter(({ item }) => item.kind === k).length}</b>
            {l[k]}
          </button>
        ))}
      </div>
    </div>
  );
  const places = (
    <Group title={l.place}>
      {resources.map((r) => (
        <Row
          key={r.id}
          title={r.name}
          detail={r.project ?? l.warehouse}
          icon="warehouse"
          to={() => go("resource", r.id)}
        />
      ))}
      {[...sites].map(([key, name]) => (
        <Row
          key={key}
          title={name}
          detail={
            l.documents +
            " · " +
            supply.filter((i) => i.projectId === key).length
          }
          icon="sites"
          to={() => go("project", key)}
        />
      ))}
    </Group>
  );
  const links = (
    <Group title={l.whWork}>
      <Row title={l.grant} icon="rights" to={() => go("powers")} />
      {view !== "shift" && (
        <Row title={l.shift} icon="shift" to={() => go("shift")} />
      )}
      <Row title={l.handover} icon="count" to={() => go("handover")} />
      <Row title={l.journal} icon="journal" to={reports + "&report=R03"} />
    </Group>
  );
  const shortcuts = (
    <Group>
      {(
        [
          "stock",
          "receipts",
          "reserve",
          "issue",
          "transfers",
          "quarantine",
          "equipment",
          "inventory",
        ] as const
      ).map((v) => (
        <Row
          key={v}
          title={c.caption(v)}
          icon={
            v === "equipment"
              ? "tools"
              : v === "inventory"
                ? "count"
                : v === "receipts"
                  ? "receive"
                  : "warehouse"
          }
          to={stock(v)}
        />
      ))}
    </Group>
  );
  if (view === "powers" || view === "handover" || view === "rule")
    return <Rules c={c} />;
  if (view === "work")
    return (
      <Columns
        c={c}
        main={
          <>
            {summary}
            {kind && <ShiftList c={c} documents={visible} />}
            {!kind && <ShiftChecks c={c} events={controls} />}
            {resources.length ? (
              places
            ) : (
              <Note warn title={l.noStock}>
                {l.emptyHint}
              </Note>
            )}
            <button className={s.primary} onClick={refresh}>
              {l.checkScope}
            </button>
          </>
        }
        side={
          <>
            {links}
            <Note title={l.select}>{l.scopeHint}</Note>
            <Group>
              <Row title={l.lostAccess} icon="help" to={() => go("change")} />
              <Row title={w.home} icon="home" to={home} />
            </Group>
          </>
        }
      />
    );
  return (
    <Columns
      c={c}
      main={
        <>
          <div className={s.filters} data-shift-filters>
            {view !== "resource" && (
              <label>
                {l.warehouse}
                <select
                  data-scope="warehouse"
                  value={house}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">{l.allPlaces}</option>
                  {resources.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {view !== "project" && (
              <label>
                {l.bySite}
                <select
                  data-scope="project"
                  value={project}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">{w.all}</option>
                  {[...sites].map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={s.search}>
              {l.shiftSearch}
              <input
                type="search"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
            </label>
          </div>
          {summary}
          {active && (
            <button className={s.button} data-reset onClick={reset}>
              {l.filterReset}
            </button>
          )}
          {!kind && <ShiftChecks c={c} events={controls} />}
          {!visible.length && (kind || !controls.length) && active ? (
            <Note title={l.noMatches}>{l.noMatchesHint}</Note>
          ) : visible.length || !controls.length ? (
            <ShiftList c={c} documents={visible} />
          ) : null}
          <button className={s.button} onClick={refresh}>
            {l.retry}
          </button>
        </>
      }
      side={
        <>
          <Note title={l.select}>{l.scopeHint}</Note>
          {shortcuts}
        </>
      }
    />
  );
}

export function Work({ c }: { c: Context }) {
  const {
    wh,
    place: { view, id },
    l,
    w,
    go,
    tasks,
    work,
    stock,
    caption,
    reports,
    resources,
    sites,
    supply,
  } = c;
  if (wh) return <Warehouse key={view + id} c={c} />;
  const links = (
    <Group title={l.actions}>
      <Row title={w.mine} icon="task" to={work("mine")} />
      <Row title={w.results} icon="chart" to={work("results")} />
      <Row title={w.submissions} icon="task" to={work("submissions")} />
    </Group>
  );
  const related = (
    <Group title={l.work}>
      <Row title={caption("supplies")} icon="box" to={stock("supplies")} />
      <Row title={caption("tools")} icon="tools" to={stock("tools")} />
      <Row title={l.lead} icon="users" to={() => go("contact")} />
      <Row title={w.notices} icon="bell" to={c.inbox} />
    </Group>
  );
  if (view === "work")
    return (
      <Columns
        c={c}
        main={
          <>
            <Jobs c={c} items={tasks} />
            {links}
          </>
        }
        side={
          <>
            <Group title={l.duty}>
              <Row
                title={l.custody}
                icon="tools"
                detail={caption("supplies") + " · " + caption("tools")}
                to={() => go("custody")}
              />
              <Row
                title={l.documents}
                icon="doc"
                detail={l.docsSub}
                to={() => go("documents")}
              />
              <Row
                title={l.requests}
                icon="clock"
                detail={l.documents + " · " + supply.length}
                to={() => go("requests")}
              />
            </Group>
            {related}
          </>
        }
      />
    );
  if (view === "powers")
    return (
      <Columns
        c={c}
        main={
          <>
            <Note title={l.roleAccess}>{l.brgHint}</Note>
            <Group>
              <Row
                title={l.roleDetails}
                detail={c.roleName}
                icon="id"
                to={() => go("role")}
              />
              <Row
                title={l.crews}
                detail={c.assigned}
                icon="users"
                to={() => go("crews")}
              />
              <Row
                title={w.sites}
                detail={c.names}
                icon="sites"
                to={() => go("projects")}
              />
              <Row
                title={l.visibility}
                icon="help"
                to={() => go("visibility")}
              />
              <Row title={l.lostAccess} icon="rights" to={() => go("change")} />
            </Group>
          </>
        }
        side={
          <>
            {links}
            {related}
          </>
        }
      />
    );
  if (view === "crews" || view === "projects") {
    const crews = view === "crews",
      items = crews
        ? resources
        : [...sites].map(([key, name]) => ({ id: key, name }));
    return (
      <Columns
        c={c}
        main={
          <>
            {items.length ? (
              <Group>
                {items.map((r) => (
                  <Row
                    key={r.id}
                    icon={crews ? "users" : "sites"}
                    title={r.name}
                    detail={
                      w.mine +
                      " · " +
                      tasks.filter(
                        (t) => (crews ? t.crewId : t.projectId) === r.id,
                      ).length
                    }
                    to={() => go(crews ? "resource" : "project", r.id)}
                  />
                ))}
              </Group>
            ) : (
              <Note title={crews ? l.noCrew : l.noSite}>{l.emptyHint}</Note>
            )}
            <button className={s.button} onClick={() => go("change")}>
              {l.lostAccess}
            </button>
          </>
        }
        side={related}
      />
    );
  }
  if (view === "resource" || view === "project")
    return (
      <Columns
        c={c}
        main={
          <>
            <Jobs
              c={c}
              items={tasks.filter(
                (t) => (view === "resource" ? t.crewId : t.projectId) === id,
              )}
            />
            {view === "project" && (
              <Documents
                c={c}
                items={supply.filter((i) => i.projectId === id)}
              />
            )}
          </>
        }
        side={
          <>
            {links}
            {related}
          </>
        }
      />
    );
  return (
    <Columns
      c={c}
      main={
        <>
          {view === "custody" ? (
            <Group>
              <Row
                icon="box"
                title={caption("supplies")}
                to={reports + "&report=R02"}
              />
              <Row icon="tools" title={caption("tools")} to={stock("tools")} />
            </Group>
          ) : (
            <Documents c={c} items={supply} />
          )}
          {view === "documents" && links}
          <Group>
            <Row title={w.reports} icon="logs" to={reports} />
            <Row title={w.drafts} icon="doc" to={() => go("drafts")} />
          </Group>
        </>
      }
      side={related}
    />
  );
}
