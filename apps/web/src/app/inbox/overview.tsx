import Link from "next/link";
import { formatInputDate } from "@build-control/i18n/formatters";
import { useEffect, useRef, useState } from "react";
import type { InboxPage } from "./inbox";
import { Icon } from "@build-control/ui";
import { icon_search } from "@build-control/ui/icons";
import { overviewModel, glyphs, type Snapshot, type Row } from "./home-model";
import { summaryLabels } from "./home-copy";
import { StockMatches } from "./stock-matches";
import { directorLabels } from "../../widgets/shell/director";
import s from "./overview.module.css";
export type Role = "DIR" | "ENG" | "BRG" | "WH";
export const homeLabels = {
  ru: {
    home: "Главная",
    offline: "Нет связи. Когда сеть появится, сводка обновится автоматически.",
    denied: "Нет доступа к этому кабинету. Проверьте роль и организацию.",
    failure: "Не удалось загрузить сводку. Попробуйте обновить её ещё раз.",
    teams: "Бригады",
    search: "Поиск по названию",
    missing: "Ничего не найдено",
    noAccess: "Нет доступных записей",
    loadError: "Не удалось загрузить список",
    quick: "Быстрый переход",
    choose: "Откройте нужный раздел",
    settings: "Настройки",
    people: "Сотрудники и роли",
    plan: "План по зонам",
    types: "Виды работ",
    role: "Роль",
    DIR: "Обзор директора",
    ENG: "Обзор прораба",
    BRG: "Моя бригада",
    WH: "Кладовщик",
    projects: "Объекты",
    active: "В работе",
    critical: "Критично",
    decisions: "Решений",
    notice: "Уведомления",
    none: "Нет активных уведомлений",
    empty: "Нет действующих объектов",
    error: "Не удалось загрузить объекты",
    loading: "Загрузка…",
    requests: "Согласования",
    storage: "Склады",
    work: "Работы и приёмка",
    reports: "Отчёты",
    catalog: "Каталог",
    floor: "Этажи",
    tasks: "Мои задания",
    materials: "Материалы и инструменты",
    supplies: "Материалы",
    stock: "Остатки",
    unread: "Новые",
    overdue: "Просрочено",
    actions: "Рабочие разделы",
    exceptions: "Исключения",
    clear: "Сбросить поиск",
    noResults: "Объекты не найдены",
    open: "Открыть уведомления",
    all: "Все объекты",
    findSection: "Поиск раздела",
    city: "Бишкек",
    today: "Сегодня",
  },
  ky: {
    teams: "Бригадалар",
    search: "Аты боюнча издөө",
    missing: "Эч нерсе табылган жок",
    noAccess: "Жеткиликтүү жазуулар жок",
    loadError: "Тизме жүктөлгөн жок",
    quick: "Тез өтүү",
    choose: "Керектүү бөлүмдү ачыңыз",
    settings: "Жөндөөлөр",
    people: "Кызматкерлер жана ролдор",
    plan: "Аймактар боюнча план",
    types: "Иштин түрлөрү",
    home: "Башкы бет",
    offline:
      "Байланыш жок. Тармакка туташканда маалымат автоматтык түрдө жаңыланат.",
    denied: "Бул кабинетке кирүүгө уруксат жок. Ролду жана уюмду текшериңиз.",
    failure: "Маалыматты жүктөө мүмкүн болгон жок. Кайра жаңыртып көрүңүз.",
    role: "Роль",
    DIR: "Директордун сереби",
    ENG: "Прорабдын сереби",
    BRG: "Менин бригадам",
    WH: "Кампа башчысы",
    projects: "Объекттер",
    active: "Иштөөдө",
    critical: "Кооптуу",
    decisions: "Чечимдер",
    notice: "Билдирмелер",
    none: "Активдүү билдирмелер жок",
    empty: "Активдүү объекттер жок",
    error: "Объекттерди жүктөө мүмкүн болгон жок",
    loading: "Жүктөлүүдө…",
    requests: "Макулдашуулар",
    storage: "Кампалар",
    work: "Иштер жана кабыл алуу",
    reports: "Отчёттор",
    catalog: "Каталог",
    floor: "Кабаттар",
    tasks: "Тапшырмалар",
    materials: "Материалдар жана шаймандар",
    supplies: "Материалдар",
    stock: "Калдыктар",
    unread: "Жаңы",
    overdue: "Мөөнөтү өттү",
    actions: "Иш бөлүмдөрү",
    exceptions: "Өзгөчө учурлар",
    clear: "Издөөнү тазалоо",
    noResults: "Объекттер табылган жок",
    open: "Билдирмелерди ачуу",
    all: "Бардык объекттер",
    findSection: "Бөлүмдү издөө",
    city: "Бишкек",
    today: "Бүгүн",
  },
};
export function Overview({
  actor,
  snapshot,
  clear,
  query,
  more,
  notificationLabels,
  refresh,
  role,
  tenant,
  page,
  language,
}: {
  actor: string;
  snapshot: Snapshot;
  clear: () => void;
  query: string;
  more: string;
  notificationLabels: Record<InboxPage["items"][number]["kind"], string>;
  refresh: React.ReactNode;
  role: Role;
  tenant: string;
  page: InboxPage;
  language: keyof typeof homeLabels;
}) {
  const l = homeLabels[language],
    director = role === "DIR";
  const c = summaryLabels[language];
  const [filter, setFilter] = useState("");
  const [scope, changeScope] = useState("");
  const [panel, open] = useState("");
  const panelTitle = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const term = (director ? query : filter).trim().toLowerCase();
  const wh = role === "WH";
  const model = overviewModel(
    snapshot,
    page.items,
    tenant,
    language,
    l,
    notificationLabels,
    scope,
    actor,
  );
  const {
    stats,
    url,
    main,
    primary,
    follow,
    side,
    quick,
    events,
    resourceRows,
    alerts,
  } = model;
  const menu = directorLabels(language);
  const filterRow = (row: Row) =>
    [row.title, row.description, row.badge]
      .join(" ")
      .toLowerCase()
      .includes(term);
  const matches = resourceRows.filter(filterRow);
  const project = matches[0];
  const planUrl = project
    ? url("projects") + "&project=" + project.key + "#plans"
    : url("projects");
  const destinations = [
    [menu.work, menu.plan, l.plan, planUrl],
    [menu.teams, menu.assignments, menu.teams, url("brigades")],
    [
      menu.warehouse,
      menu.inventory,
      l.materials,
      url("storage") + "&view=warehouse",
    ],
    [menu.reports, "R01–R06", menu.reports, url("reports")],
    [l.settings, menu.permissions, l.people, url("access")],
    [menu.audit, menu.history, menu.history, url("audit")],
  ] as const;
  const now = new Date(snapshot.asOf);
  const date = formatInputDate(
    language,
    new Date(
      new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bishkek" }).format(
        now,
      ) + "T00:00:00Z",
    ),
  );
  const time = new Intl.DateTimeFormat(language + "-KG", {
    timeZone: "Asia/Bishkek",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  const allRows = [main, ...quick, ...events, ...follow.rows, ...side.rows];
  const lists = [
    primary,
    follow,
    side,
    ...stats,
    ...allRows.flatMap((r) => (typeof r.target === "string" ? [] : [r.target])),
  ];
  const visible = lists.find(
    (g) => ("id" in g ? g.id : undefined) === panel || g.title === panel,
  );
  useEffect(() => {
    if (panel) {
      panelTitle.current?.focus({ preventScroll: true });
      panelTitle.current?.scrollIntoView({ block: "nearest" });
    }
  }, [panel]);
  function expand(title: string) {
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    open(title);
  }
  function close() {
    open("");
    trigger.current?.focus();
  }
  function action(
    row: Row,
    mode: "line" | "quick" | "button" | "warning" = "line",
  ) {
    const { title, description, badge, icon, tone, target } = row;
    const content =
      mode === "button" ? (
        title
      ) : (
        <>
          <span className={s.symbol}>
            <Icon icon={glyphs[icon]} size={20} decorative />
          </span>
          <span className={s.text}>
            <strong>{title}</strong>
            {description && <small>{description}</small>}
          </span>
          {badge && <span className={s.badge}>{badge}</span>}
          <Icon icon={glyphs.next} size={16} decorative />
        </>
      );
    const props = { className: s[mode] ?? "", "data-tone": tone };
    return typeof target === "string" ? (
      <Link key={row.key} prefetch={false} href={target} {...props}>
        {content}
      </Link>
    ) : (
      <button
        key={row.key}
        {...props}
        onClick={() => expand(target.id ?? target.title)}
      >
        {content}
      </button>
    );
  }
  const search = !director && (
    <input
      className={s.search}
      type="search"
      aria-label={wh ? c.search : l.search}
      value={filter}
      onChange={(e) => {
        setFilter(e.target.value);
        open("");
      }}
      placeholder={wh ? " " : l.search}
    />
  );
  function section(group: typeof primary, limit: number, projectList = false) {
    const rows =
      projectList && term ? group.rows.filter(filterRow) : group.rows;
    return (
      <section
        data-group={
          group === primary ? "main" : group === follow ? "follow" : "side"
        }
      >
        <div className={s.bar}>
          <h2>{group.title}</h2>
          {director && group === follow ? (
            <Link prefetch={false} href={url("inbox")}>
              {group.action}
            </Link>
          ) : (
            <button onClick={() => expand(group.title)}>{group.action}</button>
          )}
        </div>
        {projectList && role === "ENG" && search}
        {projectList && director && term && (
          <button className={s.clear} onClick={clear}>
            {l.clear} · {query}
          </button>
        )}
        <div className={s.list}>
          {rows.length ? (
            rows
              .slice(0, term && projectList ? rows.length : limit)
              .map((row) => action(row))
          ) : (
            <p role={term && projectList ? "status" : undefined}>
              {term && projectList
                ? l.noResults
                : projectList
                  ? l.empty
                  : c.none}
            </p>
          )}
        </div>
      </section>
    );
  }
  const selection = (
    <select
      aria-label={l.projects}
      value={scope}
      onChange={(e) => {
        changeScope(e.target.value);
        setFilter("");
        clear();
        open("");
      }}
    >
      <option value="">{l.all}</option>
      {Array.from(model.projects, ([id, name]) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
  const stockCommands = (
    <>
      {selection}
      {action(main, "button")}
    </>
  );
  const found =
    wh && term
      ? [...matches, ...primary.rows, ...follow.rows, ...side.rows].filter(
          filterRow,
        )
      : matches;
  return (
    <section data-overview={role} className={s.overview}>
      <div className={s.heading}>
        <div>
          <h1>{l.home}</h1>
          <div className={s.date} data-time="">
            <small>
              {date}
              {" · "}
              {time}, {l.city}
            </small>
            {!wh && refresh}
          </div>
        </div>
        {wh ? (
          <div className={s.refresh}>{refresh}</div>
        ) : (
          <div className={s.commands}>
            {selection}
            {action(main, "button")}
          </div>
        )}
      </div>
      {wh && (
        <div className={s.tools}>
          {selection}
          <label className={s.lookup}>
            <Icon icon={icon_search} size={20} decorative />
            {search}
            <span aria-hidden="true">{c.search}</span>
            <span aria-hidden="true">{c.shortSearch}</span>
          </label>
          {action(main, "button")}
          <div className={s.phoneRefresh}>{refresh}</div>
        </div>
      )}
      {wh && term && (
        <section className={s.list} data-results="">
          {found.map((row) => action(row))}
          <StockMatches
            term={term}
            tenant={tenant}
            snapshot={snapshot}
            scope={scope}
            labels={l}
            empty={!found.length}
          />
        </section>
      )}
      <dl>
        {stats.map(({ title, icon, value, hint, tone }) => (
          <div data-tone={tone} key={title}>
            <dt>
              <button
                onClick={() => expand(title)}
                aria-expanded={panel === title}
              >
                {title}
                <span className={s.symbol}>
                  <Icon icon={glyphs[icon]} size={16} decorative />
                </span>
              </button>
            </dt>
            <dd>
              <span>{value}</span>
              {hint && <small>{hint}</small>}
            </dd>
          </div>
        ))}
      </dl>
      {visible && (
        <section
          className={s.expanded}
          data-expanded=""
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
        >
          <div className={s.bar}>
            <h2 ref={panelTitle} tabIndex={-1}>
              {visible.title}
            </h2>
            <button onClick={close}>{c.close}</button>
          </div>
          <div className={s.list}>
            {visible.rows.length ? (
              visible.rows.map((row) => action(row))
            ) : (
              <p>{c.none}</p>
            )}
          </div>
        </section>
      )}
      {alerts.length > 0 && !wh && (
        <div className={s.alerts}>
          {alerts.map((row) => action(row, "warning"))}
        </div>
      )}
      <div className={s.columns}>
        <div>
          {section(primary, 3)}
          {section(follow, 2)}
        </div>
        <div>
          {section(side, wh ? 2 : 4, !wh)}
          <nav aria-label={l.actions} className={s.shortcuts}>
            <h2>{director ? c.shortcuts : c.quick}</h2>
            {quick.map((row) => action(row, "quick"))}

            {director && (
              <details
                data-directory=""
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget))
                    event.currentTarget.open = false;
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.currentTarget.open = false;
                    event.currentTarget.querySelector("summary")?.focus();
                  }
                }}
              >
                <summary aria-label={c.sections + " · " + more}>
                  {c.sections}
                </summary>
                <section className={s.directory}>
                  <small>{menu.subtitleMore}</small>
                  <article>
                    <h2>{menu.sections}</h2>
                    {destinations.map(([title, desc, , href]) => (
                      <Link prefetch={false} key={href} href={href}>
                        <strong>{title}</strong>
                        <small>{desc}</small>
                      </Link>
                    ))}
                  </article>
                  <article>
                    <h2>{l.quick}</h2>
                    <p>{l.choose}</p>
                    {destinations.map(([, , text, href]) => (
                      <Link prefetch={false} key={href} href={href}>
                        {text}
                      </Link>
                    ))}
                  </article>
                  <footer>
                    <Link prefetch={false} href={planUrl}>
                      {l.types}
                    </Link>
                    <Link prefetch={false} href={url("catalog")}>
                      {l.catalog}
                    </Link>
                    <Link prefetch={false} href={url("inbox")}>
                      {l.notice}
                    </Link>
                    {refresh}
                  </footer>
                </section>
              </details>
            )}
          </nav>
          {events.length > 0 && (
            <section>
              <div className={s.bar}>
                <h2>{c.events}</h2>
              </div>
              <div className={s.list}>
                {events.map((row) => action(row, "quick"))}
              </div>
            </section>
          )}
          {(wh || role === "BRG") && (
            <section data-assigned="">
              <div className={s.bar}>
                <h2>{wh ? l.storage : l.teams}</h2>
              </div>
              {wh ? (
                <div className={s.phoneCommands}>{stockCommands}</div>
              ) : (
                search
              )}
              <div className={s.list}>
                {matches.length ? (
                  matches.map((row) => action(row))
                ) : (
                  <p role={term && !wh ? "status" : undefined}>
                    {term ? l.missing : l.noAccess}
                  </p>
                )}
              </div>
            </section>
          )}
          {!director && (
            <footer className={s.links}>
              {!wh && (
                <Link prefetch={false} href={url("brigades")}>
                  {role === "BRG" ? l.tasks : l.work}
                </Link>
              )}
              <Link prefetch={false} href={url("reports")}>
                {l.reports}
              </Link>
              <Link prefetch={false} href={url("inbox")}>
                {l.notice}
              </Link>
            </footer>
          )}
        </div>
      </div>
    </section>
  );
}
