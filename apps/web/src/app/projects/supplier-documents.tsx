import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AuthInterruption } from "../login/auth-request";
import {
  deliverFile,
  type DeliveryState,
  type PrintForm,
} from "../reports/delivery";
import s from "./needs.module.css";
import css from "./supplier-documents.module.css";

const ru = {
  filename: "Заявка",
  consolidated: "Сводная-заявка",
  excel: "Excel",
  pdf: "PDF",
  title: "Для поставщика",
  print: "Печать",
  printReady: "Печатная форма подготовлена.",
  project: "Только этот объект. Не складывайте со сводной заявкой.",
  all: "По всем объектам. Общие остатки учтены один раз.",
  queued: "Готовим документ…",
  retrying: "Повторяем подготовку документа…",
  waitingFile: "Документ ещё готовится. Проверьте готовность повторно.",
  changed: "Заявка или остатки изменились. Обновите расчёт.",
  ready: "Файл передан для скачивания.",
  expiredFile: "Срок хранения истёк. Сформируйте файл заново.",
  tooLarge: "Файл слишком велик. Уменьшите число позиций в заявке.",
  exhausted: "Не удалось подготовить документ. Сформируйте его заново.",
  offline: "Нет связи. Восстановите подключение и повторите попытку.",
  failed: "Не удалось получить документ. Повторите попытку.",
  cancel: "Отменить ожидание",
  retry: "Повторить",
};
const ky: typeof ru = {
  filename: "Өтүнмө",
  consolidated: "Жыйынтык-өтүнмө",
  excel: "Excel",
  pdf: "PDF",
  title: "Жеткирүүчү үчүн",
  print: "Басып чыгаруу",
  printReady: "Басып чыгаруу формасы даяр.",
  project: "Ушул объект үчүн гана. Жыйынтык өтүнмөгө кошпоңуз.",
  all: "Бардык объекттер боюнча. Жалпы калдыктар бир жолу эске алынды.",
  queued: "Документ даярдалууда…",
  retrying: "Документ кайра даярдалууда…",
  waitingFile: "Документ даярдалууда. Даярдыгын кайра текшериңиз.",
  changed: "Өтүнмө же калдыктар өзгөрдү. Эсепти жаңыртыңыз.",
  ready: "Файл жүктөп алууга берилди.",
  expiredFile: "Сактоо мөөнөтү бүттү. Файлды кайра түзүңүз.",
  tooLarge: "Файл өтө чоң. Өтүнмөдөгү позициялардын санын азайтыңыз.",
  exhausted: "Документ даярдалган жок. Кайра түзүңүз.",
  offline: "Байланыш жок. Тармакка туташып, кайра аракет кылыңыз.",
  failed: "Документ алынган жок. Кайра аракет кылыңыз.",
  cancel: "Күтүүнү токтотуу",
  retry: "Кайталоо",
};
type Kind = "XLSX" | "PDF" | "PRINT";
type Notice = DeliveryState | "offline" | "failed" | "printReady";
type Props = {
  tenantId: string;
  projectId: string | null;
  projectName: string | null;
  version: number;
  snapshot: string;
  language: "ru" | "ky";
  onDenied: () => void;
};
export function SupplierDocuments({
  tenantId,
  projectId,
  projectName,
  version,
  snapshot,
  language,
  onDenied,
}: Props) {
  const l = language === "ky" ? ky : ru;
  const current = useRef<AbortController | null>(null);
  const [message, notify] = useState<Notice>();
  const [resume, remember] = useState<{ kind: Kind; commandKey: string }>();
  const [form, show] = useState<PrintForm>();
  const busy = message === "queued" || message === "retrying";
  useEffect(() => () => current.current?.abort(), []);
  useEffect(() => {
    if (!form) return;
    const done = () => show(undefined);
    window.addEventListener("afterprint", done);
    const cleanup = window.setTimeout(done, 60000);
    const frame = window.requestAnimationFrame(() => {
      try {
        window.print();
      } catch {
        done();
        notify("failed");
      }
    });
    return () => {
      window.removeEventListener("afterprint", done);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(cleanup);
    };
  }, [form]);
  function cancel() {
    current.current?.abort();
    current.current = null;
    notify(undefined);
  }
  async function start(kind: Kind) {
    if (current.current || message === "changed") return;
    const controller = new AbortController();
    current.current = controller;
    const { signal } = controller;
    const commandKey =
      resume?.kind === kind ? resume.commandKey : crypto.randomUUID();
    remember({ kind, commandKey });
    show(undefined);
    const suffix = projectName
      ?.replace(/[^\p{L}\p{N}]+/gu, "-")
      .slice(0, 64)
      .replace(/^-|-$/g, "");
    const base = projectId
      ? [l.filename, suffix].filter(Boolean).join("-")
      : l.consolidated;
    const name = base + "-v" + version;
    try {
      const status = await deliverFile(
        {
          tenantId,
          commandKey,
          language,
          action: "EXPORT",
          format: kind === "XLSX" ? "XLSX" : "PDF",
          query: {
            document: "REPLENISHMENT",
            tenantId,
            projectId,
            version,
            snapshot,
          },
        },
        name,
        signal,
        notify,
        kind === "PRINT" ? show : undefined,
      );
      if (signal.aborted) return;
      notify(kind === "PRINT" && status === "ready" ? "printReady" : status);
      if (status !== "waitingFile") remember(undefined);
    } catch (error) {
      if (signal.aborted) return;
      if (
        error instanceof AuthInterruption &&
        (error.state === "denied" || error.state === "expired")
      ) {
        onDenied();
        return;
      }
      notify(navigator.onLine ? "failed" : "offline");
    } finally {
      if (!signal.aborted) current.current = null;
    }
  }
  return (
    <div
      className={css.documents}
      data-supplier
      role="group"
      aria-label={l.title}
    >
      <h5>{l.title}</h5>
      <p className={s.secondary}>{projectId ? l.project : l.all}</p>
      <div className={s.buttons}>
        {(["XLSX", "PDF", "PRINT"] as const).map((kind) => (
          <button
            type="button"
            key={kind}
            disabled={busy || message === "changed"}
            onClick={() => void start(kind)}
          >
            {kind === "PRINT" ? l.print : kind === "XLSX" ? l.excel : l.pdf}
          </button>
        ))}
        {busy && (
          <button type="button" onClick={cancel}>
            {l.cancel}
          </button>
        )}
      </div>
      {message && <p role="status">{l[message]}</p>}
      {message && !busy && resume && (
        <button type="button" onClick={() => void start(resume.kind)}>
          {l.retry}
        </button>
      )}
      {form && createPortal(<PrintSheet form={form} />, document.body)}
    </div>
  );
}

function PrintSheet({ form }: { form: PrintForm }) {
  const l = form.labels;
  return (
    <section data-supplier-print className={css.paper} lang={form.language}>
      <header>
        <strong>{form.organization}</strong>
        <h1>{form.title}</h1>
        <div>{form.scope}</div>
        <p>{form.subtitle}</p>
      </header>
      <table>
        <thead>
          <tr>
            <th>№</th>
            <th>{l.material}</th>
            <th>{l.quantity}</th>
            <th>{l.unit}</th>
          </tr>
        </thead>
        {form.rows.map((r, i) => (
          <tbody key={i}>
            {r.category !== form.rows[i - 1]?.category && (
              <tr>
                <th scope="rowgroup" colSpan={4}>
                  {r.category}
                </th>
              </tr>
            )}
            <tr>
              <td>{i + 1}</td>
              <td>{r.material}</td>
              <td>{r.quantity.replace(".", ",")}</td>
              <td>{r.unit}</td>
            </tr>
          </tbody>
        ))}
      </table>
    </section>
  );
}
