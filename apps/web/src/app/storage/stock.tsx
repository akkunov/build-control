"use client";
import Link from "next/link";
import { useState } from "react";
import type { access } from "../login/auth-request";
import s from "./stock.module.css";

const ru = {
  expand: "Развернуть",
  collapse: "Свернуть карточку",
  title: "Остатки и движения",
  card: "Карточка материала",
  catalog: "Каталог материалов",
  custody: "Запас бригады",
  received: "Получено",
  allocated: "Распределено",
  expense: "Расход на проверке",
  consumed: "Подтверждённый расход",
  returned: "Возвращено на склад",
  transferred: "Передано",
  disputes: "Расхождения",
  works: "Распределение по работам",
  PENDING: "На проверке у прораба",
  ALLOCATED: "Распределено",
  EXPENSE: "Расход на проверке",
  explanation: "Распределение и расход на проверке уже включены в блокировки.",
  material: "Материал",
  physical: "Остаток",
  held: "Резерв и блокировки",
  available: "Свободно",
  recent: "Последние движения",
  none: "Движений пока нет",
  note: "Резерв не меняет физический остаток.",
  restricted: "Запас в транзите, карантине и сервисе недоступен для выдачи.",
  OPENING: "Начальный остаток",
  RECEIPT: "Поступление",
  MOVE: "Перемещение",
  CONSUMPTION: "Расход",
  DISPOSAL: "Выбытие",
  CORRECTION: "Корректировка",
  limit: "Показаны последние 30 движений места. Время Бишкека.",
};
const ky: Record<keyof typeof ru, string> = {
  expand: "Кеңейтүү",
  collapse: "Карточканы жыйноо",
  title: "Калдыктар жана кыймылдар",
  card: "Материалдын карточкасы",
  catalog: "Материалдардын каталогу",
  custody: "Бригаданын запасы",
  received: "Алынды",
  allocated: "Бөлүштүрүлдү",
  expense: "Чыгым текшерүүдө",
  consumed: "Ырасталган чыгым",
  returned: "Кампага кайтарылды",
  transferred: "Өткөрүлдү",
  disputes: "Айырмачылыктар",
  works: "Иштер боюнча бөлүштүрүү",
  PENDING: "Прораб текшерүүдө",
  ALLOCATED: "Бөлүштүрүлдү",
  EXPENSE: "Чыгым текшерүүдө",
  explanation:
    "Бөлүштүрүлгөн жана текшерилип жаткан көлөм бөгөттөргө киргизилген.",
  material: "Материал",
  physical: "Калдык",
  held: "Резерв жана бөгөттөр",
  available: "Бош калдык",
  recent: "Акыркы кыймылдар",
  none: "Кыймылдар азырынча жок",
  note: "Резерв иш жүзүндөгү калдыкты өзгөртпөйт.",
  restricted: "Жолдогу, карантиндеги жана сервистеги запасты берүүгө болбойт.",
  OPENING: "Баштапкы калдык",
  RECEIPT: "Келип түшүү",
  MOVE: "Которуу",
  CONSUMPTION: "Сарптоо",
  DISPOSAL: "Чыгаруу",
  CORRECTION: "Түзөтүү",
  limit: "Жайдын акыркы 30 кыймылы көрсөтүлдү. Бишкек убактысы.",
};
type Page = Extract<
  Awaited<ReturnType<typeof access.queryStorage>>,
  { ok: true }
>["data"];
function quantity(text: string) {
  const [whole, part] = text.split(".");
  const digits = part?.replace(/0+$/, "");
  return (
    (whole ?? "").replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") +
    (digits ? "," + digits : "")
  );
}
export function Stock({
  data,
  place,
  language,
}: {
  data: Page;
  place: Page["locations"][number];
  language: "ru" | "ky";
}) {
  const l = language === "ky" ? ky : ru;
  const [wide, setWide] = useState(false);
  const rows = data.balances.filter((b) => b.locationId === place.id);
  const [selected, select] = useState("");
  const row = rows.find((b) => b.materialId === selected) ?? rows[0];
  const moves = data.movements.filter((m) => m.locationId === place.id);
  return (
    <details className={s.panel} data-wide={wide}>
      <summary>{l.title}</summary>
      <button
        type="button"
        aria-pressed={wide}
        onClick={(e) => {
          const el = e.currentTarget;
          setWide(!wide);
          requestAnimationFrame(() => el.scrollIntoView({ block: "center" }));
        }}
      >
        {wide ? l.collapse : l.expand}
      </button>
      {!row ? (
        <p>{l.none}</p>
      ) : (
        <>
          <label>
            {l.material}
            <select
              value={row.materialId}
              onChange={(e) => select(e.target.value)}
            >
              {rows.map((b) => (
                <option value={b.materialId} key={b.materialId}>
                  {b.name} · {b.symbol}
                </option>
              ))}
            </select>
          </label>
          {data.director && (
            <header className={s.materialHeading}>
              <div>
                <small>{l.card}</small>
                <h3>
                  {row.name} · {row.symbol}
                </h3>
              </div>
              <Link prefetch={false} href="/catalog">
                {l.catalog}
              </Link>
            </header>
          )}
          <dl>
            {(["physical", "held", "available"] as const).map((key) => (
              <div key={key}>
                <dt>{l[key]}</dt>
                <dd>
                  {quantity(row[key])} {row.symbol}
                </dd>
              </div>
            ))}
          </dl>
          <small>
            {["TRANSIT", "QUARANTINE", "SERVICE"].includes(place.type)
              ? l.restricted
              : l.note}
          </small>
          {place.type === "BRIGADE" && (
            <>
              <h3>{l.custody}</h3>
              <dl>
                {(
                  [
                    "received",
                    "allocated",
                    "expense",
                    "consumed",
                    "returned",
                    "transferred",
                  ] as const
                ).map((k) => (
                  <div key={k}>
                    <dt>{l[k]}</dt>
                    <dd>
                      {quantity(
                        k === "allocated" || k === "expense"
                          ? row.allocation[k]
                          : row.totals[k],
                      )}{" "}
                      {row.symbol}
                    </dd>
                  </div>
                ))}
                <div>
                  <dt>{l.disputes}</dt>
                  <dd>{row.disputes}</dd>
                </div>
              </dl>
              <small>{l.explanation}</small>
              {row.allocation.works.length > 0 && (
                <>
                  <h3>{l.works}</h3>
                  <ul>
                    {row.allocation.works.map((w) => (
                      <li key={w.id}>
                        <div>
                          {w.work}
                          <small>{l[w.state]}</small>
                        </div>
                        <strong>
                          {quantity(w.quantity)} {row.symbol}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
          <h3>{l.recent}</h3>
          <small>{l.limit}</small>
          <ul>
            {moves.map((m) => (
              <li key={m.id}>
                <div>
                  <strong>{l[m.kind]}</strong>
                  <b>
                    {m.quantity.startsWith("-") ? "" : "+"}
                    {quantity(m.quantity)} {m.symbol}
                  </b>
                </div>
                <span>
                  {m.name} · {m.reference}
                </span>
                <small>{m.at}</small>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
