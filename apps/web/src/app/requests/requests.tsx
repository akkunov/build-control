"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { Clarification, hasQuestion, Thread } from "./clarification";
import { queueLabels } from "./queue-labels";
import { selectReportScope } from "../brigades/queue";
import { Cases } from "./cases";
import { Movements } from "./movements";
import { Button } from "@build-control/ui";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import type { DirectorConfig } from "../../widgets/shell/director";
import { access, AuthInterruption, readSession } from "../login/auth-request";
import s from "../catalog/catalog.module.css";
import styles from "./requests.module.css";
const ru = {
  title: "Согласования",
  queue: "Запросы",
  defects: "Дефекты",
  projectFilter: "Объект",
  statusFilter: "Статус",
  all: "Все",
  objects: "Объектов",
  newRequests: "На рассмотрении",
  noMatch: "По этим фильтрам заявок нет",
  reset: "Сбросить фильтры",
  history: "История",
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
  search: "Поиск заявки",
  confirmReject: "Подтвердить отказ",
  cancelReject: "Отмена",
  refusal: "Причина отказа",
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
  queue: "Сурамдар",
  defects: "Кемчиликтер",
  projectFilter: "Объект",
  statusFilter: "Абал",
  all: "Баары",
  objects: "Объекттер",
  newRequests: "Кароодо",
  noMatch: "Бул чыпкалар боюнча өтүнмө жок",
  reset: "Чыпкаларды тазалоо",
  history: "Таржымал",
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
  search: "Өтүнмөнү издөө",
  confirmReject: "Баш тартууну ырастоо",
  cancelReject: "Жокко чыгаруу",
  refusal: "Баш тартуунун себеби",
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
  source,
  group,
}: DirectorConfig & {
  source: string;
  group: string;
  nav: DirectorConfig["nav"] & { forbidden: string };
  shell: ShellLabels;
}) {
  const l = language === "ky" ? ky : ru;
  const q = queueLabels[language];
  const [owner, identity] = useState("");
  const [asked, sent] = useState("");
  const [questionFor, ask] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const focus = !!source && group === "REQUEST";
  const journal = !!source && (group === "EXCEPTION" || group === "TRANSIT");
  const [gone, unavailable] = useState(false);
  const [rows, setRows] = useState<Row[]>([]),
    [selected, select] = useState(""),
    [orgs, organizations] = useState<string[]>([]),
    [tenant, setTenant] = useState(""),
    [history, archive] = useState(false),
    [busy, wait] = useState(true),
    [message, show] = useState<keyof typeof ru>(),
    [retry, remember] = useState<Command>(),
    [reason, explain] = useState("");
  const [project, setProject] = useState(""),
    [state, setState] = useState("");
  const [search, setSearch] = useState(""),
    [rejecting, setRejecting] = useState(false);
  function resetFilters() {
    setSearch("");
    setRejecting(false);
    setProject("");
    setState("");
  }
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
      if (
        session.kind !== "authenticated" ||
        !session.actor ||
        (owner && session.actor !== owner) ||
        !tenantId ||
        !allowed.includes(tenantId) ||
        (command && command.tenantId !== tenantId)
      ) {
        setRows([]);
        organizations([]);
        show("denied");
        return;
      }
      identity(session.actor);
      selectReportScope(session.actor, tenantId);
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
          resetFilters();
          archive(true);
          select(written.data.id);
          explain("");
          setRejecting(false);
        }
      }
      const data = await access.queryRequests(
        { tenantId, viewRole: "DIR" },
        signal,
      );
      if (signal.aborted) return;
      if (!data.ok) {
        if (data.status >= 500) throw Error();
        setRows([]);
        show("denied");
        return;
      }
      setRows(data.data.requests);
      unavailable(false);
      if (focus || (!requested && !command)) {
        const match = data.data.requests.find(
          (r) => r.id === params.get("source"),
        );
        if (focus && !match) unavailable(true);
        if (match) {
          select(match.id);
          archive(match.state !== "REVIEW");
        }
      }
      show(result);
    } catch (error) {
      if (!signal.aborted) {
        setRows([]);
        const denied =
          error instanceof AuthInterruption && error.state === "denied";
        remember(denied ? undefined : pending);
        show(denied ? "denied" : "error");
      }
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    void load();
    return () => ref.current?.abort();
  }, []);
  const tabRows = rows.filter((r) => (r.state === "REVIEW") !== history),
    list = tabRows.filter(
      (r) =>
        [r.project, r.recipient, r.id].some((value) =>
          value.toLowerCase().includes(search.trim().toLowerCase()),
        ) &&
        (!project || r.project === project) &&
        (!state || r.state === state),
    ),
    row = gone ? undefined : (list.find((r) => r.id === selected) ?? list[0]);
  const question = row?.canDecide ? row.id + ":" + row.version : "";
  useEffect(() => {
    ask(question && hasQuestion(owner, tenant, question) ? question : "");
  }, [owner, tenant, question]);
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
      pending={busy}
      labels={shell}
      director={orgs.length ? { language, nav, tenant } : undefined}
      active="exceptions"
      roleLabel={l.title}
      preferences={nav.DIR}
      entries={[
        { key: "projects", label: nav.projects, href: "/projects" },
        { key: "exceptions", label: l.title, href: "/requests" },
        { key: "profile", label: nav.account, href: "/login" },
      ]}
    >
      <article className={s.page} data-source={focus ? group : undefined}>
        {row && question && questionFor === question ? (
          <Clarification
            key={question}
            order={row}
            id={row.id}
            actor={owner}
            tenant={tenant}
            language={language}
            version={row.version}
            cancel={() => {
              ask("");
              requestAnimationFrame(() => trigger.current?.focus());
            }}
            done={() => {
              ask("");
              sent(row.id);
              explain("");
              void load(tenant);
            }}
          />
        ) : (
          <>
            <div className={s.top}>
              <h1>{focus ? q.DEMAND : l.title}</h1>
              {tenant && (
                <Link
                  prefetch={false}
                  href={"/requests?tenant=" + tenant}
                  className={s.reference}
                >
                  {q.back}
                </Link>
              )}
              <button disabled={busy} onClick={() => void load(tenant, retry)}>
                {message === "error" ? l.retry : l.refresh}
              </button>
            </div>
            <div role="status">{busy ? l.busy : message ? l[message] : ""}</div>
            {!focus && !journal && orgs.length > 1 && (
              <label>
                {l.org}
                <select
                  disabled={busy}
                  value={tenant}
                  onChange={(e) => {
                    resetFilters();
                    setRows([]);
                    remember(undefined);
                    explain("");
                    setRejecting(false);
                    void load(e.target.value);
                  }}
                >
                  {orgs.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            )}
            {gone && <p role="alert">{q.requestGone}</p>}
            {focus && row && (
              <section className={styles.source}>
                <h2>
                  {row.project} · {row.recipient}
                </h2>
                <p>
                  {row.warehouse} · {l.deadline}{" "}
                  {row.due.split("-").reverse().join(".")}
                </p>
              </section>
            )}
            {!journal && (
              <fieldset disabled={busy}>
                {!focus && (
                  <>
                    <div className={styles.tabs}>
                      {([false, "journal", true] as const).map((h) =>
                        h === "journal" ? (
                          tenant && orgs.includes(tenant) && !busy ? (
                            <Link
                              prefetch={false}
                              key="journal"
                              href={`/brigades?tenant=${encodeURIComponent(tenant)}&view=journal`}
                            >
                              {l.defects}
                            </Link>
                          ) : (
                            <button key="journal" disabled>
                              {l.defects}
                            </button>
                          )
                        ) : (
                          <button
                            key={String(h)}
                            aria-pressed={h === history}
                            onClick={() => {
                              resetFilters();
                              archive(h);
                              select("");
                              explain("");
                              setRejecting(false);
                              show(undefined);
                            }}
                          >
                            {h ? l.history : l.queue} (
                            {
                              rows.filter((r) => (r.state === "REVIEW") !== h)
                                .length
                            }
                            )
                          </button>
                        ),
                      )}
                    </div>
                    {rows.length > 0 && (
                      <>
                        <div className={styles.stats}>
                          {[
                            [
                              l.newRequests,
                              rows.filter((r) => r.state === "REVIEW").length,
                            ],
                            [
                              l.objects,
                              new Set(rows.map((r) => r.project)).size,
                            ],
                            [
                              l.history,
                              rows.filter((r) => r.state !== "REVIEW").length,
                            ],
                          ].map(([label, count]) => (
                            <div key={label}>
                              <small>{label}</small>
                              <strong>{count}</strong>
                            </div>
                          ))}
                        </div>
                        {tabRows.length > 0 && (
                          <div className={styles.filters}>
                            <label>
                              {l.search}
                              <input
                                type="search"
                                value={search}
                                onChange={(e) => {
                                  setSearch(e.target.value);
                                  select("");
                                  explain("");
                                  setRejecting(false);
                                  show(undefined);
                                }}
                              />
                            </label>
                            <label>
                              {l.projectFilter}
                              <select
                                value={project}
                                onChange={(e) => {
                                  setProject(e.target.value);
                                  select("");
                                  explain("");
                                  setRejecting(false);
                                  show(undefined);
                                }}
                              >
                                <option value="">{l.all}</option>
                                {Array.from(
                                  new Set(tabRows.map((r) => r.project)),
                                ).map((name) => (
                                  <option key={name} value={name}>
                                    {name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label>
                              {l.statusFilter}
                              <select
                                value={state}
                                onChange={(e) => {
                                  setState(e.target.value);
                                  select("");
                                  explain("");
                                  setRejecting(false);
                                  show(undefined);
                                }}
                              >
                                <option value="">{l.all}</option>
                                {Array.from(
                                  new Set(tabRows.map((r) => r.state)),
                                ).map((key) => (
                                  <option key={key} value={key}>
                                    {l[key]}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
                {gone ? null : !row && tabRows.length > 0 ? (
                  <div className={s.card}>
                    <p>{l.noMatch}</p>
                    <button
                      onClick={() => {
                        resetFilters();
                        select("");
                        explain("");
                        setRejecting(false);
                      }}
                    >
                      {l.reset}
                    </button>
                  </div>
                ) : !row ? (
                  !busy &&
                  !message && (
                    <p className={s.card}>{history ? l.none : l.empty}</p>
                  )
                ) : (
                  <>
                    {!focus && (
                      <label>
                        {l.detail}
                        <select
                          value={row.id}
                          onChange={(e) => {
                            select(e.target.value);
                            explain("");
                            setRejecting(false);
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
                    )}
                    <div className={s.grid}>
                      <section
                        className={s.card}
                        id="supply-need"
                        tabIndex={-1}
                      >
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
                                {!positive(x.outstanding) &&
                                !positive(x.transit)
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
                                    {x.name} · {x.transit.replace(".", ",")}{" "}
                                    {x.unit}. {l.inFlight}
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
                                        {l.moving} ·{" "}
                                        {v.shipped.replace(".", ",")} {x.unit}
                                      </p>
                                      <p>
                                        {l.received} ·{" "}
                                        {v.received.replace(".", ",")} {x.unit}
                                      </p>
                                      <p>
                                        {l.transit} ·{" "}
                                        {v.remaining.replace(".", ",")} {x.unit}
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
                          {!row.dialogue?.some(
                            (m) => m.version === row.version,
                          ) && <p>{row.decision}</p>}
                          <small>
                            {l.deadline} ·{" "}
                            {row.due.split("-").reverse().join(".")} ·{" "}
                            {l.priority} · {row.priority}
                          </small>
                        </div>
                        <Thread r={row} l={q} />
                        {asked === row.id && row.replyBy && (
                          <p role="status">{q.asked}</p>
                        )}
                        {row.replyBy ? <p>{q.answer}</p> : <p>{l.note}</p>}
                        {row.canDecide && !rejecting && (
                          <button
                            ref={trigger}
                            type="button"
                            onClick={() => ask(question)}
                          >
                            {q.discuss}
                          </button>
                        )}
                        {!row.replyBy &&
                          (!history || row.state === "NEEDS_REVISION") &&
                          (row.canDecide || row.state === "NEEDS_REVISION" ? (
                            <div className={s.stack}>
                              <label>
                                {rejecting ? l.refusal : l.reason}
                                <input
                                  required
                                  maxLength={500}
                                  value={reason}
                                  onChange={(e) => explain(e.target.value)}
                                />
                              </label>
                              {rejecting ? (
                                <>
                                  <Button onClick={() => decide("REJECT")}>
                                    {l.confirmReject}
                                  </Button>
                                  <button
                                    onClick={() => {
                                      explain("");
                                      setRejecting(false);
                                      show(undefined);
                                    }}
                                  >
                                    {l.cancelReject}
                                  </button>
                                </>
                              ) : row.state === "NEEDS_REVISION" ? (
                                <button onClick={() => decide("CANCEL")}>
                                  {l.withdraw}
                                </button>
                              ) : (
                                <>
                                  <Button onClick={() => decide("CONFIRM")}>
                                    {l.confirm}
                                  </Button>
                                  <button
                                    onClick={() => {
                                      explain("");
                                      setRejecting(true);
                                      show(undefined);
                                    }}
                                  >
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
                        <Link
                          prefetch={false}
                          className={s.reference}
                          href={"/storage?tenant=" + tenant + "&view=warehouse"}
                        >
                          {l.warehouse}
                        </Link>
                      </section>
                    </div>
                  </>
                )}
              </fieldset>
            )}
            {!focus &&
              tenant &&
              orgs.includes(tenant) &&
              !busy &&
              message !== "denied" &&
              message !== "error" && (
                <>
                  {(!journal || group === "TRANSIT") && (
                    <Movements
                      key={tenant}
                      tenantId={tenant}
                      language={language}
                      source={journal ? source : ""}
                    />
                  )}
                  {(!journal || group === "EXCEPTION") && (
                    <Cases
                      source={journal ? source : ""}
                      key={"cases" + tenant}
                      tenantId={tenant}
                      language={language}
                    />
                  )}
                </>
              )}
          </>
        )}
      </article>
    </ApplicationShell>
  );
}
