import { useEffect, useRef, useState } from "react";
import { attachmentClient } from "@build-control/api-client/attachments";
import type { Dispute, Model } from "./model";
import { quarantineLabels } from "./quarantine-labels";
import styles from "./quarantine.module.css";
const api = attachmentClient((path, opts) =>
  fetch(path, {
    ...opts,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
  }),
);
const types = ["image/jpeg", "image/png", "application/pdf"];
export function Evidence({
  m,
  record,
  files,
  onSaved,
}: {
  m: Model;
  record: Dispute;
  files: Dispute["attachments"];
  onSaved: (files: Dispute["attachments"]) => void;
}) {
  return (
    <FileEvidence
      language={m.language}
      tenantId={m.d.tenantId}
      kind="stockCase"
      record={record}
      files={files}
      onSaved={onSaved}
      offline={m.l.offline}
      title={quarantineLabels[m.language].evidence}
      saved={quarantineLabels[m.language].saved}
    />
  );
}

export function FileEvidence({
  language,
  tenantId,
  kind,
  record,
  files,
  onSaved,
  offline,
  title,
  saved,
  onBusy,
}: {
  language: "ru" | "ky";
  tenantId: string;
  kind: "stockCase" | "invoice";
  record: Pick<Dispute, "id" | "canAttach">;
  files: Dispute["attachments"];
  onSaved: (files: Dispute["attachments"]) => void;
  offline: string;
  title: string;
  saved: string;
  onBusy?: (active: boolean) => void;
}) {
  const q = quarantineLabels[language];
  const [pending, select] = useState<{ file: File; key: string }>();
  const [note, tell] = useState("");
  const [error, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const parent = {
    tenantId,
    kind,
    parentId: record.id,
  };
  async function send(id?: string) {
    if (controller.current) return;
    const task = new AbortController();
    const { signal } = task;
    controller.current = task;
    setBusy(true);
    onBusy?.(true);
    tell("");
    warn("");
    try {
      if (!navigator.onLine) {
        warn(offline);
        return;
      }
      if (id) {
        const r = await api.download(parent, id, signal);
        if (!r.ok) {
          if ([401, 403, 404].includes(r.status)) location.reload();
          throw Error();
        }
        if (signal.aborted) return;
        const link = document.createElement("a");
        const url = URL.createObjectURL(r.data);
        link.href = url;
        link.download =
          id +
          "." +
          (r.data.type === "image/png"
            ? "png"
            : r.data.type === "image/jpeg"
              ? "jpg"
              : "pdf");
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        return;
      }
      if (!pending) return;
      const { file, key } = pending;
      if (!file.size || !types.includes(file.type)) {
        warn(q.unavailable);
        return;
      }
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
        ),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      if (signal.aborted) return;
      const result = await api.upload(parent, file, digest, key, signal);
      if (signal.aborted) return;
      if (!result.ok) {
        if ([401, 403, 404].includes(result.status)) location.reload();
        if ([422, 413, 415].includes(result.status)) {
          warn(q.unavailable);
          return;
        }
        throw Error();
      }
      select(undefined);
      if (input.current) input.current.value = "";
      if (result.data.state !== "available") {
        warn(q.unavailable);
        return;
      }
      if (!files.some((f) => f.id === result.data.id))
        onSaved([...files, { id: result.data.id, mediaType: file.type }]);
      tell(saved);
    } catch {
      if (!signal.aborted) warn(q.failure);
    } finally {
      controller.current = null;
      if (!signal.aborted) {
        setBusy(false);
        onBusy?.(false);
      }
    }
  }
  if (!record.canAttach && !files.length) return null;
  return (
    <div className={styles.files} data-case-files="" aria-busy={busy}>
      <strong>
        {title} · {files.length}
      </strong>
      {files.map((f, i) => (
        <button
          type="button"
          key={f.id}
          disabled={busy}
          onClick={() => void send(f.id)}
          data-download-evidence=""
        >
          {q.download} · {f.mediaType.split("/")[1]?.toUpperCase()} {i + 1}
        </button>
      ))}
      {record.canAttach && (
        <>
          <label className={styles.picker}>
            <span>{q.file}</span>
            {pending && <span>{pending.file.name}</span>}
            <input
              ref={input}
              type="file"
              accept={types.join(",")}
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                warn("");
                tell("");
                select(file ? { file, key: crypto.randomUUID() } : undefined);
              }}
            />
          </label>
          {pending && (
            <button
              type="button"
              disabled={busy}
              data-attach-evidence=""
              onClick={() => void send()}
            >
              {busy ? q.busy : error ? q.retry : q.upload}
            </button>
          )}
        </>
      )}
      {note && <p role="status">{note}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
