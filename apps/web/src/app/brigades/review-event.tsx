import { returnedVolume } from "../projects/progress";
import { ConfirmReview } from "./acceptance/confirm";
import { useState } from "react";
import { DateField, displayDate } from "../date-field";
import { defectLabels } from "./defects";
import { reviewLabels } from "./board-labels";
import { reportWords } from "./submission";
import { ExpenseInput, type ExpenseDraft } from "./consumption";
import type {
  AssignmentActions,
  Page,
  Command,
} from "./use-assignment-actions";
import b from "./brigades.module.css";
import reviewStyle from "./review.module.css";
export function ReviewEvent({
  event: e,
  task: t,
  events,
  tenantId,
  crew: brigadeId,
  canReview,
  language,
  actions,
  focused = false,
}: {
  event: Page["events"][number];
  task: Page["tasks"][number];
  events: Page["events"];
  tenantId: string;
  crew: boolean;
  canReview: boolean;
  language: "ru" | "ky";
  actions: AssignmentActions;
  focused?: boolean;
}) {
  const [expenses, editExpenses] = useState<Record<string, ExpenseDraft[]>>({});
  const { transfer, proofs, notify } = actions;
  type Choice = Extract<Command, { kind: "SUBMIT" | "REVIEW" }>;
  const [choice, choose] = useState<Choice>();
  function run(command: Choice) {
    if (focused) choose(command);
    else void actions.run(command);
  }
  const rl = reviewLabels[language],
    dl = defectLabels[language],
    words = reportWords[language];
  const key = {
    tenantId,
    projectId: t.projectId,
    assignmentId: t.id,
    brigadeId: t.brigadeId,
    expectedVersion: t.version,
  };
  return (
    <>
      {choice && (
        <ConfirmReview
          choice={choice}
          task={t}
          language={language}
          quantity={e.submission?.quantity ?? e.decision?.returned ?? "0"}
          cancel={() => choose(undefined)}
          confirm={() => {
            choose(undefined);
            void actions.run(choice);
          }}
        />
      )}
      {e.decision && (
        <div className={reviewStyle.review}>
          <strong>
            {rl.review} · {rl.accepted} {e.decision.accepted} {t.unit}{" "}
            {e.decision.segment}
          </strong>
          {/[1-9]/.test(e.decision.returned) && (
            <p>
              {rl.returned} · {e.decision.returned} {t.unit} ·{" "}
              {e.decision.reason}
            </p>
          )}
          {brigadeId &&
            /[1-9]/.test(e.decision.returned) &&
            events.some(
              (x) =>
                x.submission?.id === e.decision?.submissionId &&
                !x.submission?.corrected,
            ) && (
              <form
                onSubmit={(ev) => {
                  ev.preventDefault();
                  if (!e.decision) return;
                  const f = new FormData(ev.currentTarget);
                  const extra = expenses[e.decision.submissionId] ?? [];
                  if (extra.some((x) => !x.confirmed || !x.reason.trim())) {
                    notify(words.invalid);
                    return;
                  }
                  void run({
                    ...key,
                    kind: "SUBMIT",
                    ...(extra.length
                      ? {
                          consumption: extra.map((x) => ({
                            materialId: x.materialId,
                            locationId: x.locationId,
                            sourceId: x.sourceId,
                            quantity: x.quantity.trim().replace(",", "."),
                            reason: x.reason.trim(),
                            confirmed: true as const,
                          })),
                        }
                      : {}),
                    commandKey: crypto.randomUUID(),
                    quantity: e.decision.returned,
                    correctionOf: e.decision.submissionId,
                    started: String(f.get("started")),
                    finished: String(f.get("finished")),
                    comment: String(f.get("comment")),
                    attachmentId: proofs[e.decision.submissionId] ?? null,
                  });
                }}
              >
                <ExpenseInput
                  ky={language === "ky"}
                  tenantId={tenantId}
                  assignmentId={t.id}
                  volume=""
                  rows={expenses[e.decision.submissionId] ?? []}
                  change={(rows) => {
                    const id = e.decision?.submissionId;
                    if (id)
                      editExpenses((prev) => ({
                        ...prev,
                        [id]: rows,
                      }));
                  }}
                />
                <label>
                  {rl.from}
                  <DateField required name="started" />
                </label>
                <label>
                  {rl.to}
                  <DateField required name="finished" />
                </label>
                <label>
                  {rl.comment}
                  <input required maxLength={1000} name="comment" />
                </label>
                <label>
                  {dl.proof}
                  {focused && <span data-picker="">{words.selectFile}</span>}
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(ev) => {
                      const file = ev.target.files?.[0];
                      if (file && e.decision)
                        void transfer(
                          t.id,
                          file,
                          "submission",
                          e.decision.submissionId,
                        );
                    }}
                  />
                </label>
                {proofs[e.decision.submissionId] && (
                  <small>{dl.attached}</small>
                )}
                <button className={b.primary}>
                  {rl.send} · {e.decision.returned} {t.unit}
                </button>
              </form>
            )}
        </div>
      )}
      {e.submission && (
        <div data-report={e.submission.id}>
          <strong>
            {e.submission.correctionOf && rl.again + " · "}
            {e.submission.reviewed ? rl.done : words.waiting} ·{" "}
            {e.submission.quantity} {t.unit}
          </strong>
          <p>
            {displayDate(e.submission.started)} —{" "}
            {displayDate(e.submission.finished)}
          </p>
          <p>{e.submission.comment}</p>
          {canReview && !e.submission.reviewed && (
            <ReviewForm
              focused={focused}
              labels={rl}
              quantity={e.submission.quantity}
              unit={t.unit}
              dl={dl}
              priorCritical={t.defects.some(
                (d) => d.id === e.submission?.correctionOf && !!d.action,
              )}
              photo={proofs[e.submission.id] ?? null}
              upload={(file) =>
                void transfer(
                  e.submission!.id,
                  file,
                  "defect",
                  e.submission!.id,
                )
              }
              onSave={(accepted, segment, reason, defect) =>
                void run({
                  ...key,
                  kind: "REVIEW",
                  commandKey: crypto.randomUUID(),
                  submissionId: e.submission!.id,
                  ...(defect ? { defect } : {}),
                  accepted,
                  segment,
                  reason,
                })
              }
            />
          )}
          {e.submission.attachmentId && (
            <button
              type="button"
              onClick={() =>
                void transfer(t.id, e.submission!.attachmentId!, "submission")
              }
            >
              {words.download}
            </button>
          )}
        </div>
      )}
    </>
  );
}
type Defect = NonNullable<Extract<Command, { kind: "REVIEW" }>["defect"]>;
function ReviewForm({
  focused,
  dl,
  upload,
  photo,
  priorCritical,
  labels: l,
  quantity,
  unit,
  onSave,
}: {
  focused: boolean;
  dl: typeof defectLabels.ru;
  upload: (file: File) => void;
  photo: string | null;
  priorCritical: boolean;
  labels: typeof reviewLabels.ru;
  quantity: string;
  unit: string;
  onSave: (
    accepted: string,
    segment: string,
    reason: string,
    defect: Defect | null,
  ) => void;
}) {
  const [critical, mark] = useState(priorCritical);
  const [mode, change] = useState("full");
  const [amountInput, editAmount] = useState("");
  const partial = amountInput.replace(",", ".");
  const remaining = returnedVolume(quantity, partial);
  const valid = mode !== "partial" || remaining !== null;
  return (
    <form
      className={reviewStyle.review}
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        const form = new FormData(e.currentTarget);
        const amount =
          mode === "full"
            ? quantity
            : mode === "partial"
              ? String(form.get("amount")).replace(",", ".")
              : "0";
        onSave(
          amount,
          String(form.get("acceptedSegment") ?? ""),
          String(form.get("reason") ?? ""),
          mode === "full"
            ? null
            : {
                due: String(form.get("due")),
                photo,
                action: critical ? String(form.get("action")) : null,
              },
        );
      }}
    >
      <label>
        {l.review}
        <select value={mode} onChange={(e) => change(e.target.value)}>
          <option value="full">{l.full}</option>
          <option value="partial">{l.partial}</option>
          <option value="reject">{l.reject}</option>
        </select>
      </label>
      {mode === "partial" && (
        <label>
          {l.amount} · {unit}
          <input
            required
            name="amount"
            inputMode="decimal"
            maxLength={128}
            value={amountInput}
            onChange={(e) => editAmount(e.target.value)}
            aria-invalid={!!amountInput && !valid}
          />
          <small>
            {l.range} {quantity} {unit}
          </small>
          <small aria-live="polite">
            {remaining
              ? l.remaining + " · " + remaining.replace(".", ",") + " " + unit
              : l.note}
          </small>
        </label>
      )}
      {mode !== "reject" && (
        <label>
          {l.segment}
          <input
            name="acceptedSegment"
            required
            maxLength={180}
            placeholder={l.example}
          />
        </label>
      )}
      {mode !== "full" && (
        <label>
          {l.reason}
          <input name="reason" required maxLength={1000} />
        </label>
      )}
      {mode !== "full" && (
        <>
          <label>
            {dl.due}
            <DateField required name="due" />
          </label>
          <label>
            {dl.photo}
            {focused && (
              <span data-picker="">
                {reportWords[l === reviewLabels.ru ? "ru" : "ky"].selectFile}
              </span>
            )}
            <input
              name="defectPhoto"
              type="file"
              accept="image/jpeg,image/png"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
              }}
            />
            {photo && <small>{dl.attached}</small>}
          </label>
          <label>
            <input
              type="checkbox"
              name="critical"
              checked={critical}
              disabled={priorCritical}
              onChange={(e) => mark(e.target.checked)}
            />
            {dl.critical}
          </label>
          {critical && (
            <>
              <p role="alert">{dl.urgent}</p>
              <label>
                {dl.action}
                <input name="action" maxLength={500} required />
              </label>
            </>
          )}
        </>
      )}
      <button className={b.primary} disabled={!valid}>
        {focused
          ? l.confirm
          : mode === "full"
            ? l.full
            : mode === "partial"
              ? l.partial
              : l.reject}
      </button>
    </form>
  );
}
