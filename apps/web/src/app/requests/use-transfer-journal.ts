import { useEffect, useRef, useState } from "react";
import { access } from "../login/auth-request";
type Action = Extract<
  Parameters<typeof access.writeTransfers>[0],
  {
    kind:
      | "AUTHORIZE"
      | "ASSIGN_REVIEWER"
      | "DECIDE_CASE"
      | "POST_CASE"
      | "CLOSE_CASE"
      | "REPORT_FAULT"
      | "SCHEDULE_INSPECTION"
      | "INSPECT_ASSET";
  }
>;
type Rows = Extract<
  Awaited<ReturnType<typeof access.queryTransfers>>,
  { ok: true }
>["data"];
export function useTransferJournal(tenantId: string) {
  const [rows, setRows] = useState<Rows>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"stale" | "saved" | "error">();
  const [retry, setRetry] = useState<Action>();
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  async function load(command?: Action) {
    if (busy) return;
    ref.current?.abort();
    const controller = new AbortController();
    ref.current = controller;
    const { signal } = controller;
    setBusy(true);
    setNotice(undefined);
    try {
      if (command) {
        setRetry(command);
        const res = await access.writeTransfers(command, signal);
        if (signal.aborted) return;
        if (!res.ok && res.status >= 500) throw Error();
        setRetry(undefined);
        setNotice(res.ok ? "saved" : "stale");
      }
      const res = await access.queryTransfers({ tenantId }, signal);
      if (signal.aborted) return;
      if (!res.ok) throw Error();
      setRows(res.data);
      setRetry(undefined);
    } catch {
      if (!signal.aborted) {
        setRows(undefined);
        setNotice("error");
      }
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  return { rows, busy, notice, retry, load };
}
