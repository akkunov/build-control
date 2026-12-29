import { useState } from "react";
import type { access } from "../login/auth-request";
import { DateField, displayDate } from "../date-field";
import { workLabels, type Language } from "../work/labels";
import { assignmentKey } from "./queue";
import { readAssignment, writeAssignment } from "./assignment-draft";
import b from "./brigades.module.css";

type Data = Extract<
  Awaited<ReturnType<typeof access.queryBrigades>>,
  { ok: true }
>["data"];
type Assignment = Extract<
  Parameters<typeof access.writeBrigade>[0],
  { kind: "ASSIGN" }
>;
type Props = {
  owner: string;
  tenantId: string;
  projectId: string;
  data: Data;
  language: Language;
  initialCrew: string;
  allowDraft: boolean;
  submit: (body: Assignment) => void;
  l: Record<
    | "crew"
    | "line"
    | "segment"
    | "qty"
    | "deadline"
    | "description"
    | "need"
    | "assign",
    string
  >;
};

function fields(form: HTMLFormElement) {
  const v = new FormData(form);
  const text = (key: string) => String(v.get(key) ?? "");
  return {
    crew: text("crew"),
    segment: text("segment"),
    qty: text("qty"),
    date: text("date"),
    description: text("description"),
    need: text("need"),
  };
}

export function AssignmentForm({
  owner,
  tenantId,
  projectId,
  data,
  language,
  initialCrew,
  allowDraft,
  submit,
  l,
}: Props) {
  const labels = workLabels[language];
  const [selection, select] = useState(
    () =>
      data.lines.find((r) => window.location.hash === "#assign-" + r.id)?.id ??
      data.lines[0]?.id,
  );
  const line = data.lines.find((r) => r.id === selection) ?? data.lines[0];
  const [message, notify] = useState("");
  const [reset, restart] = useState(0);
  const storageKey = (id: string) =>
    assignmentKey(owner, tenantId, projectId, id);
  const [draft, setDraft] = useState(() =>
    allowDraft && selection ? readAssignment(storageKey(selection)) : undefined,
  );
  if (!line) return null;
  const key = storageKey(line.id);
  const enabled = data.crews.filter((c) => c.enabled);
  const crew = initialCrew || draft?.crew || "";
  return (
    <form
      className={b.form}
      key={reset}
      onSubmit={(e) => {
        e.preventDefault();
        const values = fields(e.currentTarget);
        submit({
          kind: "ASSIGN",
          tenantId,
          projectId,
          commandKey: crypto.randomUUID(),
          lineId: line.id,
          revision: line.revision,
          brigadeId: values.crew,
          quantity: values.qty.replace(",", "."),
          description: values.description,
          ...(values.need.trim() ? { materialNeed: values.need } : {}),
          segment: values.segment,
          deadline: values.date,
        });
      }}
    >
      <label>
        {l.crew}
        <select
          key={initialCrew}
          defaultValue={enabled.some((c) => c.id === crew) ? crew : ""}
          name="crew"
          required
        >
          <option value="" disabled>
            {l.crew}
          </option>
          {enabled.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        {l.line}
        <select
          name="line"
          required
          value={line.id}
          onChange={(e) => {
            const next = allowDraft
              ? readAssignment(storageKey(e.target.value))
              : undefined;
            if (next || draft) restart((v) => v + 1);
            setDraft(next);
            select(e.target.value);
            notify("");
          }}
        >
          {data.lines.map((r) => (
            <option key={r.id} value={r.id}>
              {r.zone} · {language === "ky" ? (r.workKy ?? r.work) : r.work} ·{" "}
              {r.remaining} {r.unit} · {displayDate(r.deadline)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {l.segment}
        <input
          name="segment"
          required
          maxLength={180}
          defaultValue={draft?.segment}
        />
      </label>
      <label>
        {l.qty}
        <input
          name="qty"
          required
          inputMode="decimal"
          defaultValue={draft?.qty}
        />
      </label>
      <label>
        {l.deadline}
        <DateField name="date" required defaultValue={draft?.date ?? ""} />
      </label>
      <label>
        {l.description}
        <input
          name="description"
          maxLength={2000}
          required
          defaultValue={draft?.description}
        />
      </label>
      <label>
        {l.need}
        <input name="need" maxLength={2000} defaultValue={draft?.need} />
      </label>
      {draft && draft.revision !== line.revision && (
        <p role="alert">{labels.draftChanged}</p>
      )}
      <button>{l.assign}</button>
      {allowDraft && (
        <>
          <button
            type="button"
            onClick={(e) => {
              const form = e.currentTarget.form;
              if (!form) return;
              const next = { ...fields(form), revision: line.revision };
              if (writeAssignment(key, next)) {
                setDraft(next);
                notify(labels.draftSaved);
              } else notify(labels.draftError);
            }}
          >
            {labels.saveDraft}
          </button>
          {draft && (
            <button
              type="button"
              onClick={() => {
                if (writeAssignment(key)) {
                  setDraft(undefined);
                  restart((v) => v + 1);
                  notify(labels.draftDeleted);
                } else notify(labels.draftError);
              }}
            >
              {labels.deleteDraft}
            </button>
          )}
          {message && <p role="status">{message}</p>}
        </>
      )}
    </form>
  );
}
