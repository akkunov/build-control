import { useState, useEffect } from "react";
import Link from "next/link";
import { ThemeControl } from "../theme-control";
import { LanguageControl } from "../language-control";
import { checkDraft, selectSheet, type Check, type Draft } from "./drafts";
import type { Context } from "./model";
import { warehouseLabels } from "../inbox/warehouse-copy";
import { needsAction } from "../inbox/warehouse-events";
import { Columns, Group, Note, Pair, Row } from "./parts";
import s from "./profile.module.css";

export function Preferences({ c }: { c: Context }) {
  const {
    l,
    w,
    wh,
    place: { view },
    go,
    refresh,
    strings,
    preference,
    theme,
    language,
    since,
  } = c;
  const help = (
    <Group title={l.help}>
      <Row title={l.probe} icon="wifi" to={() => go("connection")} />
      <Row title={l.helpAccess} icon="help" to={() => go("help")} />
      <Row title={l.login} icon="shield" to={() => go("security")} />
      <Row title={l.data} icon="users" to={() => go("data")} />
    </Group>
  );
  const notices = (
    <Row
      title={w.notices}
      icon="bell"
      detail={c.unread}
      to={() => go("notifications")}
    />
  );
  const drafts = (
    <Row
      title={w.drafts}
      detail={c.draftLabel}
      icon="doc"
      to={() => go("drafts")}
    />
  );
  const clock = (
    <Row
      title={l.date}
      detail={l.city + " · UTC+6"}
      icon="clock"
      to={() => go("date")}
    />
  );
  const device = (
    <>
      <Group title={l.device}>
        {drafts}
        <Row
          title={l.connection}
          detail={since}
          icon="check"
          to={() => go("connection")}
        />
      </Group>
    </>
  );
  if (view === "settings")
    return (
      <Columns
        c={c}
        main={
          <>
            <Group title={wh ? l.interface : l.view}>
              <Row
                title={l.display}
                detail={theme[preference]}
                icon={wh ? "sun" : "moon"}
                to={() => go("display")}
              />
              <Row
                title={l.language}
                detail={l.languageName}
                icon={wh ? "language" : "doc"}
                to={() => go("language")}
              />
              {wh ? clock : notices}
            </Group>
            {wh ? (
              <Group title={l.sync}>
                {notices}
                <Row
                  title={l.local}
                  icon="save"
                  detail={c.draftLabel}
                  to={() => go("device")}
                />
              </Group>
            ) : (
              <Group title={l.me}>
                <Row
                  title={l.login}
                  detail={l.securityHint}
                  icon="check"
                  to={() => go("security")}
                />
                <Row
                  title={l.roleAccess}
                  detail={c.roleName + " · " + c.assigned}
                  icon="users"
                  to={() => go("powers")}
                />
                <Row
                  title={l.visibility}
                  detail={l.rights}
                  icon="task"
                  to={() => go("visibility")}
                />
              </Group>
            )}
            {wh && (
              <Link href={c.inbox} className={s.primary} prefetch={false}>
                {l.openInbox}
              </Link>
            )}
          </>
        }
        side={
          <>
            {wh ? (
              <>
                {help}
                <Note title={l.device}>{l.systemHint}</Note>
              </>
            ) : (
              <>
                {device}
                <Group>
                  <Row icon="help" title={l.help} to={() => go("help")} />
                  <Row
                    title={l.contact}
                    icon="users"
                    to={() => go("contact")}
                  />
                  <Row title={l.data} icon="users" to={() => go("data")} />
                </Group>
                <button className={s.danger} onClick={() => go("logout")}>
                  {l.logout}
                </button>
              </>
            )}
          </>
        }
      />
    );
  if (view === "events")
    return (
      <Columns
        c={c}
        main={
          <>
            {!wh && <Note title={l.answers}>{l.answersHint}</Note>}
            <Note title={l.deliveries}>{l.deliveriesHint}</Note>
            <Note title={l.tools} warn>
              {l.safe}
            </Note>
            <Link
              prefetch={false}
              href={c.inbox + "#unread"}
              className={s.primary}
            >
              {l.unread}
            </Link>
          </>
        }
        side={
          <Group>
            <Row title={l.openInbox} icon="bell" to={c.inbox} />
            <Row
              title={l.tools}
              icon="tools"
              to={c.stock(wh ? "equipment" : "tools")}
            />
            {wh ? (
              <Row title={l.shift} icon="shift" to={() => go("shift")} />
            ) : (
              <Row title={l.requests} icon="doc" to={() => go("requests")} />
            )}
          </Group>
        }
      />
    );
  if (view === "notifications")
    return (
      <Columns
        c={c}
        main={
          <>
            <Group title={w.notices}>
              <Row title={l.events} icon="task" to={() => go("events")} />
              <Row
                title={l.unread}
                tag={String(c.profile.unread)}
                icon="bell"
                to={c.inbox + "#unread"}
              />
              {wh && c.profile.warehouseEvents && (
                <>
                  <Row
                    title={warehouseLabels[language].action}
                    tag={String(
                      c.profile.warehouseEvents.filter(needsAction).length,
                    )}
                    icon="shift"
                    to={c.inbox + "#action"}
                  />
                  <Row
                    title={warehouseLabels[language].read}
                    tag={String(
                      c.profile.warehouseEvents.filter((n) => n.read).length,
                    )}
                    icon="doc"
                    to={c.inbox + "#read"}
                  />
                </>
              )}
              <Row title={l.openInbox} icon="doc" to={c.inbox} />
            </Group>
            {wh && c.profile.warehouseEvents?.some((n) => n.urgent) && (
              <Note title={warehouseLabels[language].urgent} warn>
                {warehouseLabels[language].warning}
              </Note>
            )}
            {wh && (
              <Row title={l.shift} icon="warehouse" to={() => go("shift")} />
            )}
            <Note title={w.notices}>{l.eventHint}</Note>
          </>
        }
        side={help}
      />
    );
  if (view === "connection" || view === "device")
    return (
      <Columns
        c={c}
        main={
          <>
            <Group title={l.online}>
              <Pair title={l.updated}>{since}</Pair>
              <Pair title={l.company}>{c.profile.organization}</Pair>
              <Pair title={l.area}>{c.assigned}</Pair>
            </Group>
            <button className={s.primary} onClick={refresh}>
              {l.probe}
            </button>
            <Note title={l.offlineWork}>{l.offlineHint}</Note>
          </>
        }
        side={
          <>
            <Group>
              {drafts}
              {notices}
            </Group>
            <Note title={l.device}>{l.draftNote}</Note>
          </>
        }
      />
    );
  return (
    <Columns
      c={c}
      main={
        <>
          {view === "date" ? (
            <Group>
              <Pair title={l.city}>{since}</Pair>
              <Pair title={l.date}>{l.timeZone}</Pair>
            </Group>
          ) : (
            <div className={s.control}>
              {view === "display" ? (
                <ThemeControl
                  initial={preference}
                  label={l.display}
                  options={theme}
                  onChange={c.changeTheme}
                />
              ) : (
                <LanguageControl
                  language={language}
                  label={l.language}
                  error={strings.languageError}
                />
              )}
            </div>
          )}
          <Note title={l.device}>
            {view === "display" ? l.systemHint : l.timeHint}
          </Note>
          <button className={s.button} onClick={() => go("settings")}>
            {l.settings}
          </button>
        </>
      }
      side={
        <Group>
          {view !== "date" && clock}
          {view !== "display" && (
            <Row icon="sun" title={l.display} to={() => go("display")} />
          )}
          {view !== "language" && (
            <Row icon="language" title={l.language} to={() => go("language")} />
          )}
          {notices}
        </Group>
      }
    />
  );
}

function DraftPreview({ c, d }: { c: Context; d: Draft }) {
  const { l, go, profile } = c;
  const [check, set] = useState<Check | "error">(),
    [rev, retry] = useState(0);
  const { key, blocked, house, view } = d;
  useEffect(() => {
    const ac = new AbortController();
    void checkDraft(profile, { key, blocked, house, view }, ac.signal)
      .then((data) => {
        if (!ac.signal.aborted) set(data);
      })
      .catch(() => {
        if (!ac.signal.aborted) set("error");
      });
    return () => ac.abort();
  }, [profile, key, blocked, house, view, rev]);
  if (!check) return <p role="status">{l.loading}</p>;
  if (check === "error")
    return (
      <>
        <p role="alert">{l.error}</p>
        <button
          className={s.button}
          onClick={() => {
            set(undefined);
            retry((v) => v + 1);
          }}
        >
          {l.retry}
        </button>
      </>
    );
  return (
    <>
      <Group title={view === "submissions" ? c.w.submissions : c.caption(view)}>
        {d.scope && <Pair title={l.area}>{d.scope}</Pair>}
        {check.document && <Pair title={l.document}>{check.document}</Pair>}
        {check.material && <Pair title={l.material}>{check.material}</Pair>}
        {check.location && <Pair title={l.location}>{check.location}</Pair>}
        {check.quantity && <Pair title={l.quantity}>{check.quantity}</Pair>}
      </Group>
      <Note title={l.draftCheck} warn={check.status !== "ready"}>
        {check.status === "ready" ? l.draftWarn : l[check.status]}
      </Note>
      {check.status === "recorded" ? (
        <Link
          className={s.primary}
          href={c.stock("receipts") + "#posted"}
          prefetch={false}
        >
          {l.journal}
        </Link>
      ) : (
        check.status !== "draftGone" && (
          <Link
            className={s.primary}
            href={d.href}
            prefetch={false}
            onClick={(e) => {
              try {
                selectSheet(profile, d);
              } catch {
                e.preventDefault();
                set("error");
              }
            }}
          >
            {check.status === "draftConflict" && view !== "submissions"
              ? c.caption(view)
              : l.continue}
          </Link>
        )
      )}
      <button className={s.danger} onClick={() => go("delete", d.key)}>
        {c.w.deleteDraft}
      </button>
    </>
  );
}
export function Drafts({ c }: { c: Context }) {
  const {
    l,
    w,
    go,
    place: { view, id },
    back,
    drafts,
    wh,
    caption,
    deleted,
  } = c;
  const [failed, fail] = useState(false);
  const d = drafts?.find((x) => x.key === id);
  const side = (
    <>
      <Note title={l.device}>{l.draftNote}</Note>
      <Group>
        {view !== "types" && (
          <Row title={l.draftTypes} icon="layers" to={() => go("types")} />
        )}
        <Row title={l.connection} icon="wifi" to={() => go("connection")} />
        <Row title={l.logout} icon="exit" to={() => go("logout")} />
      </Group>
    </>
  );
  if (view === "types")
    return (
      <Columns
        c={c}
        main={
          <Group title={l.draftTypes}>
            {wh ? (
              <>
                <Row
                  icon="receive"
                  title={caption("receipts")}
                  to={c.stock("receipts") + "#drafts"}
                />
                <Row
                  icon="count"
                  title={caption("inventory")}
                  to={c.stock("inventory")}
                />
                <Row
                  icon="moves"
                  title={caption("transfers")}
                  to={c.stock("transfers") + "#drafts"}
                />
                <Row
                  icon="tools"
                  title={caption("equipment")}
                  to={c.stock("equipment") + "#drafts"}
                />
                <Row
                  icon="shield"
                  title={caption("quarantine")}
                  to={c.stock("quarantine") + "#drafts"}
                />
              </>
            ) : (
              <>
                <Row
                  icon="task"
                  title={w.submissions}
                  to={c.work("submissions")}
                />
                <Row
                  icon="box"
                  title={caption("supplies")}
                  to={c.stock("supplies")}
                />
                <Row
                  icon="tools"
                  title={caption("tools")}
                  to={c.stock("tools") + "#drafts"}
                />
              </>
            )}
          </Group>
        }
        side={side}
      />
    );
  if (d && view === "delete")
    return (
      <Columns
        c={c}
        main={
          <>
            <Note
              title={d.view === "submissions" ? w.submissions : caption(d.view)}
              warn
            >
              {l.deleteHint}
            </Note>
            {failed && <p role="alert">{l.draftUnavailable}</p>}
            <button className={s.button} onClick={back}>
              {l.cancel}
            </button>
            <button
              className={s.danger}
              onClick={() => {
                try {
                  sessionStorage.removeItem(d.key);
                  deleted();
                } catch {
                  fail(true);
                }
              }}
            >
              {l.remove}
            </button>
          </>
        }
        side={side}
      />
    );
  if (d && view === "draft")
    return (
      <Columns
        c={c}
        main={<DraftPreview key={d.key} c={c} d={d} />}
        side={side}
      />
    );
  return (
    <Columns
      c={c}
      main={
        drafts?.length ? (
          <Group title={l.device}>
            {drafts.map((d, i) => (
              <Row
                key={d.key}
                title={
                  (d.view === "submissions" ? w.submissions : caption(d.view)) +
                  " · " +
                  (i + 1)
                }
                icon={d.view === "receipts" ? "receive" : "doc"}
                detail={d.blocked ? l.draftGone : (d.scope ?? l.draftOpen)}
                to={() => go("draft", d.key)}
              />
            ))}
          </Group>
        ) : (
          <Note title={drafts ? w.workDrafts : l.draftUnavailable}>
            {l.draftWarn}
          </Note>
        )
      }
      side={side}
    />
  );
}
