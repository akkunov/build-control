import { useEffect, useId, useRef } from "react";
import { displayDate } from "../../date-field";
import { returnedVolume } from "../../projects/progress";
import { join, type Language } from "../../work/labels";
import { reviewLabels } from "../board-labels";
import type { Command, Page } from "../use-assignment-actions";
import { quantity as volume } from "../index/model";
import { defectLabels } from "../defects";
import s from "../../work/work.module.css";
import a from "./review.module.css";
import c from "../index/lists.module.css";
type Choice = Extract<Command, { kind: "SUBMIT" | "REVIEW" }>;
export function ConfirmReview({
  task,
  choice,
  language,
  quantity,
  cancel,
  confirm,
  send,
  filename,
}: {
  task: Page["tasks"][number];
  choice: Choice;
  language: Language;
  quantity: string;
  cancel: () => void;
  confirm: () => void;
  send?: string;
  filename?: string;
}) {
  const modal = useRef<HTMLDialogElement>(null),
    label = useId();
  const l = reviewLabels[language],
    d = defectLabels[language],
    unit = task.unit;
  const back =
    choice.kind === "REVIEW"
      ? choice.accepted === "0"
        ? quantity
        : returnedVolume(quantity, choice.accepted)
      : null;
  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={modal}
      className={c.dialog + " " + a.confirm}
      aria-labelledby={label}
      onCancel={cancel}
    >
      <h2 id={label}>
        {choice.kind === "REVIEW"
          ? l.confirm
          : choice.correctionOf
            ? l.confirmFix
            : l.preview}
      </h2>
      <p>{join(task.project, task.zone, task.segment, task.brigade)}</p>
      {choice.kind === "REVIEW" ? (
        <>
          <div className={s.spread}>
            <strong>{l.accepted}</strong>
            <strong>{volume(choice.accepted, unit)}</strong>
          </div>
          {choice.segment && <p>{choice.segment}</p>}
          {back && (
            <>
              <div className={s.spread}>
                <strong>{l.remaining}</strong>
                <strong>{volume(back, unit)}</strong>
              </div>
              <p>{choice.reason}</p>
            </>
          )}
          {choice.defect && (
            <>
              <p>{join(d.due, displayDate(choice.defect.due))}</p>
              <p>{choice.defect.action}</p>
              {choice.defect.photo && <p>{d.attached}</p>}
            </>
          )}
        </>
      ) : (
        <>
          <strong>{volume(choice.quantity, unit)}</strong>
          <p>
            {displayDate(choice.started)} — {displayDate(choice.finished)}
          </p>
          <p>{choice.comment}</p>
          {choice.consumption?.map((item, i) => (
            <p key={i}>{join(item.quantity.replace(".", ","), item.reason)}</p>
          ))}
          {(filename || choice.attachmentId) && <p>{filename || d.attached}</p>}
        </>
      )}
      <div className={s.actions}>
        <button type="button" onClick={cancel}>
          {l.edit}
        </button>
        <button type="button" className={s.primary} onClick={confirm}>
          {send ??
            (choice.kind === "SUBMIT"
              ? l.send
              : choice.accepted === "0"
                ? l.reject
                : back
                  ? l.partial
                  : l.full)}
        </button>
      </div>
    </dialog>
  );
}
