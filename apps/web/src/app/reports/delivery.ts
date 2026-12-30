import { access, AuthInterruption } from "../login/auth-request";
import type { Language } from "../work/labels";
import type { Result, Format } from "./model";
import { downloadSheet } from "./excel";
export type DeliveryState =
  | "queued"
  | "retrying"
  | "changed"
  | "ready"
  | "expiredFile"
  | "exhausted"
  | "waitingFile";
export function unwrap<T>(
  result: { ok: true; data: T } | { ok: false; status: number },
) {
  if (result.ok) return result.data;
  if ([401, 403].includes(result.status)) throw new AuthInterruption("denied");
  throw Error();
}
export async function exportFile(
  { page, query }: Result,
  kind: Format,
  commandKey: string,
  language: Language,
  signal: AbortSignal,
  progress: (message: DeliveryState) => void,
): Promise<DeliveryState> {
  const { tenantId } = query,
    frozen = { ...query, asOf: page.asOf };
  const current = unwrap(
    await access.queryReports({ ...frozen, export: kind }, signal),
  );
  signal.throwIfAborted();
  if (JSON.stringify(page) !== JSON.stringify(current)) return "changed";
  progress("queued");
  const job = unwrap(
    await access.delivery(
      {
        action: "EXPORT",
        commandKey,
        language,
        tenantId,
        query: frozen,
        format: kind === "PDF" ? "PDF" : "XLSX",
      },
      signal,
    ),
  );
  if (job.action !== "EXPORT") throw Error();
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, i < 3 ? 600 : 1500));
    signal.throwIfAborted();
    const res = unwrap(
      await access.delivery(
        { action: "DOWNLOAD", tenantId, jobId: job.id },
        signal,
      ),
    );
    signal.throwIfAborted();
    if (res.action !== "DOWNLOAD") throw Error();
    if (res.state === "READY" && res.content) {
      downloadSheet(page.report, res.format, res.content);
      return "ready";
    }
    if (res.state === "EXPIRED") return "expiredFile";
    if (res.state === "FAILED") return "exhausted";
    if (res.state !== "WAITING" && res.state !== "RETRY") throw Error();
    progress(res.state === "RETRY" ? "retrying" : "queued");
  }
  return "waitingFile";
}
