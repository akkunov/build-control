import { useState } from "react";
import { Icon } from "@build-control/ui";
import { icon_save, icon_trash_2 } from "@build-control/ui/icons";
import { workLabels } from "../../work/labels";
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

function listDrafts(m: Model, action: () => void, close: () => void) {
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
}: {
  m: Model;
  action: () => void;
  close: () => void;
}) {
  const { l, language } = m;
  const [confirm, ask] = useState<Draft>();
  const [notice, tell] = useState("");
  let items: Draft[];
  try {
    items = listDrafts(m, action, close);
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
