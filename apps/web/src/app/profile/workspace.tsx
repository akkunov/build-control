import type { RefObject } from "react";
import Link from "next/link";
import { Account, Columns, Group, Identity, Note, Pair, Row } from "./parts";
import type { Context, View } from "./model";
import { Work } from "./work";
import { ruleTitle } from "./warehouse-guide";
import { Preferences, Drafts } from "./preferences";
import { Security } from "./security";
import s from "./profile.module.css";

function Overview({ c }: { c: Context }) {
  const {
    wh,
    w,
    l,
    go,
    unread,
    names,
    assigned,
    resources,
    work,
    accepted,
    tasks,
    draftLabel,
    drafts,
  } = c;
  const missing = !resources.length && (
    <Note title={wh ? l.noStock : l.noCrew} warn>
      {l.emptyHint}
    </Note>
  );
  const forms = (
    <Row
      title={w.drafts}
      detail={draftLabel}
      icon="doc"
      to={() => go("drafts")}
    />
  );
  const notices = (
    <Row
      title={w.notices}
      detail={unread}
      icon="bell"
      to={() => go("notifications")}
    />
  );
  if (wh)
    return (
      <Columns
        c={c}
        main={
          <>
            <Identity c={c} />
            {missing}
            <Group title={l.work}>
              <Row
                title={l.shelf}
                detail={l.shelfSub}
                icon="warehouse"
                to={() => go("work")}
              />
              <Row
                title={l.powers}
                detail={l.powerSub}
                icon="rights"
                to={() => go("powers")}
              />
              {forms}
              {notices}
            </Group>
          </>
        }
        side={
          <>
            <button className={s.primary} onClick={() => go("shift")}>
              {l.openShift}
            </button>
            <Account c={c} />
            <Note title={drafts?.length ? l.draftTitle : l.device}>
              {l.draftNote}
            </Note>
            <Group title={l.more}>
              <Row title={l.helpAccess} icon="help" to={() => go("help")} />
              <Row title={l.account} icon="layers" to="/login" />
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
          <Identity c={c} />
          {missing}
          <Group title={l.about}>
            <Row
              title={l.data}
              detail={l.dataSub}
              icon="users"
              to={() => go("data")}
            />
            <Row
              title={resources.length ? assigned : l.crews}
              detail={l.crewHint}
              icon="users"
              to={() => go("crews")}
            />
            <Row
              title={w.sites}
              detail={names}
              icon="sites"
              to={() => go("projects")}
            />
            <Row
              title={l.roleAccess}
              detail={l.rights}
              icon="task"
              to={() => go("powers")}
            />
          </Group>
        </>
      }
      side={
        <>
          <Group title={l.quick}>
            {notices}
            <Row
              title={w.results}
              detail={l.accepted + " · " + accepted + " / " + tasks.length}
              icon="chart"
              to={work("results")}
            />
            {forms}
          </Group>
          <Group title={l.helpSettings}>
            <Row title={l.contact} icon="users" to={() => go("contact")} />
            <Row title={l.login} icon="check" to={() => go("security")} />
            <Row title={l.settings} icon="settings" to={() => go("settings")} />
          </Group>
          <button className={s.danger} onClick={() => go("logout")}>
            {l.logout}
          </button>
        </>
      }
    />
  );
}
function About({ c }: { c: Context }) {
  const {
    place: { view },
    go,
    l,
    wh,
    profile: p,
    roleName,
    assigned,
    refresh,
    home,
  } = c;
  const account = (
    <Group>
      <Row title={l.data} icon="id" to={() => go("data")} />
      <Row title={l.roleAccess} icon="rights" to={() => go("powers")} />
      <Row title={l.login} icon="shield" to={() => go("security")} />
      <Row title={l.account} icon="user" to="/login" />
    </Group>
  );
  if (view === "data")
    return (
      <Columns
        c={c}
        main={
          <>
            <Group title={l.me}>
              <Pair title={l.name}>{p.name}</Pair>
              <Pair title={l.address}>{p.maskedEmail}</Pair>
              <Pair title={l.role}>{roleName}</Pair>
              <Pair title={l.company}>{p.organization}</Pair>
              <Pair title={wh ? l.warehouse : l.crews}>{assigned}</Pair>
            </Group>
            <button className={s.button} onClick={() => go("correct")}>
              {l.correct}
            </button>
          </>
        }
        side={
          <>
            <Note title={l.address}>{l.correction}</Note>
            <Group>
              <Row icon="rights" title={l.roleAccess} to={() => go("powers")} />
              <Row
                icon="help"
                title={l.visibility}
                to={() => go("visibility")}
              />
              <Row
                icon="lock"
                title={c.strings.changePassword}
                to={() => go("password")}
              />
              <Row icon="users" title={l.contact} to={() => go("contact")} />
            </Group>
          </>
        }
      />
    );
  if (view === "visibility")
    return (
      <Columns
        c={c}
        main={
          <>
            <Note title={l.roleAccess}>{l.visibleHelp}</Note>
            <Note title={l.device}>{l.draftNote}</Note>
            <Group>
              <Row title={l.lostAccess} icon="warn" to={() => go("change")} />
            </Group>
          </>
        }
        side={account}
      />
    );
  if (view === "change")
    return (
      <Columns
        c={c}
        main={
          <>
            <Note title={l.lostAccess} warn>
              {l.lostHelp}
            </Note>
            <Group>
              <Pair title={l.company}>{p.organization}</Pair>
              <Pair title={l.role}>{roleName}</Pair>
              <Pair title={l.area}>{assigned}</Pair>
            </Group>
            <button className={s.primary} onClick={refresh}>
              {l.checkScope}
            </button>
          </>
        }
        side={
          <>
            <Note title={l.director}>{l.contactDir}</Note>
            <Link className={s.button} href={home} prefetch={false}>
              {c.w.home}
            </Link>
          </>
        }
      />
    );
  if (view === "correct")
    return (
      <Columns
        c={c}
        main={
          <>
            <Note title={l.correct}>{l.correction}</Note>
            <Group>
              <Row title={l.identity} icon="id" to={() => go("identity")} />
              <Row title={l.lostAccess} icon="sites" to={() => go("change")} />
              <Row title={l.contact} icon="users" to={() => go("contact")} />
              <Row title={l.forgot} icon="lock" to={() => go("forgot")} />
            </Group>
          </>
        }
        side={<Note title={l.roleAccess}>{l.contactDir}</Note>}
      />
    );
  if (view === "identity" || view === "director")
    return (
      <Columns
        c={c}
        main={
          <>
            <Group title={l.me}>
              <Pair title={l.name}>{p.name}</Pair>
              <Pair title={l.address}>{p.maskedEmail}</Pair>
              <Pair title={l.company}>{p.organization}</Pair>
              <Pair title={l.area}>{assigned}</Pair>
            </Group>
            <Note title={l.director}>
              {view === "identity" ? l.correction : l.contactDir}
            </Note>
            {view === "identity" && (
              <Note title={l.data}>{l.verifyIdentity}</Note>
            )}
            <button className={s.primary} onClick={refresh}>
              {l.retry}
            </button>
          </>
        }
        side={
          <Group>
            <Row title={l.lostAccess} icon="rights" to={() => go("change")} />
            <Row title={l.data} icon="id" to={() => go("data")} />
            <Row title={l.forgot} icon="lock" to={() => go("forgot")} />
          </Group>
        }
      />
    );
  if (!wh && (view === "foreman" || view === "storekeeper" || view === "role"))
    return (
      <Columns
        c={c}
        main={
          <>
            <Group title={roleName}>
              <Pair title={l.crews}>{assigned}</Pair>
              <Pair title={c.w.sites}>{c.names}</Pair>
              {view === "foreman" &&
                Array.from(c.sites).map(([id, name]) => {
                  const contacts = new Set(
                    c.tasks
                      .filter((t) => t.projectId === id)
                      .map((t) => c.totals.get(t.id)?.foreman)
                      .filter(Boolean),
                  );
                  return (
                    <Row
                      key={id}
                      title={name}
                      detail={[...contacts].join(" · ") || l.lead}
                      icon="users"
                      to={() => go("project", id)}
                    />
                  );
                })}
            </Group>
            {view === "role" && <Note title={l.actions}>{l.brgHint}</Note>}
            {view !== "storekeeper" && (
              <Note title={l.lead}>{l.contactEng}</Note>
            )}
            {view !== "foreman" && (
              <Note title={l.warehouse}>{l.contactWh}</Note>
            )}
          </>
        }
        side={
          <Group title={l.documents}>
            {view !== "storekeeper" && (
              <>
                <Row title={c.w.mine} icon="task" to={c.work("mine")} />
                <Row
                  title={c.w.submissions}
                  icon="check"
                  to={c.work("submissions")}
                />
              </>
            )}
            <Row
              title={c.caption("supplies")}
              icon="box"
              to={c.stock("supplies")}
            />
            <Row
              title={c.caption("tools")}
              icon="tools"
              to={c.stock("tools")}
            />
            <Row title={l.requests} icon="doc" to={() => go("requests")} />
            <Row title={c.w.notices} icon="bell" to={c.inbox} />
            {view === "role" && (
              <Row
                title={l.visibility}
                icon="lock"
                to={() => go("visibility")}
              />
            )}
          </Group>
        }
      />
    );
  if (view === "contact")
    return (
      <Columns
        c={c}
        main={
          <>
            <Group>
              {!wh && (
                <>
                  <Row
                    title={l.lead}
                    detail={l.contactEng}
                    icon="users"
                    to={() => go("foreman")}
                  />
                  <Row
                    title={l.wh}
                    detail={l.contactWh}
                    icon="warehouse"
                    to={() => go("storekeeper")}
                  />
                </>
              )}
              <Row
                title={l.directorHelp}
                detail={l.contactDir}
                icon="rights"
                to={() => go("director")}
              />
              <Row title={l.lostAccess} icon="warn" to={() => go("change")} />
            </Group>
            <Note title={l.roleAccess}>{wh ? l.scopeHint : l.visibleHelp}</Note>
          </>
        }
        side={account}
      />
    );
  return (
    <Columns
      c={c}
      main={
        <>
          <Group title={l.helpAccess}>
            <Row title={l.contact} icon="users" to={() => go("contact")} />
            <Row title={l.lostAccess} icon="sites" to={() => go("change")} />
            <Row title={l.correct} icon="id" to={() => go("correct")} />
            <Row
              title={l.offlineWork}
              icon="wifi"
              to={() => go("connection")}
            />
            <Row title={l.lost} icon="shield" to={() => go("lost")} />
          </Group>
          <Note title={l.visibility}>{l.visibleHelp}</Note>
        </>
      }
      side={account}
    />
  );
}

function Quick({ c }: { c: Context }) {
  const {
    l,
    w,
    wh,
    profile,
    roleName,
    go,
    assigned,
    work,
    stock,
    caption,
    home,
    inbox,
    names,
  } = c;
  return (
    <Columns
      c={c}
      main={
        <>
          <Group title={profile.name}>
            <Pair title={l.role}>{roleName}</Pair>
            <Pair title={wh ? l.warehouse : l.crews}>{assigned}</Pair>
            <Pair title={wh ? l.date : w.sites}>{wh ? l.city : names}</Pair>
          </Group>
          <Group>
            {wh ? (
              <Row title={l.powers} icon="rights" to={() => go("powers")} />
            ) : (
              <Row title={w.results} icon="chart" to={work("results")} />
            )}
            {wh ? (
              <Row title={w.notices} icon="bell" detail={c.unread} to={inbox} />
            ) : (
              <Row title={caption("tools")} icon="tools" to={stock("tools")} />
            )}
            <Row title={w.drafts} icon="doc" to={() => go("drafts")} />
          </Group>
          <button className={s.primary} onClick={() => go("overview")}>
            {l.full}
          </button>
        </>
      }
      side={
        <>
          <Group>
            {wh ? (
              <>
                <Row title={l.shelf} icon="warehouse" to={() => go("work")} />
                <Row title={l.shift} icon="shift" to={() => go("shift")} />
                <Row title={l.display} icon="sun" to={() => go("display")} />
              </>
            ) : (
              <>
                <Row title={l.contact} icon="users" to={() => go("contact")} />
                <Row title={w.notices} icon="bell" to={inbox} />
              </>
            )}
          </Group>
          <Note title={wh ? l.checkScope : l.visibility}>
            {wh ? l.contactDir : l.visibleHelp}
          </Note>
          <Link prefetch={false} className={s.button} href={home}>
            {w.home}
          </Link>
        </>
      }
    />
  );
}

function Content({ c }: { c: Context }) {
  switch (c.place.view) {
    case "quick":
      return <Quick c={c} />;
    case "overview":
      return <Overview c={c} />;
    case "work":
    case "resource":
    case "projects":
    case "project":
    case "crews":
    case "requests":
    case "documents":
    case "custody":
    case "rule":
    case "powers":
    case "handover":
    case "shift":
      return <Work c={c} />;
    case "settings":
    case "display":
    case "language":
    case "date":
    case "device":
    case "connection":
    case "events":
    case "notifications":
      return <Preferences c={c} />;
    case "drafts":
    case "draft":
    case "delete":
    case "types":
      return <Drafts c={c} />;
    case "security":
    case "logout":
    case "all":
    case "password":
    case "lost":
    case "forgot":
      return <Security c={c} />;
    default:
      return <About c={c} />;
  }
}

export function Workspace({
  ctx: c,
  heading,
  notice,
}: {
  ctx: Context;
  heading: RefObject<HTMLHeadingElement | null>;
  notice: string | null;
}) {
  const {
    wh,
    l,
    w,
    profile,
    place: { view, id },
    since,
    assigned,
    roleName,
  } = c;
  const titles: Record<View, string> = {
    quick: l.title,
    overview: l.title,
    work: l.title,
    settings: l.title,
    security: wh ? l.title : l.login,
    data: l.data,
    correct: l.correct,
    crews: l.crews,
    projects: w.sites,
    contact: l.contact,
    foreman: l.lead,
    storekeeper: l.wh,
    director: l.directorHelp,
    identity: l.identity,
    role: l.roleDetails,
    events: l.events,
    powers: wh ? l.powers : l.roleAccess,
    rule: ruleTitle(c),
    visibility: l.visibility,
    documents: l.documents,
    custody: l.custody,
    requests: l.requests,
    shift: l.shift,
    handover: l.handover,
    display: l.display,
    language: l.language,
    date: l.date,
    notifications: w.notices,
    device: l.device,
    connection: l.connection,
    help: l.help,
    drafts: w.drafts,
    draft: l.draftCheck,
    delete: l.del,
    password: c.strings.changePassword,
    forgot: l.forgot,
    lost: l.lost,
    logout: wh ? l.logoutShort : l.logout,
    all: l.all,
    resource: c.resources.find((r) => r.id === id)?.name ?? l.assigned,
    project: c.sites.get(id ?? "") ?? l.sites,
    change: l.checkScope,
    types: l.draftTypes,
  };
  const root =
    view === "overview" ||
    view === "work" ||
    view === "settings" ||
    (wh && view === "security");
  return (
    <>
      <header className={s.top}>
        {view === "quick" ? (
          <Link
            prefetch={false}
            className={s.button}
            href={c.home}
            aria-label={l.back}
          >
            ‹
          </Link>
        ) : (
          !root && (
            <button type="button" onClick={c.back} aria-label={l.back}>
              ‹
            </button>
          )
        )}
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {titles[view]}
          </h1>
          <p>
            {root
              ? wh
                ? (c.resources.length ? assigned : profile.organization) +
                  " · " +
                  since
                : since + " · " + l.city
              : roleName + " · " + profile.organization}
          </p>
        </div>
      </header>
      {notice && (
        <p className={s.message} role="status">
          {notice}
        </p>
      )}
      <Content c={c} />
    </>
  );
}
