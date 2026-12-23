"use client";
import { DateField, displayDate } from "../date-field";

import { useState, useEffect, useRef } from "react";
import { access, readSession } from "../login/auth-request";
import { attachmentClient } from "@build-control/api-client/attachments";
import { brigadeCommand } from "@build-control/contracts/access";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { Button } from "@build-control/ui";
import {
  ConsumptionPanel,
  ExpenseInput,
  type ExpenseDraft,
} from "./consumption";
import { Submission, reportWords } from "./submission";
import { clearReports, selectReportScope } from "./queue";
import { Matrix } from "../projects/matrix";
import type { ProjectLabels } from "@build-control/i18n/messages";
import type { Query } from "../projects/projects";
import b from "./brigades.module.css";
import { Multi } from "./multi";
import s from "../projects/projects.module.css";

import { Journal, defectLabels, urgent } from "./defects";
import reviewStyle from "./review.module.css";
const reviewLabels = {
  ru: {
    all: "Все задания",
    waiting: "На проверке",
    accepted: "Принято",
    back: "На исправлении",
    returned: "Возвращено",
    done: "Проверено",
    floor: "Блок / этаж",
    zone: "Зона",
    segment: "Принятый участок",
    example: "Например, стены у окна",
    reason: "Причина возврата",
    full: "Принять полностью",
    partial: "Принять часть",
    reject: "Вернуть на исправление",
    range: "Укажите объём больше нуля и меньше",
    amount: "Объём к приёмке",
    send: "Сдать исправление",
    comment: "Что исправлено",
    again: "Повторная сдача",
    note: "Остаток вернётся бригаде на исправление.",
    from: "Начало исправления",
    to: "Окончание",
    review: "Решение",
    open: "Проверить сдачу",
  },
  ky: {
    all: "Бардык тапшырмалар",
    waiting: "Текшерүүдө",
    accepted: "Кабыл алынды",
    back: "Оңдоодо",
    returned: "Кайтарылды",
    done: "Текшерилди",
    floor: "Блок / кабат",
    zone: "Зона",
    segment: "Кабыл алынган бөлүк",
    example: "Мисалы, терезенин жанындагы дубалдар",
    reason: "Кайтаруунун себеби",
    full: "Толук кабыл алуу",
    partial: "Жарым-жартылай кабыл алуу",
    reject: "Оңдоого кайтаруу",
    range: "Нөлдөн чоң жана бул көлөмдөн аз болушу керек",
    amount: "Кабыл алынуучу көлөм",
    send: "Оңдоону тапшыруу",
    comment: "Эмне оңдолду",
    again: "Кайра тапшыруу",
    note: "Калдык бригадага оңдоого кайтарылат.",
    from: "Оңдоонун башталышы",
    to: "Аякташы",
    review: "Чечим",
    open: "Тапшырууну текшерүү",
  },
};
const ru = {
  profile: "Карточка бригады",
  returnList: "К списку бригад",
  objects: "Объекты",
  timeline: "История",
  jobs: "Работы",
  summary: "Общие показатели",
  found: "Найдено",
  sort: "Сортировка",
  byName: "По названию",
  byLeader: "По бригадиру",
  review: "Проверить",
  previous: "Назад",
  incomplete:
    "Часть объектов недоступна. Итоги показаны по загруженным объектам.",
  help: "После создания откройте доступ бригадиру через настройки.",
  multi: "Назначить по зонам",
  cards: "Карточки",
  table: "Таблица",
  access: "Доступ",
  any: "Все",
  open: "Открыть задания",
  pick: "Выберите объект",
  noLines:
    "Нет работ для назначения. Проверьте утверждение плана и свободный объём в карточке объекта.",
  reset: "Сбросить",
  state: "Статус задания",
  subtitle: "Состав, доступ и назначение работ",
  handover: "Передать остаток",
  why: "Причина передачи",
  available: "Можно передать",
  locked: "Нет свободного остатка или не завершена сверка сдач и материалов",
  need: "Потребность в материалах",
  drawing: "Чертёж",
  upload: "Прикрепить чертёж",
  quarantine: "Файл в карантине",
  title: "Бригады и задания",
  back: "Учётная запись",
  loading: "Загрузка…",
  empty: "Нет заданий",
  noScope: "Нет доступных объектов или бригад",
  retry: "Обновить",
  fail: "Данные недоступны. Проверьте подключение и права доступа.",
  invalid: "Проверьте объём, участок и срок",
  conflict: "Данные изменились. Обновите список.",
  scope: "Область работы",
  all: "Все бригады",
  findCrew: "Поиск по бригаде или бригадиру",
  none: "Бригады не найдены",
  issues: "С препятствиями",
  needs: "С потребностью в материалах",
  registry: "Реестр бригад",
  crew: "Бригада",
  leader: "Бригадир",
  create: "Создать бригаду",
  grant: "Требуется доступ к бригаде",
  ready: "Доступ открыт",
  settings: "Настройки доступа",
  assign: "Назначить работу",
  line: "Работа и свободный объём",
  segment: "Участок",
  qty: "Объём",
  deadline: "Срок",
  description: "Техническое описание",
  history: "История задания",
  close: "Закрыть",
  ack: "Подтвердить получение",
  start: "Начать работу",
  reason: "Препятствие",
  report: "Сообщить о препятствии",
  ASSIGNED: "Назначено",
  ACKNOWLEDGED: "Получено",
  IN_PROGRESS: "В работе",
  tasks: "Задания",
  saved: "Сохранено",
  search: "Поиск заданий",
  unknown: "Ответ не получен. Повторите команду без изменения данных.",
};
const ky: typeof ru = {
  profile: "Бригаданын карточкасы",
  returnList: "Бригадалар тизмесине",
  objects: "Объекттер",
  timeline: "Тарых",
  jobs: "Иштер",
  summary: "Жалпы көрсөткүчтөр",
  found: "Табылды",
  sort: "Иреттөө",
  byName: "Аты боюнча",
  byLeader: "Бригадир боюнча",
  review: "Текшерүү",
  previous: "Артка",
  incomplete: "Айрым объекттер жеткиликсиз. Жүктөлгөн объекттер көрсөтүлдү.",
  help: "Түзгөндөн кийин жөндөөлөрдөн бригадирге уруксат бериңиз.",
  multi: "Аймактар боюнча дайындоо",
  cards: "Карточкалар",
  table: "Таблица",
  access: "Уруксат",
  any: "Баары",
  open: "Тапшырмаларды ачуу",
  pick: "Объектти тандаңыз",
  noLines:
    "Дайындай турган иш жок. Объекттин карточкасынан план бекитилгенин жана бош көлөмдү текшериңиз.",
  reset: "Тазалоо",
  state: "Тапшырманын абалы",
  subtitle: "Курамы, уруксат жана иш дайындоо",
  handover: "Калдыкты өткөрүү",
  why: "Өткөрүүнүн себеби",
  available: "Өткөрүүгө болот",
  locked: "Бош калдык жок же иштерди жана материалдарды салыштыруу бүтө элек",
  need: "Материалдарга муктаждык",
  drawing: "Чийме",
  upload: "Чиймени тиркөө",
  quarantine: "Файл карантинде",
  title: "Бригадалар жана тапшырмалар",
  back: "Эсеп жазуусу",
  loading: "Жүктөлүүдө…",
  empty: "Тапшырмалар жок",
  noScope: "Жеткиликтүү объект же бригада жок",
  retry: "Жаңыртуу",
  fail: "Маалымат жеткиликсиз. Байланышты жана укуктарды текшериңиз.",
  invalid: "Көлөмдү, тилкени жана мөөнөттү текшериңиз",
  conflict: "Маалымат өзгөрдү. Тизмени жаңыртыңыз.",
  scope: "Иш чөйрөсү",
  all: "Бардык бригадалар",
  findCrew: "Бригада же бригадир боюнча издөө",
  none: "Бригадалар табылган жок",
  issues: "Тоскоолдуктар бар",
  needs: "Материал керектелет",
  registry: "Бригадалардын тизмеси",
  crew: "Бригада",
  leader: "Бригадир",
  create: "Бригада түзүү",
  grant: "Бригадага кирүү укугу керек",
  ready: "Кирүүгө уруксат берилген",
  settings: "Укуктарды жөндөө",
  assign: "Иш дайындоо",
  line: "Иш жана бош көлөм",
  segment: "Тилке",
  qty: "Көлөм",
  deadline: "Мөөнөт",
  description: "Техникалык сүрөттөмө",
  history: "Тапшырманын тарыхы",
  close: "Жабуу",
  ack: "Алганымды ырастоо",
  start: "Ишти баштоо",
  reason: "Тоскоолдук",
  report: "Тоскоолдук жөнүндө билдирүү",
  ASSIGNED: "Дайындалды",
  ACKNOWLEDGED: "Алынды",
  IN_PROGRESS: "Иш жүрүүдө",
  tasks: "Тапшырмалар",
  saved: "Сакталды",
  search: "Тапшырмаларды издөө",
  unknown: "Жооп келген жок. Маалыматты өзгөртпөй кайра жөнөтүңүз.",
};
type Page = Extract<
  Awaited<ReturnType<typeof access.queryBrigades>>,
  { ok: true }
>["data"];
type Command = Parameters<typeof access.writeBrigade>[0];
type Scope = { tenantId: string; projectId?: string; brigadeId?: string };
type Option = { owner: string; scope: Scope; label: string };
type Person = { id: string; label: string };
async function scopes(signal: AbortSignal, l: typeof ru) {
  const session = await readSession(signal);
  if (session.kind !== "authenticated" || !session.actor) throw Error();
  const owner = session.actor;
  clearReports(owner);
  const result: Option[] = [];
  const seen = new Set<string>();
  for (const { tenantId, role } of session.workScopes ?? []) {
    if (role === "DIR")
      result.push({
        owner,
        scope: { tenantId },
        label: l.registry + " · " + tenantId.slice(0, 8),
      });
    const kind = role === "BRG" ? "crew" : "project";
    if (seen.has(tenantId + kind)) continue;
    seen.add(tenantId + kind);
    let after: string | null = null;
    do {
      const r: Awaited<ReturnType<typeof access.scopes>> = await access.scopes(
        { tenantId, kind, ...(after ? { after } : {}) },
        signal,
      );
      if (!r.ok) throw Error();
      for (const item of r.data.resources)
        result.push({
          owner,
          scope:
            kind === "crew"
              ? { tenantId, brigadeId: item.id }
              : { tenantId, projectId: item.id },
          label: item.label,
        });
      after = r.data.next;
    } while (after);
  }
  return result;
}
async function load(scope: Scope, signal: AbortSignal) {
  const page: Page = { crews: [], tasks: [], lines: [], events: [] };
  const leaders: Person[] = [];
  if (!scope.projectId && !scope.brigadeId) {
    let number: number | null = 0;
    do {
      const d: Awaited<ReturnType<typeof access.directory>> =
        await access.directory(
          { tenantId: scope.tenantId, page: number },
          signal,
        );
      if (!d.ok) throw Error();
      leaders.push(
        ...d.data.members.filter((m) => m.active && m.role === "BRG"),
      );
      number = d.data.nextPage;
    } while (number !== null);
  }
  let after: string | undefined;
  for (;;) {
    const r: Awaited<ReturnType<typeof access.queryBrigades>> =
      await access.queryBrigades(
        { ...scope, ...(after ? { after } : {}) },
        signal,
      );
    if (!r.ok) throw Error();
    const { crews, tasks, lines } = r.data;
    const end = [crews, tasks, lines]
      .flatMap((rows) => (rows.length === 50 ? [rows[49]!.id] : []))
      .sort()[0];
    const include = (x: { id: string }) => !end || x.id <= end;
    page.crews.push(...crews.filter(include));
    page.tasks.push(...tasks.filter(include));
    page.lines.push(...lines.filter(include));
    if (!end) return { ...page, leaders };
    after = end;
  }
}
const lBack = (language: "ru" | "ky") =>
  language === "ru" ? ru.jobs : ky.jobs;
function EngineerProject({
  tenantId,
  projectId,
  language,
  labels,
  back,
}: {
  tenantId: string;
  projectId: string;
  language: "ru" | "ky";
  labels: ProjectLabels;
  back: () => void;
}) {
  const [data, set] = useState<Query>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    void access
      .queryProjects({ tenantId, projectId }, c.signal)
      .then((r) => {
        if (c.signal.aborted) return;
        if (r.ok && r.data.projects[0]?.id === projectId) set(r.data);
        else fail(true);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [tenantId, projectId]);
  if (!data?.projects[0])
    return (
      <div>
        <p role="status">{failed ? labels.error : labels.wait}</p>
        <button onClick={back}>{lBack(language)}</button>
      </div>
    );
  return (
    <Matrix
      project={data.projects[0]}
      tenantId={tenantId}
      nodes={data.nodes ?? []}
      l={labels}
      language={language}
      initial=""
      back={back}
    />
  );
}
export function Brigades({
  labels,
  language,
  shell,
  nav,
}: {
  labels: ProjectLabels;
  language: "ru" | "ky";
  shell: ShellLabels;
  nav: { projects: string; settings: string; account: string; DIR: string };
}) {
  const l = language === "ru" ? ru : ky;
  const [options, setOptions] = useState<Option[]>(),
    [index, choose] = useState(0),
    [epoch, refresh] = useState(0),
    [failed, fail] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    void scopes(ac.signal, l)
      .then((r) => {
        if (!ac.signal.aborted) {
          const tenant = new URLSearchParams(window.location.search).get(
            "tenant",
          );
          if (tenant && !epoch) {
            const initial = r.findIndex((o) => o.scope.tenantId === tenant);
            if (initial < 0) {
              fail(true);
              return;
            }
            const target =
              new URLSearchParams(window.location.search).get("view") ===
              "journal"
                ? r.findIndex(
                    (o) => o.scope.tenantId === tenant && !!o.scope.projectId,
                  )
                : -1;
            choose(target < 0 ? initial : target);
          }
          setOptions(r);
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) fail(true);
      });
    return () => ac.abort();
  }, [epoch, l]);
  const option = options?.[index];
  useEffect(() => {
    if (option) selectReportScope(option.owner, option.scope.tenantId);
  }, [option]);
  const [showMatrix, toggleMatrix] = useState(false);
  const [initial, setInitial] = useState("");
  function navigate(i: number, id = "") {
    if (option?.scope.tenantId !== options?.[i]?.scope.tenantId) clearReports();
    toggleMatrix(false);
    setInitial(id);
    choose(i);
  }
  const registryIndex =
    options?.findIndex(
      (o) =>
        o.scope.tenantId === option?.scope.tenantId &&
        !o.scope.projectId &&
        !o.scope.brigadeId,
    ) ?? -1;

  const director =
    option &&
    options?.some(
      (o) =>
        o.scope.tenantId === option.scope.tenantId &&
        !o.scope.projectId &&
        !o.scope.brigadeId,
    );
  const teams = {
    key: "teams" as const,
    label: language === "ru" ? "Бригады" : "Бригадалар",
    href: "/brigades",
  };
  const account = {
    key: "profile" as const,
    label: nav.account,
    href: "/login",
  };
  return (
    <ApplicationShell
      director={director ? { language, nav } : undefined}
      labels={shell}

      workspace={{
        search: language === "ru" ? "Поиск по меню" : "Менюдан издөө",
        empty: language === "ru" ? "Раздел не найден" : "Бөлүм табылган жок",
        account: nav.account,
      }}
      active="teams"
      roleLabel={teams.label}
      preferences={director ? nav.DIR : language.toUpperCase()}
      entries={
        director
          ? [
              { key: "projects", label: nav.projects, href: "/projects" },
              teams,
              { key: "settings", label: nav.settings, href: "/access" },
              account,
            ]
          : [
              {
                key: "home" as const,
                href: "/home",
                label: language === "ru" ? "Главная" : "Башкы бет",
              },
              teams,
              account,
            ]
      }
    >
      <article className={[s.page, b.page].join(" ")}>
        <div className={s.heading}>
          <div>
            <h1>
              {director && !option?.scope.projectId ? teams.label : l.title}
            </h1>
            <small>{l.subtitle}</small>
          </div>
          <button
            onClick={() => {
              navigate(0);
              fail(false);
              setOptions(undefined);
              refresh((v) => v + 1);
            }}
          >
            {l.retry}
          </button>
        </div>
        {failed ? (
          <p role="alert">{l.fail}</p>
        ) : !options ? (
          <p>{l.loading}</p>
        ) : !option ? (
          <p>{l.noScope}</p>
        ) : (
          <>
            <div className={b.bar}>
              {director && option.scope.projectId && registryIndex >= 0 && (
                <button onClick={() => navigate(registryIndex)}>
                  ← {l.registry}
                </button>
              )}
              <label>
                {l.scope}
                <select
                  value={index}
                  onChange={(e) => navigate(Number(e.target.value))}
                >
                  {options.map((o, i) => (
                    <option key={JSON.stringify(o.scope)} value={i}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {!director && option.scope.projectId && !showMatrix && (
              <button onClick={() => toggleMatrix(true)}>{labels.board}</button>
            )}
            {!director && option.scope.projectId && showMatrix ? (
              <EngineerProject
                key={index}
                labels={labels}
                language={language}
                tenantId={option.scope.tenantId}
                projectId={option.scope.projectId}
                back={() => toggleMatrix(false)}
              />
            ) : (
              <Board
                owner={option.owner}
                initial={initial}
                options={options}
                navigate={navigate}
                key={index}
                scope={option.scope}
                l={l}
              />
            )}
          </>
        )}
      </article>
    </ApplicationShell>
  );
}
function Board({
  owner,
  scope,
  l,
  initial,
  options,
  navigate,
}: {
  owner: string;
  initial: string;
  options: Option[];
  navigate: (i: number, id: string) => void;
  scope: Scope;
  l: typeof ru;
}) {
  const dl = l === ru ? defectLabels.ru : defectLabels.ky;
  const [expenses, editExpenses] = useState<Record<string, ExpenseDraft[]>>({});
  const [proofs, remember] = useState<Record<string, string>>({});
  const rl = l === ru ? reviewLabels.ru : reviewLabels.ky;
  const [queue, chooseQueue] = useState(() =>
      scope.projectId &&
      new URLSearchParams(window.location.search).get("view") === "journal"
        ? "journal"
        : "",
    ),
    [floor, chooseFloor] = useState(""),
    [zone, chooseZone] = useState("");
  const words = l === ru ? reportWords.ru : reportWords.ky;
  const [data, set] = useState<Awaited<ReturnType<typeof load>>>(),
    [busy, wait] = useState(false),
    [message, notify] = useState(""),
    [epoch, reload] = useState(0),
    [multi, batch] = useState(false),
    [crewId, selectCrew] = useState(initial),
    [profile, inspect] = useState(""),
    [leader, byLeader] = useState(""),
    [order, sort] = useState("label" as "label" | "leader"),
    [pickProject, pick] = useState(""),
    [table, setTable] = useState(false),
    [permission, setPermission] = useState(""),
    [state, setState] = useState(""),
    [creating, setCreating] = useState(false),
    [filter, search] = useState(""),
    [history, show] = useState<{ id: string; events: Page["events"] }>();
  const journalHeading = useRef<HTMLHeadingElement>(null);
  const enterJournal = useRef(queue === "journal");
  useEffect(() => {
    if (enterJournal.current && data && journalHeading.current) {
      enterJournal.current = false;
      journalHeading.current.focus({ preventScroll: true });
      journalHeading.current.scrollIntoView({ block: "center" });
    }
  }, [data]);
  const controller = useRef<AbortController | null>(null),
    retry = useRef<{ payload: string; key: string } | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    controller.current = ac;
    void load(scope, ac.signal)
      .then((r) => {
        if (!ac.signal.aborted) set(r);
      })
      .catch(() => {
        if (!ac.signal.aborted) notify(l.fail);
      });
    return () => ac.abort();
  }, [scope, epoch, l]);
  async function run(body: Command | string) {
    const signal = controller.current?.signal;
    if (!signal || busy) return;
    wait(true);
    notify("");
    try {
      if (typeof body === "string") {
        const events: Page["events"] = [];
        for (;;) {
          const before = events.at(-1)?.version;
          const r = await access.queryBrigades(
            { ...scope, assignmentId: body, ...(before ? { before } : {}) },
            signal,
          );
          if (!r.ok) throw Error();
          events.push(...r.data.events);
          if (r.data.events.length < 50) break;
        }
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
      retry.current = null;
      setCreating(false);
      search("");
      setPermission("");
      setState("");
      show(undefined);
      set(undefined);
      notify(l.saved);
      reload((v) => v + 1);
    } catch {
      if (!signal.aborted) {
        set(undefined);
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
        set(undefined);
        reload((v) => v + 1);
        notify(l.saved);
      }
    } catch {
      notify(l.fail);
    } finally {
      wait(false);
    }
  }
  if (!data)
    return <p role="status">{message === l.fail ? message : l.loading}</p>;
  const { tenantId, projectId, brigadeId } = scope;
  const work = (r: { work: string; workKy: string | null }) =>
    l === ky ? (r.workKy ?? r.work) : r.work;
  const enabled = data.crews.filter((c) => c.enabled).length;
  const projects = options
    .map((o, i) => ({ ...o, i }))
    .filter((o) => o.scope.tenantId === tenantId && o.scope.projectId);
  const actions = (id: string) => (
    <div className={b.actions}>
      {projects.length > 0 && (
        <button
          className={b.primary}
          onClick={() => pick(pickProject === id ? "" : id)}
        >
          {l.assign}
        </button>
      )}
      {pickProject === id && (
        <label>
          {l.pick}
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) navigate(Number(e.target.value), id);
            }}
          >
            <option value="" disabled>
              {l.pick}
            </option>
            {projects.map((o) => (
              <option key={o.i} value={o.i}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        onClick={() => {
          inspect(id);
          document.getElementById("shell-content")?.scrollTo(0, 0);
        }}
      >
        {l.profile}
      </button>
    </div>
  );
  const badge = (enabled: boolean) => (
    <span className={enabled ? b.ready : b.pending}>
      {enabled ? l.ready : l.grant}
    </span>
  );
  const crews = data.crews.filter(
    (c) =>
      (!leader || leader === c.leader) &&
      (!permission || String(c.enabled) === permission) &&
      [c.label, c.leader]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  crews.sort((a, b) =>
    a[order].localeCompare(b[order], undefined, { numeric: true }),
  );
  const card = data.crews.find((c) => c.id === profile);
  if (card && !projectId && !brigadeId)
    return (
      <CrewProfile
        l={l}
        crew={card}
        options={options}
        tenantId={tenantId}
        navigate={navigate}
        back={() => {
          inspect("");
          pick("");
        }}
      />
    );
  const selected = data.crews.find((c) => c.id === crewId);
  const assigned = data.tasks.filter((t) => !crewId || t.brigadeId === crewId);
  const canReview =
    projectId &&
    !options.some(
      (o) =>
        o.scope.tenantId === tenantId &&
        !o.scope.projectId &&
        !o.scope.brigadeId,
    );
  const tasks = assigned.filter(
    (t) =>
      (!floor || t.floor === floor) &&
      (!zone || t.zoneName === zone) &&
      (!queue ||
        (queue === "journal"
          ? t.defects.length > 0
          : queue === "danger"
            ? urgent(t)
            : queue === "extra"
              ? t.extras.length > 0
              : queue === "pending"
                ? t.waitingCount > 0
                : queue === "returned"
                  ? /[1-9]/.test(t.returned)
                  : /[1-9]/.test(t.accepted))) &&
      (!state || t.state === state) &&
      [t.segment, t.brigade, t.zone, t.project, work(t)]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  return (
    <fieldset disabled={busy}>
      {message && <p role="status">{message}</p>}
      {!projectId && !brigadeId ? (
        <>
          {!creating && (
            <section className={s.card}>
              <small>{l.summary}</small>
              <div className={b.metrics}>
                {[
                  [l.all, data.crews.length],
                  [l.ready, enabled],
                  [l.grant, data.crews.length - enabled],
                ].map(([label, n]) => (
                  <div key={label}>
                    <small>{label}</small>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
            </section>
          )}
          {creating ? (
            <div className={b.createPanel}>
              <form
                className={s.card}
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = new FormData(e.currentTarget);
                  void run({
                    kind: "CREATE_BRIGADE",
                    tenantId,
                    commandKey: crypto.randomUUID(),
                    label: String(v.get("label")),
                    leaderId: String(v.get("leader")),
                  });
                }}
              >
                <label>
                  {l.crew}
                  <input required maxLength={120} name="label" />
                </label>
                <label>
                  {l.leader}
                  <select name="leader" required>
                    {data.leaders.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={b.actions}>
                  <button className={b.primary} disabled={!data.leaders.length}>
                    {l.create}
                  </button>
                  <button type="button" onClick={() => setCreating(false)}>
                    {l.previous}
                  </button>
                </div>
              </form>
              <section className={s.card}>
                <h2>{l.access}</h2>
                <p>{l.help}</p>
                <a className={b.link} href="/access">
                  {l.settings}
                </a>
              </section>
            </div>
          ) : (
            <>
              <section className={s.card}>
                <input
                  type="search"
                  aria-label={l.findCrew}
                  placeholder={l.findCrew}
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                <div className={b.filters}>
                  <label>
                    {l.leader}
                    <select
                      value={leader}
                      onChange={(e) => byLeader(e.target.value)}
                    >
                      <option value="">{l.any}</option>
                      {Array.from(new Set(data.crews.map((c) => c.leader))).map(
                        (x) => (
                          <option key={x}>{x}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    {l.access}
                    <select
                      value={permission}
                      onChange={(e) => setPermission(e.target.value)}
                    >
                      <option value="">{l.any}</option>
                      <option value="true">{l.ready}</option>
                      <option value="false">{l.grant}</option>
                    </select>
                  </label>
                  <label>
                    {l.sort}
                    <select
                      value={order}
                      onChange={(e) =>
                        sort(e.target.value === "leader" ? "leader" : "label")
                      }
                    >
                      <option value="label">{l.byName}</option>
                      <option value="leader">{l.byLeader}</option>
                    </select>
                  </label>
                </div>
                <div className={b.toolbar}>
                  <button aria-pressed={!table} onClick={() => setTable(false)}>
                    {l.cards}
                  </button>
                  <button aria-pressed={table} onClick={() => setTable(true)}>
                    {l.table}
                  </button>
                  <button
                    onClick={() => {
                      search("");
                      setPermission("");
                      sort("label");
                      byLeader("");
                    }}
                  >
                    {l.reset}
                  </button>
                  <Button onClick={() => setCreating(true)}>{l.create}</Button>
                  <a className={b.link} href="/access">
                    {l.settings}
                  </a>
                </div>
              </section>
              <strong role="status">
                {l.found} · {crews.length} / {data.crews.length}
              </strong>
              {!crews.length ? (
                <p className={s.card} role="status">
                  {l.none}
                </p>
              ) : table ? (
                <div className={b.scroll}>
                  <table aria-label={l.registry}>
                    <thead>
                      <tr>
                        {[l.crew, l.leader, l.access, l.tasks].map((v) => (
                          <th key={v}>{v}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {crews.map((c) => (
                        <tr key={c.id}>
                          <th scope="row">{c.label}</th>
                          <td>{c.leader}</td>
                          <td>{badge(c.enabled)}</td>
                          <td>{actions(c.id)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className={b.grid}>
                  {crews.map((c) => (
                    <article className={s.card} key={c.id}>
                      <div className={b.identity}>
                        <strong aria-hidden="true">{initials(c.label)}</strong>
                        <div>
                          <h3>{c.label}</h3>
                          <small>
                            {l.leader} · {c.leader}
                          </small>
                        </div>
                      </div>
                      {badge(c.enabled)}
                      {actions(c.id)}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <>
          {projectId && (
            <label>
              {l.crew}
              <select
                value={crewId}
                onChange={(e) => {
                  selectCrew(e.target.value);
                  chooseFloor("");
                  chooseZone("");
                  setState("");
                  search("");
                  show(undefined);
                }}
              >
                <option value="">{l.all}</option>
                {data.crews.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected && (
            <section className={s.card}>
              <h2>{selected.label}</h2>
              <p>
                {l.leader} · {selected.leader}
              </p>
              {badge(selected.enabled)}
              <div className={b.metrics}>
                <p>
                  {l.tasks} · {assigned.length}
                </p>
                <p>
                  {l.issues} ·{" "}
                  {
                    assigned.filter(
                      (t) => (!state || t.state === state) && t.obstacle,
                    ).length
                  }
                </p>
                <p>
                  {l.needs} ·{" "}
                  {
                    assigned.filter(
                      (t) => (!state || t.state === state) && t.materialNeed,
                    ).length
                  }
                </p>
              </div>
            </section>
          )}
          {projectId && enabled > 0 && data.lines.length > 0 && (
            <section className={s.card}>
              <button aria-pressed={multi} onClick={() => batch(!multi)}>
                {l.multi}
              </button>
              {multi && (
                <Multi
                  initial={crewId}
                  lines={data.lines}
                  crews={data.crews}
                  tenantId={tenantId}
                  projectId={projectId}
                  ky={l === ky}
                  l={l}
                  lockBoard={wait}
                  done={(n) => {
                    batch(false);
                    set(undefined);
                    show(undefined);
                    search("");
                    setState("");
                    selectCrew("");
                    notify(n ? l.saved + " · " + n : "");
                    reload((v) => v + 1);
                  }}
                />
              )}
            </section>
          )}
          {projectId && !multi && (
            <details className={s.card}>
              <summary>{l.assign}</summary>
              {!data.lines.length ? (
                <p>{l.noLines}</p>
              ) : !enabled ? (
                <p>{l.grant}</p>
              ) : (
                <form
                  className={b.form}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = new FormData(e.currentTarget);
                    const line = data.lines.find((r) => r.id === v.get("line"));
                    if (!line) return;
                    void run({
                      kind: "ASSIGN",
                      tenantId,
                      projectId,
                      commandKey: crypto.randomUUID(),
                      lineId: line.id,
                      revision: line.revision,
                      brigadeId: String(v.get("crew")),
                      quantity: String(v.get("qty")).replace(",", "."),
                      description: String(v.get("description")),
                      ...(String(v.get("need")).trim()
                        ? { materialNeed: String(v.get("need")) }
                        : {}),
                      segment: String(v.get("segment")),
                      deadline: String(v.get("date")),
                    });
                  }}
                >
                  <label>
                    {l.crew}
                    <select
                      key={crewId}
                      defaultValue={selected?.enabled ? crewId : ""}
                      name="crew"
                      required
                    >
                      <option value="" disabled>
                        {l.crew}
                      </option>
                      {data.crews
                        .filter((c) => c.enabled)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    {l.line}
                    <select name="line" required>
                      {data.lines.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.zone} · {work(r)} · {r.remaining} {r.unit} ·{" "}
                          {displayDate(r.deadline)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l.segment}
                    <input name="segment" required maxLength={180} />
                  </label>
                  <label>
                    {l.qty}
                    <input name="qty" required inputMode="decimal" />
                  </label>
                  <label>
                    {l.deadline}
                    <DateField name="date" required />
                  </label>
                  <label>
                    {l.description}
                    <input name="description" maxLength={2000} required />
                  </label>
                  <label>
                    {l.need}
                    <input name="need" maxLength={2000} />
                  </label>
                  <button>{l.assign}</button>
                </form>
              )}
            </details>
          )}
          <h2 ref={journalHeading} tabIndex={-1}>
            {queue === "journal" ? dl.journal : l.tasks}
          </h2>
          {data.tasks.some(urgent) && (
            <section
              role="alert"
              className={reviewStyle.record}
              data-critical="true"
            >
              <strong>
                {dl.critical} · {data.tasks.filter(urgent).length}
              </strong>
              <p>{dl.urgent}</p>
              <button
                type="button"
                onClick={() => {
                  chooseQueue("danger");
                  selectCrew("");
                  setState("");
                  search("");
                  chooseFloor("");
                  chooseZone("");
                  show(undefined);
                }}
              >
                {dl.journal}
              </button>
            </section>
          )}
          <div className={reviewStyle.tabs}>
            {(
              [
                ["", rl.all, assigned.length],
                [
                  "journal",
                  dl.journal,
                  assigned.reduce((a, t) => a + t.defects.length, 0),
                ],
                [
                  "extra",
                  dl.extra,
                  assigned.reduce((a, t) => a + t.extras.length, 0),
                ],
                [
                  "pending",
                  rl.waiting,
                  assigned.reduce((n, t) => n + t.waitingCount, 0),
                ],
                [
                  "returned",
                  rl.back,
                  assigned.filter((t) => /[1-9]/.test(t.returned)).length,
                ],
                [
                  "accepted",
                  rl.accepted,
                  assigned.filter((t) => /[1-9]/.test(t.accepted)).length,
                ],
              ] as const
            ).map(([id, title, count]) => (
              <button
                type="button"
                key={id}
                aria-pressed={queue === id}
                onClick={() => {
                  chooseQueue(id);
                  setState("");
                  search("");
                  chooseFloor("");
                  chooseZone("");
                  show(undefined);
                }}
              >
                {title} · {count}
              </button>
            ))}
          </div>
          <div className={b.bar}>
            <label>
              {rl.floor}
              <select
                value={floor}
                onChange={(e) => {
                  chooseFloor(e.target.value);
                  chooseZone("");
                }}
              >
                <option value="">{l.any}</option>
                {Array.from(new Set(data.tasks.map((t) => t.floor))).map(
                  (v) => (
                    <option key={v}>{v}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              {rl.zone}
              <select value={zone} onChange={(e) => chooseZone(e.target.value)}>
                <option value="">{l.any}</option>
                {Array.from(
                  new Set(
                    data.tasks
                      .filter((t) => !floor || t.floor === floor)
                      .map((t) => t.zoneName),
                  ),
                ).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          <div className={b.bar}>
            <label>
              {l.search}
              <input value={filter} onChange={(e) => search(e.target.value)} />
            </label>
            <label>
              {l.state}
              <select value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">{l.any}</option>
                {(["ASSIGNED", "ACKNOWLEDGED", "IN_PROGRESS"] as const).map(
                  (v) => (
                    <option key={v} value={v}>
                      {l[v]}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          <ConsumptionPanel
            key={[tenantId, projectId, brigadeId, crewId].join(":")}
            tenantId={tenantId}
            assignmentIds={tasks.map((t) => t.id)}
            labels={Object.fromEntries(
              tasks.map((t) => [
                t.id,
                [t.project, t.brigade, work(t)].join(" · "),
              ]),
            )}
            ky={l !== ru}
            role={brigadeId ? "BRG" : canReview ? "ENG" : "DIR"}
          />
          {!tasks.length && <p>{l.empty}</p>}
          {tasks.map((t) => {
            const key = {
              tenantId,
              projectId: t.projectId,
              assignmentId: t.id,
              brigadeId: t.brigadeId,
              expectedVersion: t.version,
            };
            return (
              <article className={s.card} key={t.id}>
                <h3>
                  {work(t)} · {t.quantity} {t.unit}
                </h3>
                <p>
                  {t.project} · {t.zone} · {t.segment}
                </p>
                <strong>
                  {t.brigade} · {l[t.state]}
                </strong>
                <p>
                  {l.deadline} · {displayDate(t.deadline)}
                </p>
                <p>{t.description}</p>
                {t.materialNeed && (
                  <p>
                    {l.need} · {t.materialNeed}
                  </p>
                )}
                {t.state === "IN_PROGRESS" && (
                  <p data-pending={t.id}>
                    <strong>
                      {rl.accepted} · {t.accepted} {t.unit}
                    </strong>{" "}
                    · {rl.back} · {t.returned} {t.unit} · {words.waiting} ·{" "}
                    {t.pending} {t.unit} · {words.available} · {t.available}{" "}
                    {t.unit}
                  </p>
                )}
                <Journal
                  task={t}
                  tenantId={tenantId}
                  l={dl}
                  role={brigadeId ? "BRG" : canReview ? "ENG" : "DIR"}
                  save={(c) => void run(c)}
                  photo={(parent, id) => void transfer(parent, id, "defect")}
                />
                {brigadeId && !urgent(t) && t.state === "IN_PROGRESS" && (
                  <Submission
                    owner={owner}
                    task={t}
                    tenantId={tenantId}
                    ky={l !== ru}
                    refresh={(msg) => {
                      notify(msg);
                      show(undefined);
                      set(undefined);
                      reload((v) => v + 1);
                    }}
                  />
                )}
                {t.drawings.map((file, i) => (
                  <button key={file} onClick={() => void transfer(t.id, file)}>
                    {l.drawing} {i + 1}
                  </button>
                ))}
                {projectId && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const file = new FormData(e.currentTarget).get("drawing");
                      if (file instanceof File && file.size)
                        void transfer(t.id, file);
                    }}
                  >
                    <label>
                      {l.drawing}
                      <input
                        name="drawing"
                        type="file"
                        required
                        accept="image/png,image/jpeg,application/pdf"
                      />
                    </label>
                    <button>{l.upload}</button>
                  </form>
                )}
                {t.obstacle && (
                  <p>
                    {l.reason} · {t.obstacle}
                  </p>
                )}
                {projectId && !urgent(t) && (
                  <details>
                    <summary>{l.handover}</summary>
                    {t.transferable ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const v = new FormData(e.currentTarget);
                          void run({
                            tenantId,
                            projectId,
                            kind: "HANDOVER",
                            sourceId: t.id,
                            brigadeId: String(v.get("target")),
                            quantity: String(v.get("qty")).replace(",", "."),
                            expectedVersion: t.version,
                            reason: String(v.get("why")),
                            segment: String(v.get("segment")),
                            commandKey: crypto.randomUUID(),
                          });
                        }}
                      >
                        <p>
                          {l.available} · {t.transferable} {t.unit}
                        </p>
                        <label>
                          {l.crew}
                          <select name="target" required>
                            {data.crews
                              .filter((c) => c.enabled && c.id !== t.brigadeId)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          {l.segment}
                          <input name="segment" maxLength={180} required />
                        </label>
                        <label>
                          {l.qty}
                          <input name="qty" inputMode="decimal" required />
                        </label>
                        <label>
                          {l.why}
                          <input name="why" maxLength={500} required />
                        </label>
                        <button>{l.handover}</button>
                      </form>
                    ) : (
                      <p>{l.locked}</p>
                    )}
                  </details>
                )}
                {brigadeId && /[1-9]/.test(t.quantity) && (
                  <>
                    <div className={s.row}>
                      {t.state !== "IN_PROGRESS" && (
                        <button
                          onClick={() =>
                            void run({
                              ...key,
                              kind: t.state === "ASSIGNED" ? "ACK" : "START",
                              commandKey: crypto.randomUUID(),
                            })
                          }
                        >
                          {t.state === "ASSIGNED" ? l.ack : l.start}
                        </button>
                      )}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run({
                          ...key,
                          kind: "OBSTACLE",
                          reason: String(
                            new FormData(e.currentTarget).get("reason"),
                          ),
                          commandKey: crypto.randomUUID(),
                        });
                      }}
                    >
                      <label>
                        {l.reason}
                        <input name="reason" required maxLength={1000} />
                      </label>
                      <button>{l.report}</button>
                    </form>
                  </>
                )}
                {history?.id === t.id ? (
                  <>
                    <button onClick={() => show(undefined)}>{l.close}</button>
                    <ol>
                      {history.events.map((e) => (
                        <li key={e.version}>
                          {e.at} · {e.actor} · {l[e.state]} {e.obstacle}
                          {e.decision && (
                            <div className={reviewStyle.review}>
                              <strong>
                                {rl.review} · {rl.accepted}{" "}
                                {e.decision.accepted} {t.unit}{" "}
                                {e.decision.segment}
                              </strong>
                              {/[1-9]/.test(e.decision.returned) && (
                                <p>
                                  {rl.returned} · {e.decision.returned} {t.unit}{" "}
                                  · {e.decision.reason}
                                </p>
                              )}
                              {brigadeId &&
                                /[1-9]/.test(e.decision.returned) &&
                                history.events.some(
                                  (x) =>
                                    x.submission?.id ===
                                      e.decision?.submissionId &&
                                    !x.submission?.corrected,
                                ) && (
                                  <form
                                    onSubmit={(ev) => {
                                      ev.preventDefault();
                                      if (!e.decision) return;
                                      const f = new FormData(ev.currentTarget);
                                      const extra =
                                        expenses[e.decision.submissionId] ?? [];
                                      if (
                                        extra.some(
                                          (x) =>
                                            !x.confirmed || !x.reason.trim(),
                                        )
                                      ) {
                                        notify(words.invalid);
                                        return;
                                      }
                                      void run({
                                        ...key,
                                        kind: "SUBMIT",
                                        ...(extra.length
                                          ? {
                                              consumption: extra.map((x) => ({
                                                materialId: x.materialId,
                                                locationId: x.locationId,
                                                sourceId: x.sourceId,
                                                quantity: x.quantity
                                                  .trim()
                                                  .replace(",", "."),
                                                reason: x.reason.trim(),
                                                confirmed: true as const,
                                              })),
                                            }
                                          : {}),
                                        commandKey: crypto.randomUUID(),
                                        quantity: e.decision.returned,
                                        correctionOf: e.decision.submissionId,
                                        started: String(f.get("started")),
                                        finished: String(f.get("finished")),
                                        comment: String(f.get("comment")),
                                        attachmentId:
                                          proofs[e.decision.submissionId] ??
                                          null,
                                      });
                                    }}
                                  >
                                    <ExpenseInput
                                      ky={l !== ru}
                                      tenantId={tenantId}
                                      assignmentId={t.id}
                                      volume=""
                                      rows={
                                        expenses[e.decision.submissionId] ?? []
                                      }
                                      change={(rows) => {
                                        const id = e.decision?.submissionId;
                                        if (id)
                                          editExpenses((prev) => ({
                                            ...prev,
                                            [id]: rows,
                                          }));
                                      }}
                                    />
                                    <label>
                                      {rl.from}
                                      <DateField required name="started" />
                                    </label>
                                    <label>
                                      {rl.to}
                                      <DateField required name="finished" />
                                    </label>
                                    <label>
                                      {rl.comment}
                                      <input
                                        required
                                        maxLength={1000}
                                        name="comment"
                                      />
                                    </label>
                                    <label>
                                      {dl.proof}
                                      <input
                                        type="file"
                                        accept="image/png,image/jpeg"
                                        onChange={(ev) => {
                                          const file = ev.target.files?.[0];
                                          if (file && e.decision)
                                            void transfer(
                                              t.id,
                                              file,
                                              "submission",
                                              e.decision.submissionId,
                                            );
                                        }}
                                      />
                                    </label>
                                    {proofs[e.decision.submissionId] && (
                                      <small>{dl.attached}</small>
                                    )}
                                    <button className={b.primary}>
                                      {rl.send} · {e.decision.returned} {t.unit}
                                    </button>
                                  </form>
                                )}
                            </div>
                          )}
                          {e.submission && (
                            <div data-report={e.submission.id}>
                              <strong>
                                {e.submission.correctionOf && rl.again + " · "}
                                {e.submission.reviewed
                                  ? rl.done
                                  : words.waiting}{" "}
                                · {e.submission.quantity} {t.unit}
                              </strong>
                              <p>
                                {displayDate(e.submission.started)} —{" "}
                                {displayDate(e.submission.finished)}
                              </p>
                              <p>{e.submission.comment}</p>
                              {canReview && !e.submission.reviewed && (
                                <ReviewForm
                                  labels={rl}
                                  quantity={e.submission.quantity}
                                  unit={t.unit}
                                  dl={dl}
                                  priorCritical={t.defects.some(
                                    (d) =>
                                      d.id === e.submission?.correctionOf &&
                                      !!d.action,
                                  )}
                                  photo={proofs[e.submission.id] ?? null}
                                  upload={(file) =>
                                    void transfer(
                                      e.submission!.id,
                                      file,
                                      "defect",
                                      e.submission!.id,
                                    )
                                  }
                                  onSave={(accepted, segment, reason, defect) =>
                                    void run({
                                      ...key,
                                      kind: "REVIEW",
                                      commandKey: crypto.randomUUID(),
                                      submissionId: e.submission!.id,
                                      ...(defect ? { defect } : {}),
                                      accepted,
                                      segment,
                                      reason,
                                    })
                                  }
                                />
                              )}
                              {e.submission.attachmentId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void transfer(
                                      t.id,
                                      e.submission!.attachmentId!,
                                      "submission",
                                    )
                                  }
                                >
                                  {words.download}
                                </button>
                              )}
                            </div>
                          )}
                          {e.handover && (
                            <p>
                              {l.why} · {e.handover}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <button onClick={() => void run(t.id)}>
                    {canReview && queue === "pending" ? rl.open : l.history}
                  </button>
                )}
              </article>
            );
          })}
        </>
      )}
    </fieldset>
  );
}
function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.replace("№", "").slice(0, 1))
    .join("")
    .toUpperCase();
}
function CrewProfile({
  crew,
  l,
  options,
  tenantId,
  navigate,
  back,
}: {
  crew: Page["crews"][number];
  l: typeof ru;
  options: Option[];
  tenantId: string;
  navigate: (i: number, id: string) => void;
  back: () => void;
}) {
  const [rows, setRows] = useState<Page["tasks"]>(),
    [partial, mark] = useState(false),
    [tab, switchTab] = useState("jobs"),
    [needle, search] = useState(""),
    [project, pick] = useState(""),
    [state, filter] = useState(""),
    [detail, show] = useState(""),
    [epoch, refresh] = useState(0);
  const [events, history] = useState<Page["events"]>(),
    [failed, fail] = useState(false);
  const projects = options
    .map((o, i) => ({ ...o, i }))
    .filter((o) => o.scope.tenantId === tenantId && o.scope.projectId);
  useEffect(() => {
    const ac = new AbortController();
    const scopes = options.filter(
      (o) => o.scope.tenantId === tenantId && o.scope.projectId,
    );
    const tasks: Page["tasks"] = [];
    async function read() {
      while (scopes.length && !ac.signal.aborted) {
        const item = scopes.shift()!;
        try {
          const result = await load(item.scope, ac.signal);
          tasks.push(...result.tasks.filter((t) => t.brigadeId === crew.id));
        } catch {
          if (!ac.signal.aborted) mark(true);
        }
      }
    }
    void Promise.all([read(), read()]).then(() => {
      if (!ac.signal.aborted)
        setRows(tasks.sort((a, b) => a.deadline.localeCompare(b.deadline)));
    });
    return () => ac.abort();
  }, [options, tenantId, crew.id, epoch]);
  const current = rows?.find((r) => r.id === detail);
  useEffect(() => {
    if (!current) return;
    const ac = new AbortController();
    async function read(task: Page["tasks"][number]) {
      const all: Page["events"] = [];
      for (;;) {
        const before = all.at(-1)?.version;
        const result = await access.queryBrigades(
          {
            tenantId,
            projectId: task.projectId,
            assignmentId: task.id,
            ...(before ? { before } : {}),
          },
          ac.signal,
        );
        if (ac.signal.aborted) return;
        if (!result.ok) throw Error();
        all.push(...result.data.events);
        if (result.data.events.length < 50) break;
      }
      history(all);
    }
    void read(current).catch(() => {
      if (!ac.signal.aborted) fail(true);
    });
    return () => ac.abort();
  }, [current, tenantId]);
  const work = (r: Page["tasks"][number]) =>
    l === ky ? (r.workKy ?? r.work) : r.work;
  const tasks =
    rows?.filter(
      (t) =>
        (!project || t.projectId === project) &&
        (!state || state === t.state) &&
        [work(t), t.zone, t.project, t.segment]
          .join(" ")
          .toLowerCase()
          .includes(needle.trim().toLowerCase()),
    ) ?? [];
  const assigned = projects.filter((o) =>
    rows?.some((t) => t.projectId === o.scope.projectId),
  );
  return (
    <div className={b.profile}>
      <div className={b.bar}>
        <button onClick={back}>← {l.returnList}</button>
        <button
          onClick={() => {
            setRows(undefined);
            mark(false);
            refresh((v) => v + 1);
            show("");
          }}
        >
          {l.retry}
        </button>
      </div>
      <section className={s.card}>
        <div className={b.identity}>
          <strong aria-hidden="true">{initials(crew.label)}</strong>
          <div>
            <h2>{crew.label}</h2>
            <small>
              {l.leader} · {crew.leader}
            </small>
          </div>
        </div>
        <span className={crew.enabled ? b.ready : b.pending}>
          {crew.enabled ? l.ready : l.grant}
        </span>
        <small>{assigned.map((o) => o.label).join(" · ")}</small>
      </section>
      {partial && <p role="alert">{l.incomplete}</p>}
      {!rows ? (
        <p role="status">{l.loading}</p>
      ) : (
        <>
          <section className={s.card}>
            <small>{l.summary}</small>
            <div className={b.metrics}>
              {[
                [l.jobs, rows.length],
                [
                  l.IN_PROGRESS,
                  rows.filter((t) => t.state === "IN_PROGRESS").length,
                ],
                [l.objects, assigned.length],
              ].map(([label, n]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
          </section>
          <div className={b.tabs}>
            {(["jobs", "objects", "timeline"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => {
                  switchTab(k);
                  show("");
                }}
              >
                {l[k]}
              </button>
            ))}
          </div>
          <section className={s.card}>
            {tab === "objects" ? (
              projects.map((o) => (
                <div className={b.taskRow} key={o.i}>
                  <strong>{o.label}</strong>
                  <small>
                    {l.tasks} ·{" "}
                    {
                      rows.filter((t) => t.projectId === o.scope.projectId)
                        .length
                    }
                  </small>
                  <button onClick={() => navigate(o.i, crew.id)}>
                    {l.assign}
                  </button>
                </div>
              ))
            ) : (
              <>
                <h2>{tab === "jobs" ? l.jobs : l.timeline}</h2>
                <div className={b.filters}>
                  <label>
                    {l.search}
                    <input
                      type="search"
                      value={needle}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <label>
                    {l.objects}
                    <select
                      value={project}
                      onChange={(e) => pick(e.target.value)}
                    >
                      <option value="">{l.any}</option>
                      {assigned.map((o) => (
                        <option key={o.i} value={o.scope.projectId}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l.state}
                    <select
                      value={state}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">{l.any}</option>
                      {(
                        ["ASSIGNED", "ACKNOWLEDGED", "IN_PROGRESS"] as const
                      ).map((k) => (
                        <option key={k} value={k}>
                          {l[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <small>
                  {l.found} · {tasks.length} / {rows.length}
                </small>
                {!tasks.length && <p>{l.empty}</p>}
                {tasks.map((t) => (
                  <article className={b.taskRow} key={t.id}>
                    <div>
                      <h3>
                        {work(t)} · {t.segment}
                      </h3>
                      <small>
                        {t.project} · {t.zone}
                      </small>
                    </div>
                    <strong>
                      {t.quantity} {t.unit}
                    </strong>
                    <span className={t.obstacle ? b.pending : b.ready}>
                      {l[t.state]}
                    </span>
                    <button
                      onClick={() => {
                        fail(false);
                        history(undefined);
                        show(detail === t.id ? "" : t.id);
                      }}
                    >
                      {detail === t.id
                        ? l.close
                        : tab === "timeline"
                          ? l.history
                          : l.open}
                    </button>
                    {detail === t.id && (
                      <div className={b.expanded}>
                        <p>
                          {t.description} · {l.deadline}{" "}
                          {displayDate(t.deadline)}
                        </p>
                        {t.obstacle && (
                          <p>
                            {l.reason} · {t.obstacle}
                          </p>
                        )}
                        {t.materialNeed && (
                          <p>
                            {l.need} · {t.materialNeed}
                          </p>
                        )}
                        <h3>{l.history}</h3>
                        {failed ? (
                          <p role="alert">{l.fail}</p>
                        ) : !events ? (
                          <p>{l.loading}</p>
                        ) : (
                          <ol>
                            {events.map((e) => (
                              <li key={e.version}>
                                {e.at} · {e.actor} · {l[e.state]} {e.obstacle}{" "}
                                {e.handover}
                              </li>
                            ))}
                          </ol>
                        )}
                        <button
                          onClick={() => {
                            const o = assigned.find(
                              (o) => o.scope.projectId === t.projectId,
                            );
                            if (o) navigate(o.i, crew.id);
                          }}
                        >
                          {l.tasks}
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

type Defect = NonNullable<Extract<Command, { kind: "REVIEW" }>["defect"]>;
function ReviewForm({
  dl,
  upload,
  photo,
  priorCritical,
  labels: l,
  quantity,
  unit,
  onSave,
}: {
  dl: typeof defectLabels.ru;
  upload: (file: File) => void;
  photo: string | null;
  priorCritical: boolean;
  labels: typeof reviewLabels.ru;
  quantity: string;
  unit: string;
  onSave: (
    accepted: string,
    segment: string,
    reason: string,
    defect: Defect | null,
  ) => void;
}) {
  const [critical, mark] = useState(priorCritical);
  const [mode, change] = useState("full");
  const [amountInput, editAmount] = useState("");
  const partial = amountInput.replace(",", ".");
  const parts = partial.split(".");
  const digits = Math.max(
    parts[1]?.length ?? 0,
    quantity.split(".")[1]?.length ?? 0,
  );
  function scaled(v: string) {
    const [whole, part = ""] = v.split(".");
    return BigInt(whole + part.padEnd(digits, "0"));
  }
  const valid =
    mode !== "partial" ||
    (/^(0|[1-9][0-9]*)([.][0-9]+)?$/.test(partial) &&
      scaled(partial) > BigInt(0) &&
      scaled(partial) < scaled(quantity));
  return (
    <form
      className={reviewStyle.review}
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        const form = new FormData(e.currentTarget);
        const amount =
          mode === "full"
            ? quantity
            : mode === "partial"
              ? String(form.get("amount")).replace(",", ".")
              : "0";
        onSave(
          amount,
          String(form.get("acceptedSegment") ?? ""),
          String(form.get("reason") ?? ""),
          mode === "full"
            ? null
            : {
                due: String(form.get("due")),
                photo,
                action: critical ? String(form.get("action")) : null,
              },
        );
      }}
    >
      <label>
        {l.review}
        <select value={mode} onChange={(e) => change(e.target.value)}>
          <option value="full">{l.full}</option>
          <option value="partial">{l.partial}</option>
          <option value="reject">{l.reject}</option>
        </select>
      </label>
      {mode === "partial" && (
        <label>
          {l.amount} · {unit}
          <input
            required
            name="amount"
            inputMode="decimal"
            maxLength={128}
            value={amountInput}
            onChange={(e) => editAmount(e.target.value)}
            aria-invalid={!!amountInput && !valid}
          />
          <small>
            {l.range} {quantity} {unit}
          </small>
          <small>{l.note}</small>
        </label>
      )}
      {mode !== "reject" && (
        <label>
          {l.segment}
          <input
            name="acceptedSegment"
            required
            maxLength={180}
            placeholder={l.example}
          />
        </label>
      )}
      {mode !== "full" && (
        <label>
          {l.reason}
          <input name="reason" required maxLength={1000} />
        </label>
      )}
      {mode !== "full" && (
        <>
          <label>
            {dl.due}
            <DateField required name="due" />
          </label>
          <label>
            {dl.photo}
            <input
              name="defectPhoto"
              type="file"
              accept="image/jpeg,image/png"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
              }}
            />
            {photo && <small>{dl.attached}</small>}
          </label>
          <label>
            <input
              type="checkbox"
              name="critical"
              checked={critical}
              disabled={priorCritical}
              onChange={(e) => mark(e.target.checked)}
            />
            {dl.critical}
          </label>
          {critical && (
            <>
              <p role="alert">{dl.urgent}</p>
              <label>
                {dl.action}
                <input name="action" maxLength={500} required />
              </label>
            </>
          )}
        </>
      )}
      <button className={b.primary} disabled={!valid}>
        {mode === "full" ? l.full : mode === "partial" ? l.partial : l.reject}
      </button>
    </form>
  );
}
