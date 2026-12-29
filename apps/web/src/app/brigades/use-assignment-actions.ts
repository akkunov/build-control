import { useRef, useState, useEffect } from "react";
import { access } from "../login/auth-request";
import { attachmentClient } from "@build-control/api-client/attachments";
import { brigadeCommand } from "@build-control/contracts/access";
import { writeAssignment } from "./assignment-draft";
import { assignmentKey } from "./queue";
import type { ru } from "./board-labels";
export type Page = Extract<
  Awaited<ReturnType<typeof access.queryBrigades>>,
  { ok: true }
>["data"];
export type Command = Parameters<typeof access.writeBrigade>[0];
export type Scope = {
  tenantId: string;
  projectId?: string;
  brigadeId?: string;
};

export async function assignmentDetail(
  scope: Scope,
  assignmentId: string,
  signal: AbortSignal,
) {
  const events: Page["events"] = [];
  let task: Page["tasks"][number] | undefined;
  for (;;) {
    const before = events.at(-1)?.version;
    const r = await access.queryBrigades(
      { ...scope, assignmentId, ...(before ? { before } : {}) },
      signal,
    );
    signal.throwIfAborted();
    if (!r.ok || !r.data.tasks[0] || r.data.tasks[0].id !== assignmentId)
      throw Error();
    task ??= r.data.tasks[0];
    if (task.version !== r.data.tasks[0].version) throw Error();
    events.push(...r.data.events);
    if (r.data.events.length < 50) return { task, events };
  }
}
export function useAssignmentActions(
  owner: string,
  scope: Scope,
  l: typeof ru,
  saved: () => void,
  fail: () => void,
) {
  const [proofs, remember] = useState<Record<string, string>>({});
  const [busy, wait] = useState(false),
    [message, notify] = useState(""),
    [history, show] = useState<{ id: string; events: Page["events"] }>();
  const controller = useRef<AbortController | null>(null),
    retry = useRef<{ payload: string; key: string } | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    controller.current = ac;
    return () => ac.abort();
  }, [scope]);
  async function run(body: Command | string) {
    const signal = controller.current?.signal;
    if (!signal || busy) return;
    wait(true);
    notify("");
    try {
      if (typeof body === "string") {
        const { events } = await assignmentDetail(scope, body, signal);
        show({ id: body, events });
        return;
      }
      if (!brigadeCommand.safeParse(body).success) {
        notify(l.invalid);
        return;
      }
      const payload = JSON.stringify({ ...body, commandKey: null });
      if (retry.current?.payload !== payload)
        retry.current = { payload, key: body.commandKey };
      const result = await access
        .writeBrigade({ ...body, commandKey: retry.current.key }, signal)
        .catch(() => null);
      if (!result) {
        notify(l.unknown);
        return;
      }
      if (!result.ok) {
        if (result.status === 422 || result.status === 409) {
          notify(result.status === 409 ? l.conflict : l.invalid);
          return;
        }
        throw Error();
      }
      if (body.kind === "ASSIGN")
        writeAssignment(
          assignmentKey(owner, body.tenantId, body.projectId, body.lineId),
        );
      retry.current = null;
      saved();
      notify(l.saved);
    } catch {
      if (!signal.aborted) {
        fail();
        notify(l.fail);
      }
    } finally {
      wait(false);
    }
  }
  async function transfer(
    taskId: string,
    target: File | string,
    kind: "assignment" | "submission" | "defect" = "assignment",
    proofKey?: string,
  ) {
    const signal = controller.current?.signal;
    if (!signal || busy) return;
    wait(true);
    notify("");
    const api = attachmentClient((path, options) =>
      fetch(path, {
        ...options,
        credentials: "same-origin",
        redirect: "error",
        cache: "no-store",
      }),
    );
    const parent = {
      tenantId: scope.tenantId,
      kind,
      parentId: taskId,
    };
    try {
      if (typeof target === "string") {
        const result = await api.download(parent, target, signal);
        if (!result.ok) throw Error();
        const link = document.createElement("a");
        const url = URL.createObjectURL(result.data);
        link.href = url;
        link.download =
          target +
          "." +
          (result.data.type === "application/pdf"
            ? "pdf"
            : result.data.type === "image/png"
              ? "png"
              : "jpg");
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        const digest = await crypto.subtle.digest(
          "SHA-256",
          await target.arrayBuffer(),
        );
        const hash = Array.from(new Uint8Array(digest), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        const result = await api.upload(
          parent,
          target,
          hash,
          crypto.randomUUID(),
          signal,
        );
        if (!result.ok) throw Error();
        if (result.data.state === "quarantined") {
          notify(l.quarantine);
          return;
        }
        if (proofKey) {
          remember((old) => ({ ...old, [proofKey]: result.data.id }));
          notify(l.saved);
          return;
        }
        saved();
        notify(l.saved);
      }
    } catch {
      notify(l.fail);
    } finally {
      wait(false);
    }
  }

  return { busy, wait, message, notify, history, show, run, transfer, proofs };
}
export type AssignmentActions = ReturnType<typeof useAssignmentActions>;
