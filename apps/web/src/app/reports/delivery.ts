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
  | "tooLarge"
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
  const verified = await access.queryReports(
    { ...frozen, export: kind },
    signal,
  );
  if (!verified.ok && verified.status === 409) return "changed";
  const current = unwrap(verified);
  signal.throwIfAborted();
  if (JSON.stringify(page) !== JSON.stringify(current)) return "changed";
  return deliverFile(
    {
      action: "EXPORT",
      commandKey,
      language,
      tenantId,
      query: frozen,
      format: kind === "PDF" ? "PDF" : "XLSX",
    },
    page.report,
    signal,
    progress,
  );
}
type Request = Extract<
  Parameters<typeof access.delivery>[0],
  { action: "EXPORT" }
>;
type Response = Extract<
  Awaited<ReturnType<typeof access.delivery>>,
  { ok: true }
>["data"];
export type PrintForm = NonNullable<
  Extract<Response, { action: "DOWNLOAD" }>["form"]
>;
export async function deliverFile(
  request: Request,
  filename: string,
  signal: AbortSignal,
  progress: (state: DeliveryState) => void,
  print?: (form: PrintForm) => void,
): Promise<DeliveryState> {
  const { tenantId } = request;
  const changed = (status: number) =>
    status === 409 || (status === 404 && "document" in request.query);
  progress("queued");
  const queued = await access.delivery(request, signal);
  signal.throwIfAborted();
  if (!queued.ok && changed(queued.status)) return "changed";
  const job = unwrap(queued);
  if (job.action !== "EXPORT") throw Error();
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, i < 3 ? 600 : 1500));
    signal.throwIfAborted();
    const reply = await access.delivery(
      {
        action: "DOWNLOAD",
        tenantId,
        jobId: job.id,
        ...(print ? { forPrint: true } : {}),
      },
      signal,
    );
    if (!reply.ok && changed(reply.status)) return "changed";
    const res = unwrap(reply);
    signal.throwIfAborted();
    if (res.action !== "DOWNLOAD" || res.format !== request.format)
      throw Error();
    if (res.state === "READY") {
      if (print && res.form) print(res.form);
      else if (!print && res.content)
        downloadSheet(filename, res.format, res.content);
      else throw Error();
      return "ready";
    }
    if (res.state === "EXPIRED") return "expiredFile";
    if (res.state === "TOO_LARGE") return "tooLarge";
    if (res.state === "FAILED") return "exhausted";
    if (res.state !== "WAITING" && res.state !== "RETRY") throw Error();
    progress(res.state === "RETRY" ? "retrying" : "queued");
  }
  return "waitingFile";
}
