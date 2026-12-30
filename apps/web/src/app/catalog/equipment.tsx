import { Maintenance, History } from "./maintenance";
import { useState } from "react";
import { useTransferJournal } from "../requests/use-transfer-journal";
import s from "./catalog.module.css";

const ru = {
  retry: "Повторить отправку",
  saved: "Запись сохранена",
  stale: "Не удалось сохранить. Проверьте данные и права доступа.",
  archive: "Списано",
  extensions: "Продления срока",
  title: "Оборудование и инструменты",
  positions: "На учёте",
  loans: "Выдачи",
  overdue: "Просрочено",
  history: "История движения",
  search: "Название, инвентарный номер или ответственный",
  refresh: "Обновить данные",
  empty: "Нет подходящих записей",
  busy: "Загрузка…",
  failed: "Данные не загрузились. Повторите запрос.",
  kit: "Комплектация",
  held: "Заблокировано",
  group: "Количественный учёт",
  legacy: "Нужен инвентарный номер",
  due: "Вернуть до",
  returning: "К возврату по документу",
  open: "Осталось вернуть",
  closed: "Передача завершена",
  receipt: "Поступление",
  outside: "Выбытие",
  only: "Только просроченные",
  issued: "Выдано",
  BRIGADE: "У бригады",
  TRANSIT: "В пути",
  TEMP: "Временное хранение",
  ZONE: "На складе",
  QUARANTINE: "Карантин",
  SERVICE: "В сервисе",
};
const ky: typeof ru = {
  retry: "Кайра жөнөтүү",
  saved: "Сакталды",
  stale: "Сакталган жок. Маалыматты текшериңиз.",
  archive: "Эсептен чыгарылды",
  extensions: "Мөөнөттү узартуу",
  title: "Жабдуулар жана шаймандар",
  positions: "Эсепте",
  loans: "Берилгендер",
  overdue: "Мөөнөтү өттү",
  history: "Кыймыл таржымалы",
  search: "Аталышы, инвентардык номери же жооптуу адам",
  refresh: "Маалыматты жаңылоо",
  empty: "Дал келген жазуу жок",
  busy: "Жүктөлүүдө…",
  failed: "Маалымат жүктөлгөн жок. Кайталаңыз.",
  kit: "Топтому",
  held: "Бөгөттөлдү",
  group: "Сандык эсеп",
  legacy: "Инвентардык номер керек",
  due: "Кайтаруу мөөнөтү",
  returning: "Документ боюнча кайтарылат",
  open: "Кайтарыла турганы",
  closed: "Өткөрүү аяктады",
  receipt: "Кирүү",
  outside: "Чыгуу",
  only: "Мөөнөтү өткөндөр гана",
  issued: "Берилди",
  BRIGADE: "Бригадада",
  TRANSIT: "Жолдо",
  TEMP: "Убактылуу сактоо",
  ZONE: "Кампада",
  QUARANTINE: "Карантин",
  SERVICE: "Тейлөөдө",
};
const positive = (x: string) => /[1-9]/.test(x);
export function Equipment({
  tenantId,
  language,
}: {
  tenantId: string;
  language: string;
}) {
  const l = language === "ky" ? ky : ru;
  const { rows, load, busy, notice, retry } = useTransferJournal(tenantId);
  const [view, setView] = useState<"positions" | "loans">("positions");
  const [text, setText] = useState("");
  const [late, setLate] = useState(false);
  const matches = (r: {
    name: string;
    number: string | null;
    location: string;
    holder?: string;
  }) =>
    [r.name, r.number, r.location, r.holder]
      .join(" ")
      .toLowerCase()
      .includes(text.trim().toLowerCase());
  const archive = rows?.retiredEquipment.filter(matches) ?? [];
  const equipment = rows?.equipment.filter(matches) ?? [];
  const loans =
    rows?.loans.filter((r) => matches(r) && (!late || r.overdue)) ?? [];
  const overdue = rows?.loans.filter((r) => r.overdue).length ?? 0;
  const qty = (q: string, u: string) => q.replace(".", ",") + " " + u;
  const date = (v: string) => v.split("-").reverse().join(".");
  return (
    <details
      className={s.equipment}
      open={
        (typeof window !== "undefined" &&
          window.location.hash.startsWith("#asset-")) ||
        undefined
      }
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>{l.title}</summary>
      <div className={s.actions}>
        {(["positions", "loans"] as const).map((v) => (
          <button
            type="button"
            key={v}
            aria-pressed={v === view}
            onClick={() => setView(v)}
          >
            {l[v]} · {v === "positions" ? equipment.length : loans.length}
          </button>
        ))}
        <button type="button" disabled={busy} onClick={() => void load(retry)}>
          {retry ? l.retry : l.refresh}
        </button>
      </div>
      <label>
        {l.search}
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {view === "loans" && (
        <label>
          <input
            type="checkbox"
            checked={late}
            onChange={(e) => setLate(e.target.checked)}
          />
          {l.only} · {overdue}
        </label>
      )}
      <div role="status">
        {busy
          ? l.busy
          : notice === "error"
            ? l.failed
            : notice === "saved"
              ? l.saved
              : notice === "stale"
                ? l.stale
                : !(view === "positions"
                      ? equipment.length + archive.length
                      : loans.length)
                  ? l.empty
                  : null}
      </div>
      <div className={s.inventory}>
        {view === "positions"
          ? equipment.map((r) => (
              <section
                key={[r.materialId, r.locationId, r.assetId].join(":")}
                tabIndex={-1}
                ref={(el) => {
                  if (
                    el &&
                    r.assetId &&
                    !el.dataset.selected &&
                    location.hash === "#asset-" + r.assetId
                  ) {
                    el.dataset.selected = "1";
                    el.focus({ preventScroll: true });
                    el.scrollIntoView({ block: "center" });
                  }
                }}
                className={s.card}
              >
                <div className={s.top}>
                  <h2>{r.name}</h2>
                  <strong>{qty(r.physical, r.unit)}</strong>
                </div>
                <small>
                  {r.number ? "№ " + r.number : r.assetId ? l.legacy : l.group}
                </small>
                <p>
                  <b>{l[r.kind as keyof typeof l]}</b> · {r.location}
                </p>
                <p>{r.holder}</p>
                {r.kit && (
                  <p>
                    {l.kit} · {r.kit}
                  </p>
                )}
                {positive(r.held) && (
                  <p>
                    {l.held} · {qty(r.held, r.unit)}
                  </p>
                )}
                {rows?.loans
                  .filter(
                    (x) =>
                      x.locationId === r.locationId &&
                      x.materialId === r.materialId &&
                      x.assetId === r.assetId &&
                      positive(x.remaining),
                  )
                  .map((x) => (
                    <p key={x.id}>
                      <b>
                        {x.overdue ? l.overdue : l.due} · {date(x.due)}
                      </b>{" "}
                      · {qty(x.remaining, x.unit)}
                    </p>
                  ))}
                <Maintenance
                  key={r.technicalVersion}
                  r={r}
                  load={load}
                  busy={busy}
                  tenantId={tenantId}
                  language={language}
                />
                <details>
                  <summary>{l.history}</summary>
                  <ol>
                    {r.history.map((h, i) => (
                      <li key={i}>
                        <small>
                          {h.at} · {h.document}
                        </small>
                        <p>
                          {h.from ?? l.receipt} → {h.to ?? l.outside} ·{" "}
                          {qty(h.quantity, r.unit)}
                        </p>
                      </li>
                    ))}
                  </ol>
                </details>
              </section>
            ))
          : loans.map((r) => (
              <section key={r.id} className={s.card}>
                <div className={s.top}>
                  <h2>{r.name}</h2>
                  <strong>{r.number ? "№ " + r.number : l.group}</strong>
                </div>
                <small>
                  {r.document} · {l.issued} {qty(r.quantity, r.unit)}
                </small>
                <p>{r.location}</p>
                <p>{r.holder}</p>
                {r.extensions.length > 0 && (
                  <details>
                    <summary>{l.extensions}</summary>
                    <p>
                      {l.due} · {date(r.originalDue)}
                    </p>
                    <ol>
                      {r.extensions.map((x) => (
                        <li key={x.due}>
                          <b>{date(x.due)}</b> · {x.document}
                          <p>
                            {x.actor} · {x.reason}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
                {positive(r.remaining) ? (
                  <>
                    <p>
                      <b>
                        {r.overdue ? l.overdue : l.due} · {date(r.due)}
                      </b>
                    </p>
                    <p>
                      {l.open} · {qty(r.remaining, r.unit)}
                    </p>
                    {positive(r.returning) && (
                      <p>
                        {l.returning} · {qty(r.returning, r.unit)}
                      </p>
                    )}
                  </>
                ) : (
                  <p>{l.closed}</p>
                )}
              </section>
            ))}
      </div>
      {view === "positions" && archive.length > 0 && (
        <details>
          <summary>
            {l.archive} · {archive.length}
          </summary>
          {archive.map((r) => (
            <section className={s.card} key={r.assetId}>
              <h2>
                {r.name} · № {r.number}
              </h2>
              <p>
                {r.at} · {r.document} · {r.location}
              </p>
              <p>{r.reason}</p>
              <History events={r.serviceHistory} language={language} />
            </section>
          ))}
        </details>
      )}
    </details>
  );
}
