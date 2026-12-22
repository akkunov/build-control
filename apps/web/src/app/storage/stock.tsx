"use client";
import { useState } from "react";
import type { access } from "../login/auth-request";
import s from "./stock.module.css";

const ru = {
  title: "Остатки и движения",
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
  title: "Калдыктар жана кыймылдар",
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
  const rows = data.balances.filter((b) => b.locationId === place.id);
  const [selected, select] = useState("");
  const row = rows.find((b) => b.materialId === selected) ?? rows[0];
  const moves = data.movements.filter((m) => m.locationId === place.id);
  return (
    <details className={s.panel}>
      <summary>{l.title}</summary>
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
