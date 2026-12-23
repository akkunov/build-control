import { formatInputDate } from "@build-control/i18n/formatters";
import { useEffect, useState } from "react";
import type { InboxPage } from "./inbox";
import type { Project } from "../projects/projects";
import { access } from "../login/auth-request";
import s from "./overview.module.css";
export type Role = "DIR" | "ENG" | "BRG" | "WH";
export const homeLabels = {
  ru: {
    home: "Главная",
    role: "Роль",
    DIR: "Обзор директора",
    ENG: "Обзор прораба",
    BRG: "Моя бригада",
    WH: "Рабочее место кладовщика",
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
    tasks: "Мои задания и сдача",
    materials: "Материалы и инструменты",
    stock: "Остатки и инвентаризация",
    unread: "Новые",
    overdue: "Просрочено",
    actions: "Рабочие разделы",
    open: "Открыть уведомления",
    all: "Все объекты",
    today: "Сегодня",
  },
  ky: {
    home: "Башкы бет",
    role: "Роль",
    DIR: "Директордун сереби",
    ENG: "Прорабдын сереби",
    BRG: "Менин бригадам",
    WH: "Кампа башчысынын иш орду",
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
    tasks: "Менин тапшырмаларым жана тапшыруу",
    materials: "Материалдар жана шаймандар",
    stock: "Калдыктар жана инвентаризация",
    unread: "Жаңы",
    overdue: "Мөөнөтү өттү",
    actions: "Иш бөлүмдөрү",
    open: "Билдирмелерди ачуу",
    all: "Бардык объекттер",
    today: "Бүгүн",
  },
};
export function Overview({
  role,
  tenant,
  page,
  language,
}: {
  role: Role;
  tenant: string;
  page: InboxPage;
  language: keyof typeof homeLabels;
}) {
  const l = homeLabels[language],
    director = role === "DIR";
  const [projects, setProjects] = useState<Project[] | null>(),
    [query, setQuery] = useState("");
  useEffect(() => {
    if (!director) return;
    const c = new AbortController();
    async function load() {
      const rows: Project[] = [];
      let after: string | null = null;
      do {
        const result: Awaited<ReturnType<typeof access.queryProjects>> =
          await access.queryProjects(
            { tenantId: tenant, ...(after ? { after } : {}) },
            c.signal,
          );
        c.signal.throwIfAborted();
        if (!result.ok) throw Error();
        rows.push(...result.data.projects.filter((p) => p.status === "ACTIVE"));
        after = result.data.next;
      } while (after);
      setProjects(rows);
    }
    void load().catch(() => {
      if (!c.signal.aborted) setProjects(null);
    });
    return () => c.abort();
  }, [director, tenant, page]);
  const items = page.items,
    urgent = items.filter((x) => x.urgent),
    top = urgent[0] ?? items.find((n) => !n.read) ?? items[0];
  const links: Record<Role, [string, string][]> = {
    DIR: [
      ["inbox", l.notice],
      ["requests", l.requests],
      ["storage", l.storage],
      ["catalog", l.catalog],
      ["brigades", l.work],
      ["reports", l.reports],
    ],
    ENG: [
      ["brigades", l.work],
      ["reports", l.reports],
      ["inbox", l.notice],
    ],
    BRG: [
      ["brigades", l.tasks],
      ["storage", l.materials],
      ["reports", l.reports],
      ["inbox", l.notice],
    ],
    WH: [
      ["storage", l.stock],
      ["reports", l.reports],
      ["inbox", l.notice],
    ],
  };
  const url = (path: string) =>
    "/" + path + "?tenant=" + encodeURIComponent(tenant);
  const stats = [
    [
      director ? l.active : l.unread,
      director
        ? (projects?.length ?? "—")
        : items.filter((n) => !n.read).length,
    ],
    [l.critical, urgent.length],
    [
      director ? l.decisions : l.overdue,
      items.filter((n) =>
        director ? !n.urgent && n.kind !== "RESOLVED" : n.overdue,
      ).length,
    ],
  ] as const;
  return (
    <section data-overview={role} className={s.overview}>
      <small>
        {l.today} ·{" "}
        {formatInputDate(
          language,
          new Date(
            new Intl.DateTimeFormat("sv-SE", {
              timeZone: "Asia/Bishkek",
            }).format(new Date()) + "T00:00:00Z",
          ),
        )}
      </small>
      <dl>
        {stats.map(([key, num]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{num}</dd>
          </div>
        ))}
      </dl>
      <div className={s.columns}>
        <section>
          <h2>{director ? l.projects : l.actions}</h2>
          {director ? (
            <>
              {projects === null ? (
                <p role="alert">{l.error}</p>
              ) : !projects ? (
                <p>{l.loading}</p>
              ) : projects.length === 0 ? (
                <p>{l.empty}</p>
              ) : (
                <>
                  {projects.length > 4 && (
                    <input
                      type="search"
                      aria-label={l.projects}
                      placeholder={l.projects}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  )}
                  {projects
                    .filter((p) =>
                      p.name.toLowerCase().includes(query.trim().toLowerCase()),
                    )
                    .slice(0, 4)
                    .map((p) => (
                      <a key={p.id} href={url("projects") + "&project=" + p.id}>
                        <strong>{p.name}</strong>
                        <small>
                          {l.floor} · {p.floors}
                        </small>
                      </a>
                    ))}
                </>
              )}
              <a href={url("projects")}>{l.all}</a>
            </>
          ) : (
            links[role].map(([path, text]) => (
              <a key={path} href={url(path)}>
                {text}
              </a>
            ))
          )}
        </section>
        <section>
          <h2>{top?.urgent ? l.critical : l.notice}</h2>
          <p data-critical={!!top?.urgent}>{top?.subject ?? l.none}</p>
          <a className={s.action} href={url("inbox")}>
            {l.open}
          </a>
        </section>
      </div>
      {director && (
        <nav aria-label={l.actions}>
          {links[role].map(([path, text]) => (
            <a key={path} href={url(path)}>
              {text}
            </a>
          ))}
        </nav>
      )}
    </section>
  );
}
