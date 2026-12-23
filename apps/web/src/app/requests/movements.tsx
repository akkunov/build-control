import { useEffect, useRef, useState } from "react";
import { access } from "../login/auth-request";
import s from "./requests.module.css";

const ru = {
  title: "Возвраты и прямые передачи",
  empty: "Документов пока нет",
  refresh: "Обновить передачи",
  busy: "Загрузка…",
  error: "Не удалось загрузить передачи. Повторите запрос.",
  stale: "Проверьте права и актуальную версию документа.",
  saved: "Передача согласована. Отправку подтверждает отправитель.",
  retry: "Повторить решение",
  held: "Заблокировано",
  sent: "В пути",
  done: "Получено полностью",
  canceled: "Отменено до отправки",
  review: "Ожидает согласования",
  ready: "Ожидает отправки",
  received: "Принято",
  damaged: "В карантине",
  document: "Номер решения",
  reason: "Основание",
  approve: "Согласовать передачу",
  warning:
    "Согласование не перемещает остатки. Фактическую отправку и получение подтверждают разные ответственные.",
  AUTHORIZE: "Согласование",
  VOID: "Отмена",
  SHIP: "Отправка",
  ACCEPT: "Приёмка",
  ISOLATE: "Карантин",
  history: "История документа",
  total: "По документу",
  request: "Заявка",
  shortage: "Сейчас не покрыто",
  cross: "Между объектами",
  direct: "Между бригадами",
  ordinary: "Без согласования",
  confirm: "Подтверждаю проверку потребности и основания",
};
const ky: typeof ru = {
  title: "Кайтаруулар жана түз өткөрүүлөр",
  empty: "Документтер азырынча жок",
  refresh: "Өткөрүүлөрдү жаңылоо",
  busy: "Жүктөлүүдө…",
  error: "Өткөрүүлөр жүктөлгөн жок. Кайра аракет кылыңыз.",
  stale: "Укуктарды жана документтин нускасын текшериңиз.",
  saved: "Өткөрүү макулдашылды. Жөнөтүүнү жөнөтүүчү ырастайт.",
  retry: "Чечимди кайра жөнөтүү",
  held: "Бөгөттөлдү",
  sent: "Жолдо",
  done: "Толук алынды",
  canceled: "Жөнөтүүгө чейин жокко чыгарылды",
  review: "Макулдашууну күтөт",
  ready: "Жөнөтүүнү күтөт",
  received: "Кабыл алынды",
  damaged: "Карантинде",
  document: "Чечимдин номери",
  reason: "Негиз",
  approve: "Өткөрүүнү макулдашуу",
  warning:
    "Макулдашуу калдыктарды жылдырбайт. Жөнөтүүнү жана алууну эки башка жооптуу адам ырастайт.",
  AUTHORIZE: "Макулдашуу",
  VOID: "Жокко чыгаруу",
  SHIP: "Жөнөтүү",
  ACCEPT: "Кабыл алуу",
  ISOLATE: "Карантин",
  history: "Документтин таржымалы",
  total: "Документ боюнча",
  request: "Өтүнмө",
  shortage: "Учурда жетишпейт",
  cross: "Объекттер арасында",
  direct: "Бригадалар арасында",
  ordinary: "Макулдашуусуз",
  confirm: "Керектөөнү жана негизди текшергенимди ырастайм",
};
type Action = Extract<
  Parameters<typeof access.writeTransfers>[0],
  { kind: "AUTHORIZE" }
>;
type Rows = Extract<
  Awaited<ReturnType<typeof access.queryTransfers>>,
  { ok: true }
>["data"]["movements"];
export function Movements({
  tenantId,
  language,
}: {
  tenantId: string;
  language: string;
}) {
  const l = language === "ky" ? ky : ru;
  const [rows, setRows] = useState<Rows>([]);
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
      setRows(res.data.movements);
      setRetry(undefined);
    } catch {
      if (!signal.aborted) {
        setRows([]);
        setNotice("error");
      }
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  return (
    <details
      className={s.transfers}
      onToggle={(e) => {
        if (e.currentTarget.open && !retry) void load();
      }}
    >
      <summary>{l.title}</summary>
      <button type="button" disabled={busy} onClick={() => void load()}>
        {l.refresh}
      </button>
      {retry && (
        <button type="button" disabled={busy} onClick={() => void load(retry)}>
          {l.retry}
        </button>
      )}
      <div role="status">
        {busy ? l.busy : notice ? l[notice] : !rows.length ? l.empty : null}
      </div>
      {rows.map((r) => {
        const qty = (x: string) => x.replace(".", ",") + " " + r.unit;
        const complete = !/[1-9]/.test(r.remaining);
        const state = r.canceled
          ? l.canceled
          : complete
            ? l.done
            : r.shipped
              ? l.sent
              : r.approved || r.approval === "NONE"
                ? l.ready
                : l.review;
        return (
          <section key={r.id} className={s.info}>
            <h2>
              {r.document} · {r.material}
            </h2>
            <p>
              {r.from} → {r.to}
            </p>
            <strong>
              {state} ·{" "}
              {r.approval === "DIR"
                ? l.cross
                : r.approval === "ENG"
                  ? l.direct
                  : l.ordinary}
            </strong>
            <p>{r.reason}</p>
            {r.requestId && r.shortage !== null && (
              <p>
                {l.request} № {r.requestId.slice(0, 8)} · {l.shortage}{" "}
                {qty(r.shortage)}
              </p>
            )}
            <div className={s.quantities}>
              <span>
                {l.total} · {qty(r.quantity)}
              </span>
              {!r.canceled && !complete && (
                <span>
                  {r.shipped ? l.sent : l.held} · {qty(r.remaining)}
                </span>
              )}
              <span>
                {l.received} · {qty(r.received)}
              </span>
              <span>
                {l.damaged} · {qty(r.damaged)}
              </span>
            </div>
            {r.events.length > 0 && (
              <details>
                <summary>{l.history}</summary>
                <ol>
                  {r.events.map((e) => (
                    <li key={e.document}>
                      {l[e.kind]} · {e.document} {e.quantity && qty(e.quantity)}
                      <p>{e.reason}</p>
                    </li>
                  ))}
                </ol>
              </details>
            )}
            {r.canApprove && r.approval === "DIR" && (
              <form
                key={r.version}
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const document = String(data.get("document") ?? "").trim(),
                    reason = String(data.get("reason") ?? "").trim();
                  if (!document || !reason || busy) return;
                  void load({
                    kind: "AUTHORIZE",
                    tenantId,
                    moveId: r.id,
                    commandKey: crypto.randomUUID(),
                    expectedVersion: r.version,
                    confirmed: true,
                    document,
                    reason,
                  });
                }}
              >
                <fieldset disabled={busy} className={s.decision}>
                  <p>{l.warning}</p>
                  <label>
                    {l.document}
                    <input
                      name="document"
                      required
                      pattern=".*\S.*"
                      maxLength={160}
                    />
                  </label>
                  <label>
                    {l.reason}
                    <input
                      name="reason"
                      required
                      pattern=".*\S.*"
                      maxLength={500}
                    />
                  </label>
                  <label>
                    <input type="checkbox" required />
                    {l.confirm}
                  </label>
                  <button>{l.approve}</button>
                </fieldset>
              </form>
            )}
          </section>
        );
      })}
    </details>
  );
}
