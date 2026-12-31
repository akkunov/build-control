import { useState } from "react";
import { Icon } from "@build-control/ui";
import { icon_save, icon_trash_2 } from "@build-control/ui/icons";
import { workLabels } from "../../work/labels";
import { type Operation as SupplyOp } from "../supply/commands";
import { dispatchKey, movementKey, equipmentKey } from "./draft-keys";
import { positionId, moveActions, toolActions } from "./model";
import { readDraft } from "../supply/editor";
import {
  extensionDraftKey,
  loanActions,
  type Model,
  type Operation,
} from "./model";
import s from "../../work/work.module.css";
import styles from "./desk.module.css";

type Draft = { key: string; title: string; resume?: () => void };

function listDrafts(
  m: Model,
  action: (() => void) | undefined,
  close: () => void,
  dispatch?: (op: SupplyOp) => void,
) {
  const { d, l, data } = m;
  const prefix = d.draftKey + ":";
  const entries: Draft[] = [];
  function add(key: string, title: string, resume?: () => void) {
    const fields = readDraft(key);
    if (!fields) return;
    const label = [title, fields.document, fields.reason]
      .filter(Boolean)
      .join(" · ");
    entries.push({
      key,
      title: label,
      ...(resume
        ? {
            resume: () => {
              close();
              resume();
            },
          }
        : {}),
    });
  }
  if (d.view !== "issue")
    add(d.draftKey, d.view === "tools" ? l.askTool : l.register, action);
  const open = (op: Operation) => () => m.open(op);
  add(
    prefix + "PREPARE",
    d.view === "tools" ? l.return : l.PREPARE,
    open({ kind: "PREPARE" }),
  );
  add(prefix + "REPORT_CASE", l.REPORT_CASE, open({ kind: "REPORT_CASE" }));
  add(
    prefix + "MISSING",
    l.lostTool,
    open({ kind: "REPORT_CASE", missing: true }),
  );
  if (d.view === "quarantine") {
    const start = prefix + "REPORT_CASE:";
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(start)) continue;
      const p = data.stockOptions?.find((x) => start + positionId(x) === key);
      const version = readDraft(key)?.positionVersion;
      add(
        key,
        l.REPORT_CASE,
        p && String(p.version) === version
          ? open({ kind: "REPORT_CASE", position: p })
          : undefined,
      );
    }
  }
  if (d.view === "issue" || d.view === "transfers" || d.view === "equipment") {
    const active = new Map<string, () => void>();
    for (const move of data.movements) {
      for (const op of moveActions(move)) {
        if ("move" in op) active.set(movementKey(d, op), open(op));
      }
    }
    if (d.view === "equipment") {
      for (const op of [
        ...data.equipment.flatMap((x) => toolActions(d, x)),
        ...data.loans.flatMap((x) => loanActions(d, x)),
      ]) {
        const key = equipmentKey(d, op);
        if (key) active.set(key, open(op));
      }
    }
    if (dispatch)
      for (const line of d.holds)
        for (const hold of line.holds) {
          if (hold.state === "ACTIVE" || hold.state === "PARTIAL_USED")
            active.set(dispatchKey(d, line, hold), () =>
              dispatch({ kind: "DISPATCH", line, hold }),
            );
        }
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(prefix)) continue;
      const kind = key.slice(prefix.length).split(":")[0];
      if (
        (d.view === "equipment" &&
          (kind === "REQUEST_RETURN" ||
            kind === "REGISTER_ASSET" ||
            kind === "REPORT_FAULT" ||
            kind === "INSPECT_ASSET" ||
            kind === "SEND_SERVICE" ||
            kind === "RETURN_SERVICE" ||
            kind === "RESTORE_ASSET" ||
            kind === "QUARANTINE_ASSET")) ||
        kind === "REPORT_MISMATCH" ||
        kind === "ACCEPT" ||
        kind === "ISOLATE" ||
        kind === "SHIP" ||
        kind === "DISPATCH"
      )
        add(key, kind === "DISPATCH" ? m.s.DISPATCH : l[kind], active.get(key));
    }
  }
  if (d.view === "tools") {
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(prefix + "REQUEST_EXTENSION:")) continue;
      const loan = data.loans.find((x) => extensionDraftKey(d, x) === key);
      const op =
        loan &&
        loanActions(d, loan).find((x) => x.kind === "REQUEST_EXTENSION");
      add(
        key,
        [l.requestExtension, loan?.name, loan?.number]
          .filter(Boolean)
          .join(" · "),
        op ? open(op) : undefined,
      );
    }
  }
  return entries;
}
export function Drafts({
  m,
  action,
  close,
  dispatch,
}: {
  m: Model;
  action?: () => void;
  dispatch?: (op: SupplyOp) => void;
  close: () => void;
}) {
  const { l, language } = m;
  const [confirm, ask] = useState<Draft>();
  const [notice, tell] = useState("");
  let items: Draft[];
  try {
    items = listDrafts(m, action, close, dispatch);
  } catch {
    return <p role="alert">{l.removeFailed}</p>;
  }
  function remove(item: Draft) {
    try {
      sessionStorage.removeItem(item.key);
      tell(workLabels[language].draftDeleted);
      ask(undefined);
    } catch {
      tell(l.removeFailed);
    }
  }
  if (confirm)
    return (
      <div className={styles.loan}>
        <h3>{l.removeConfirm}</h3>
        <p>{confirm.title}</p>
        <small>{l.removeHelp}</small>
        {notice && <p role="alert">{notice}</p>}
        <div className={s.actions}>
          <button onClick={() => ask(undefined)}>{l.cancel}</button>
          <button onClick={() => remove(confirm)}>{l.removeDraft}</button>
        </div>
      </div>
    );
  return (
    <>
      {notice && <p role="status">{notice}</p>}
      {items.length ? <small>{l.savedHere}</small> : <p>{l.emptyDraft}</p>}
      {items.map((item) => (
        <div key={item.key} className={styles.draft}>
          {item.resume ? (
            <button onClick={item.resume}>
              <Icon decorative icon={icon_save} size={16} />
              {item.title}
            </button>
          ) : (
            <p>
              {item.title} · {l.stale}
            </p>
          )}
          <button
            aria-label={l.removeDraft + " · " + item.title}
            onClick={() => {
              tell("");
              ask(item);
            }}
          >
            <Icon decorative icon={icon_trash_2} size={16} />
          </button>
        </div>
      ))}
    </>
  );
}
