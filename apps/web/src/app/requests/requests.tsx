"use client";
import { useState, useEffect, useRef } from "react";
import { Cases } from "./cases";
import { Movements } from "./movements";
import { Button } from "@build-control/ui";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import type { DirectorConfig } from "../../widgets/shell/director";
import { access, readSession } from "../login/auth-request";
import s from "../catalog/catalog.module.css";
import styles from "./requests.module.css";
const ru = {
  title: "Согласования",
  queue: "Исключения",
  history: "Решения",
  empty: "Нет заявок на рассмотрении",
  none: "Решений пока нет",
  org: "Организация",
  detail: "Заявка",
  limit: "Сверх лимита",
  review: "Проверить потребность",
  question: "Подтвердить заявку?",
  material: "Дополнительная потребность",
  planned: "По расчёту",
  covered: "Уже учтено по заданию",
  remaining: "Доступно по потребности",
  quantity: "Запрошено",
  extra: "Дополнительно",
  outstanding: "Открытое обязательство",
  reserved: "Зарезервировано",
  shortage: "Осталось обеспечить",
  held: "Полный резерв",
  partHeld: "Частичный резерв",
  until: "до",
  due: "Срок истёк",
  transit: "В пути",
  damaged: "В карантине",
  lost: "Подтверждённые потери",
  pendingLoss: "Требуется решение прораба",
  disputes: "Зафиксировано расхождений",
  settled: "Передача завершена с потерями",
  moving: "Отправлено",
  expected: "Ожидается поставка",
  transfers: "Транзит",
  sender: "Отправитель",
  carrier: "Перевозчик",
  need: "Потребность по работе",
  inFlight:
    "Уже отправлено получателю. Повторно заказывать этот объём не нужно.",
  received: "Получено",
  note: "Согласование разрешает обеспечение заявки. Склад резервирует и выдаёт материал отдельно.",
  reason: "Основание решения",
  confirm: "Подтвердить",
  withdraw: "Отменить возвращённую заявку",
  reject: "Отклонить запрос",
  revise: "Вернуть на доработку",
  independent: "Требуется независимый проверяющий",
  SUBMITTED: "Подана",
  REVIEW: "На рассмотрении",
  APPROVED: "Согласована",
  REJECTED: "Отклонена",
  NEEDS_REVISION: "На доработке",
  CANCELED_REMAINDER: "Остаток отменён",
  busy: "Загрузка…",
  error: "Не удалось получить ответ. Повторите запрос.",
  denied: "Проверьте вход и права доступа",
  stale: "Данные изменились. Проверьте потребность заново.",
  retry: "Повторить",
  refresh: "Обновить",
  saved: "Решение сохранено",
  warehouse: "Склады",
  deadline: "Срок",
  priority: "Приоритет",
  recipient: "Получатель",
  invalid: "Укажите основание решения",
  pending: "Без резерва",
  full: "Получено полностью",
  partial: "Обеспечено частично",
};
const ky: Record<keyof typeof ru, string> = {
  title: "Макулдашуулар",
  queue: "Өзгөчө учурлар",
  history: "Чечимдер",
  empty: "Каралуучу өтүнмөлөр жок",
  none: "Чечимдер азырынча жок",
  org: "Уюм",
  detail: "Өтүнмө",
  limit: "Чектен ашты",
  review: "Керектөөнү текшерүү",
  question: "Өтүнмө ырасталсынбы?",
  material: "Кошумча керектөө",
  planned: "Эсеп боюнча",
  covered: "Тапшырма боюнча эске алынган",
  remaining: "Керектөө боюнча жеткиликтүү",
  quantity: "Суралган",
  extra: "Кошумча",
  outstanding: "Ачык милдеттенме",
  reserved: "Резервде",
  shortage: "Камсыздоо калды",
  held: "Толук резерв",
  partHeld: "Жарым-жартылай резерв",
  until: "чейин",
  due: "Мөөнөтү бүттү",
  transit: "Жолдо",
  damaged: "Карантинде",
  lost: "Ырасталган жоготуулар",
  pendingLoss: "Прорабдын чечими керек",
  disputes: "Катталган айырмачылыктар",
  settled: "Өткөрүү жоготуу менен аяктады",
  moving: "Жөнөтүлдү",
  expected: "Жеткирүү күтүлүүдө",
  transfers: "Транзит",
  sender: "Жөнөтүүчү",
  carrier: "Ташуучу",
  need: "Иш боюнча керектөө",
  inFlight:
    "Алуучуга жөнөтүлдү. Бул көлөмгө кайра буйрутма берүүнүн кереги жок.",
  received: "Алынды",
  note: "Макулдашуу өтүнмөнү камсыздоого уруксат берет. Кампа материалды өзүнчө резервге алат жана берет.",
  reason: "Чечимдин негиздемеси",
  confirm: "Ырастоо",
  withdraw: "Кайтарылган өтүнмөнү жокко чыгаруу",
  reject: "Өтүнмөнү четке кагуу",
  revise: "Толуктоого кайтаруу",
  independent: "Көз карандысыз текшерүүчү керек",
  SUBMITTED: "Берилди",
  REVIEW: "Каралууда",
  APPROVED: "Макулдашылды",
  REJECTED: "Четке кагылды",
  NEEDS_REVISION: "Толуктоодо",
  CANCELED_REMAINDER: "Калдык жокко чыгарылды",
  busy: "Жүктөлүүдө…",
  error: "Жооп алынган жок. Кайра аракет кылыңыз.",
  denied: "Кирүү укугун текшериңиз",
  stale: "Маалымат өзгөрдү. Керектөөнү кайра текшериңиз.",
  retry: "Кайталоо",
  refresh: "Жаңылоо",
  saved: "Чечим сакталды",
  warehouse: "Кампалар",
  deadline: "Мөөнөт",
  priority: "Артыкчылык",
  recipient: "Алуучу",
  invalid: "Чечимдин негиздемесин көрсөтүңүз",
  pending: "Резерв жок",
  full: "Толук алынды",
  partial: "Жарым-жартылай камсыздалды",
};
type Row = Extract<
  Awaited<ReturnType<typeof access.queryRequests>>,
  { ok: true }
>["data"]["requests"][number];
type Command = Parameters<typeof access.writeRequests>[0];
const positive = (s: string) => /[1-9]/.test(s);
export function Requests({
  language,
  nav,
  shell,
}: DirectorConfig & {
  nav: DirectorConfig["nav"] & { forbidden: string };
  shell: ShellLabels;
}) {
  const l = language === "ky" ? ky : ru;
  const [rows, setRows] = useState<Row[]>([]),
    [selected, select] = useState(""),
    [orgs, organizations] = useState<string[]>([]),
    [tenant, setTenant] = useState(""),
    [history, archive] = useState(false),
    [busy, wait] = useState(true),
    [message, show] = useState<keyof typeof ru>(),
    [retry, remember] = useState<Command>(),
    [reason, explain] = useState("");
  const ref = useRef<AbortController | null>(null);
  async function load(requested = "", command?: Command) {
    ref.current?.abort();
    const controller = new AbortController();
    ref.current = controller;
    const { signal } = controller;
    wait(true);
    show(undefined);
    let pending = command;
    try {
      const session = await readSession(signal);
      if (signal.aborted) return;
      const allowed =
        session.kind === "authenticated" ? (session.directorTenants ?? []) : [];
      const params = new URLSearchParams(window.location.search);
      const tenantId = requested || params.get("tenant") || allowed[0];
      if (!tenantId || !allowed.includes(tenantId)) {
        setRows([]);
        organizations([]);
        show("denied");
        return;
      }
      organizations(allowed);
      setTenant(tenantId);
      let result: keyof typeof ru | undefined;
      if (command) {
        const written = await access.writeRequests(command, signal);
        if (signal.aborted) return;
        if (!written.ok && written.status >= 500) throw Error();
        pending = undefined;
        remember(undefined);
        result = written.ok
          ? "saved"
          : written.status === 409
            ? "stale"
            : "denied";
        if (written.ok) {
          archive(true);
          select(written.data.id);
          explain("");
        }
      }
      const data = await access.queryRequests({ tenantId }, signal);
      if (signal.aborted) return;
      if (!data.ok) {
        if (data.status >= 500) throw Error();
        setRows([]);
        show("denied");
        return;
      }
      setRows(data.data.requests);
      if (!requested && !command) {
        const match = data.data.requests.find(
          (r) => r.id === params.get("source"),
        );
        if (match) {
          select(match.id);
          archive(match.state !== "REVIEW");
        }
      }
      show(result);
    } catch {
      if (!signal.aborted) {
        setRows([]);
        remember(pending);
        show("error");
      }
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    void load();
    return () => ref.current?.abort();
  }, []);
  const list = rows.filter((r) => (r.state === "REVIEW") !== history),
    row = list.find((r) => r.id === selected) ?? list[0];
  function decide(kind: "CONFIRM" | "RETURN" | "REJECT" | "CANCEL") {
    if (!row || busy) return;
    if (!reason.trim()) {
      show("invalid");
      return;
    }
    void load(tenant, {
      tenantId: tenant,
      commandKey: crypto.randomUUID(),
      kind,
      id: row.id,
      expectedVersion: row.version,
      reason: reason.trim(),
    });
  }
  return (
    <ApplicationShell
      labels={shell}
      director={orgs.length ? { language, nav } : undefined}
      active="exceptions"
      roleLabel={l.title}
      preferences={nav.DIR}
      entries={[
        { key: "projects", label: nav.projects, href: "/projects" },
        { key: "exceptions", label: l.title, href: "/requests" },
        { key: "profile", label: nav.account, href: "/login" },
      ]}
    >
      <article className={s.page}>
        <div className={s.top}>
          <h1>{l.title}</h1>
          <button disabled={busy} onClick={() => void load(tenant, retry)}>
            {message === "error" ? l.retry : l.refresh}
          </button>
        </div>
        <div role="status">{busy ? l.busy : message ? l[message] : ""}</div>
        {orgs.length > 1 && (
          <label>
            {l.org}
            <select
              disabled={busy}
              value={tenant}
              onChange={(e) => {
                setRows([]);
                remember(undefined);
                explain("");
                void load(e.target.value);
              }}
            >
              {orgs.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        )}
        {tenant &&
          orgs.includes(tenant) &&
          !busy &&
          message !== "denied" &&
          message !== "error" && (
            <>
              <Movements key={tenant} tenantId={tenant} language={language} />
              <Cases
                key={"cases" + tenant}
                tenantId={tenant}
                language={language}
              />
            </>
          )}
        <fieldset disabled={busy}>
          <div className={s.actions}>
            {[false, true].map((h) => (
              <button
                key={String(h)}
                aria-pressed={h === history}
                onClick={() => {
                  archive(h);
                  select("");
                  explain("");
                  show(undefined);
                }}
              >
                {h ? l.history : l.queue} (
                {rows.filter((r) => (r.state === "REVIEW") !== h).length})
              </button>
            ))}
          </div>
          {!row ? (
            !busy &&
            !message && <p className={s.card}>{history ? l.none : l.empty}</p>
          ) : (
            <>
              <label>
                {l.detail}
                <select
                  value={row.id}
                  onChange={(e) => {
                    select(e.target.value);
                    explain("");
                    show(undefined);
                  }}
                >
                  {list.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.project} · {r.recipient} · {r.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
              <div className={s.grid}>
                <section className={s.card} id="supply-need" tabIndex={-1}>
                  <h2>
                    {history
                      ? l[row.state]
                      : row.lines.some((x) => positive(x.extra))
                        ? l.limit
                        : l.review}
                  </h2>
                  <small>
                    {row.project} · {row.recipient}
                  </small>
                  {row.lines.map((x, i) => (
                    <div key={i}>
                      <h3>{x.name}</h3>
                      <dl>
                        {(
                          [
                            "planned",
                            "covered",
                            "remaining",
                            "quantity",
                            "extra",
                            "outstanding",
                            "reserved",
                            "shortage",
                            "transit",
                            "received",
                          ] as const
                        ).map((k) => (
                          <div key={k}>
                            <dt>{l[k]}</dt>
                            <dd>
                              {x[k].replace(".", ",")} {x.unit}
                            </dd>
                          </div>
                        ))}
                        {(["damaged", "lost", "pendingLoss"] as const)
                          .filter((k) => positive(x[k]))
                          .map((k) => (
                            <div key={k}>
                              <dt>{l[k]}</dt>
                              <dd>
                                {x[k].replace(".", ",")} {x.unit}
                              </dd>
                            </div>
                          ))}
                        {x.disputes > 0 && (
                          <div>
                            <dt>{l.disputes}</dt>
                            <dd>{x.disputes}</dd>
                          </div>
                        )}
                      </dl>
                      {x.holds
                        .filter((h) => positive(h.remaining))
                        .map((h) => (
                          <p key={h.holdId}>
                            {h.location} · {h.remaining.replace(".", ",")}{" "}
                            {x.unit} ·{" "}
                            {h.state === "DUE" ? (
                              l.due
                            ) : (
                              <>
                                {language === "ru" && l.until + " "}
                                <time dateTime={h.expiresAt}>
                                  {new Intl.DateTimeFormat(
                                    language === "ky" ? "ky-KG" : "ru-KG",
                                    {
                                      dateStyle: "short",
                                      timeStyle: "short",
                                      timeZone: "Asia/Bishkek",
                                    },
                                  ).format(new Date(h.expiresAt))}
                                </time>
                                {language === "ky" && " " + l.until}
                              </>
                            )}
                          </p>
                        ))}
                      {row.state === "APPROVED" && (
                        <strong>
                          {!positive(x.outstanding) && !positive(x.transit)
                            ? positive(x.lost)
                              ? l.settled
                              : positive(x.damaged)
                                ? l.partial
                                : l.full
                            : positive(x.transit) && !positive(x.received)
                              ? l.moving
                              : positive(x.reserved)
                                ? positive(x.shortage)
                                  ? l.partHeld
                                  : l.held
                                : [x.transit, x.received].some(positive)
                                  ? l.partial
                                  : l.pending}
                        </strong>
                      )}
                    </div>
                  ))}
                </section>
                <section className={s.card}>
                  <h2>
                    {history
                      ? row.lines.some((x) => positive(x.transit))
                        ? l.expected
                        : l.detail
                      : l.question}
                  </h2>
                  {history &&
                    row.lines.some((x) => x.deliveries.length > 0) && (
                      <div className={s.stack}>
                        {row.lines
                          .filter((x) => positive(x.transit))
                          .map((x, i) => (
                            <p key={i}>
                              {x.name} · {x.transit.replace(".", ",")} {x.unit}.{" "}
                              {l.inFlight}
                            </p>
                          ))}
                        <details className={styles.transfers}>
                          <summary>{l.transfers}</summary>
                          {row.lines.map((x) =>
                            x.deliveries.map((v) => (
                              <div key={v.id} className={styles.info}>
                                <strong>
                                  {v.document} · {x.name}
                                </strong>
                                <p>
                                  {l.sender} · {v.sender}
                                </p>
                                <p>
                                  {l.recipient} · {row.recipient}
                                </p>
                                {v.carrier && (
                                  <p>
                                    {l.carrier} · {v.carrier}
                                  </p>
                                )}
                                <p>
                                  {l.moving} · {v.shipped.replace(".", ",")}{" "}
                                  {x.unit}
                                </p>
                                <p>
                                  {l.received} · {v.received.replace(".", ",")}{" "}
                                  {x.unit}
                                </p>
                                <p>
                                  {l.transit} · {v.remaining.replace(".", ",")}{" "}
                                  {x.unit}
                                </p>
                              </div>
                            )),
                          )}
                        </details>
                        <a className={s.reference} href="#supply-need">
                          {l.need}
                        </a>
                      </div>
                    )}
                  <small>
                    {row.author} · {row.warehouse}
                  </small>
                  <div className={styles.info}>
                    <p>{row.reason}</p>
                    <p>{row.decision}</p>
                    <small>
                      {l.deadline} · {row.due.split("-").reverse().join(".")} ·{" "}
                      {l.priority} · {row.priority}
                    </small>
                  </div>
                  <p>{l.note}</p>
                  {(!history || row.state === "NEEDS_REVISION") &&
                    (row.canDecide || row.state === "NEEDS_REVISION" ? (
                      <div className={s.stack}>
                        <label>
                          {l.reason}
                          <input
                            required
                            maxLength={500}
                            value={reason}
                            onChange={(e) => explain(e.target.value)}
                          />
                        </label>
                        {row.state === "NEEDS_REVISION" ? (
                          <button onClick={() => decide("CANCEL")}>
                            {l.withdraw}
                          </button>
                        ) : (
                          <>
                            <Button onClick={() => decide("CONFIRM")}>
                              {l.confirm}
                            </Button>
                            <button onClick={() => decide("REJECT")}>
                              {l.reject}
                            </button>
                            <button onClick={() => decide("RETURN")}>
                              {l.revise}
                            </button>
                          </>
                        )}
                      </div>
                    ) : (
                      <p>{l.independent}</p>
                    ))}
                  <a className={s.reference} href="/storage">
                    {l.warehouse}
                  </a>
                </section>
              </div>
            </>
          )}
        </fieldset>
      </article>
    </ApplicationShell>
  );
}
