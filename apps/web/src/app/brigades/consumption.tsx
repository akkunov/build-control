import { useState, useRef, useEffect } from "react";
import { access } from "../login/auth-request";
import style from "./submission.module.css";
const ru = {
  title: "Расход бригады",
  add: "Добавить расход",
  remove: "Убрать строку",
  amount: "Фактический расход",
  fact: "Подтверждаю фактическое количество",
  reason: "Причина отклонения или расхода без нормы",
  free: "Свободно",
  held: "Распределено",
  suggest: "По норме",
  reload: "Обновить расход",
  error: "Не удалось выполнить операцию. Обновите данные и проверьте права.",
  empty: "Нет данных",
  verify: "Подтвердить расход",
  present: "Проверил наличие на месте, освободить",
  clarify: "Запросить уточнение",
  resolve: "Записать решение по превышению",
  posted: "Списано",
  pending: "На проверке",
  disputed: "Спорное количество. Недостаточно запаса для проведения.",
  excess: "Перерасход",
  repeat: "Повторный расход",
  batch: "Провести выбранные строки",
  choose: "Включить в пакет",
  amountCheck: "Проверенное количество",
  note: "Основание решения",
  ok: "Выполнено",
  fail: "Не проведено. Сверьте количество и версию.",
  resolved: "Решение принято",
  released: "Наличие подтверждено",
  declared: "Заявлено",
  waiting: "Требуется уточнение",
  retry: "Повторить запрос",
  loading: "Загрузка…",
};
const kg: typeof ru = {
  title: "Бригаданын чыгымы",
  add: "Чыгым кошуу",
  remove: "Сапты алып салуу",
  amount: "Иш жүзүндөгү чыгым",
  fact: "Иш жүзүндөгү көлөмдү ырастайм",
  reason: "Четтөөнүн же нормасыз чыгымдын себеби",
  free: "Бош калдык",
  held: "Бөлүштүрүлдү",
  suggest: "Норма боюнча",
  reload: "Чыгымды жаңылоо",
  error: "Аткарылган жок. Маалыматты жаңыртып, укуктарды текшериңиз.",
  empty: "Маалымат жок",
  verify: "Чыгымды ырастоо",
  present: "Жеринде бар экенин текшердим, бошотуу",
  clarify: "Тактоо суроо",
  resolve: "Ашыкча чыгым боюнча чечимди жазуу",
  posted: "Эсептен чыгарылды",
  pending: "Текшерүүдө",
  disputed: "Талаштуу көлөм. Запас жетишсиз.",
  excess: "Ашыкча чыгым",
  repeat: "Кайталанган чыгым",
  batch: "Тандалган саптарды өткөрүү",
  choose: "Топтомго кошуу",
  amountCheck: "Текшерилген көлөм",
  note: "Чечимдин негизи",
  ok: "Аткарылды",
  fail: "Өткөрүлгөн жок. Көлөмдү жана версияны текшериңиз.",
  resolved: "Чечим кабыл алынды",
  released: "Бар экени ырасталды",
  declared: "Билдирилди",
  waiting: "Тактоо керек",
  retry: "Кайра жөнөтүү",
  loading: "Жүктөлүүдө…",
};
type Position = Extract<
  Awaited<ReturnType<typeof access.queryAllocations>>,
  { ok: true }
>["data"]["positions"][number];
type Report = Extract<
  Awaited<ReturnType<typeof access.queryConsumption>>,
  { ok: true }
>["data"]["reports"][number];
type Item = Parameters<typeof access.writeConsumption>[0]["items"][number];
export type ExpenseDraft = {
  locationId: string;
  materialId: string;
  sourceId: string | null;
  quantity: string;
  reason: string;
  confirmed: boolean;
  label: string;
};
function suggested(rate: string | null, volume: string) {
  const value = volume.trim().replace(",", ".");
  if (!rate || value.length > 128 || !/^\d+(\.\d+)?$/.test(value)) return "";
  const scale =
    (rate.split(".")[1]?.length ?? 0) + (value.split(".")[1]?.length ?? 0);
  const product = (
    BigInt(rate.replace(".", "")) * BigInt(value.replace(".", ""))
  )
    .toString()
    .padStart(scale + 1, "0");
  return scale
    ? (product.slice(0, -scale) + "." + product.slice(-scale))
        .replace(/0+$/, "")
        .replace(/\.$/, "")
    : product;
}
export function ExpenseInput({
  ky,
  tenantId,
  assignmentId,
  volume,
  rows,
  change,
}: {
  ky: boolean;
  tenantId: string;
  assignmentId: string;
  volume: string;
  rows: ExpenseDraft[];
  change: (rows: ExpenseDraft[]) => void;
}) {
  const l = ky ? kg : ru;
  const [positions, set] = useState<Position[]>(),
    [message, tell] = useState("");
  async function load() {
    tell(l.loading);
    try {
      const res = await access.queryAllocations(
        { tenantId },
        new AbortController().signal,
      );
      if (!res.ok) throw Error();
      const list = res.data.positions.filter(
        (p) =>
          p.consumable &&
          !p.assetId &&
          p.works.some((w) => w.id === assignmentId),
      );
      set(list);
      tell(list.length ? "" : l.empty);
    } catch {
      tell(l.error);
    }
  }
  return (
    <>
      <button
        className={style.refreshExpense}
        type="button"
        onClick={() => void load()}
      >
        {l.add}
      </button>
      {message && <small role="status">{message}</small>}
      {positions?.map((p) => {
        const estimate = suggested(
          p.works.find((w) => w.id === assignmentId)?.rate ?? null,
          volume,
        );
        return (
          <fieldset key={p.locationId + p.materialId}>
            <legend>{p.material}</legend>
            {estimate && (
              <small>
                {l.suggest} · {estimate.replace(".", ",")} {p.unit}
              </small>
            )}
            {[
              { id: null, quantity: p.available },
              ...p.segments.filter(
                (s) =>
                  s.state === "ALLOCATED" && s.assignmentId === assignmentId,
              ),
            ].map((s) => {
              const label = [
                p.material,
                s.id ? l.held : l.free,
                s.quantity.replace(".", ",") + " " + p.unit,
              ].join(" · ");
              return (
                <button
                  key={s.id ?? "free"}
                  type="button"
                  onClick={() => {
                    change([
                      ...rows,
                      {
                        locationId: p.locationId,
                        materialId: p.materialId,
                        sourceId: s.id,
                        quantity: estimate,
                        reason: "",
                        confirmed: false,
                        label,
                      },
                    ]);
                    set(undefined);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </fieldset>
        );
      })}
      {rows.map((r, i) => {
        const update = (patch: Partial<ExpenseDraft>) =>
          change(rows.map((x, j) => (i === j ? { ...x, ...patch } : x)));
        return (
          <fieldset key={i}>
            <legend>{r.label}</legend>
            <label>
              {l.amount}
              <input
                inputMode="decimal"
                value={r.quantity}
                onChange={(e) =>
                  update({ quantity: e.target.value, confirmed: false })
                }
              />
            </label>
            <label>
              {l.reason}
              <textarea
                maxLength={500}
                value={r.reason}
                onChange={(e) => update({ reason: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={r.confirmed}
                onChange={(e) => update({ confirmed: e.target.checked })}
              />
              {l.fact}
            </label>
            <button
              type="button"
              onClick={() => change(rows.filter((_, j) => j !== i))}
            >
              {l.remove}
            </button>
          </fieldset>
        );
      })}
    </>
  );
}
const positive = (s: string) => /[1-9]/.test(s);
export function ConsumptionPanel({
  ky,
  tenantId,
  assignmentIds,
  focusReport,
  onDecision,
  labels,
  role,
}: {
  ky: boolean;
  tenantId: string;
  assignmentIds: string[];
  focusReport?: string;
  onDecision?: () => void;
  labels: Record<string, string>;
  role: "BRG" | "ENG" | "DIR";
}) {
  const l = ky ? kg : ru;
  const [rows, set] = useState<Report[]>([]),
    [busy, wait] = useState(false),
    [message, tell] = useState(""),
    [results, show] = useState<Record<string, boolean>>({}),
    [amounts, amount] = useState<Record<string, string>>({}),
    [notes, note] = useState<Record<string, string>>({}),
    [selected, select] = useState<string[]>([]),
    [retry, remember] = useState<Item[]>();
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  async function load(items?: Item[]) {
    ref.current?.abort();
    const controller = new AbortController();
    ref.current = controller;
    const { signal } = controller;
    wait(true);
    tell("");
    try {
      let confirmed = false;
      if (items) {
        remember(items);
        const response = await access.writeConsumption(
          { tenantId, items },
          signal,
        );
        if (!response.ok) throw Error();
        remember(undefined);
        confirmed = response.data.results.some(
          (x) => x.reportId === focusReport && x.ok,
        );
        show(
          Object.fromEntries(
            response.data.results.map((x) => [x.reportId, x.ok]),
          ),
        );
      }
      const page = await access.queryConsumption(
        { tenantId, viewRole: role },
        signal,
      );
      if (!page.ok) throw Error();
      if (signal.aborted) return;
      set(page.data.reports);
      if (
        confirmed &&
        onDecision &&
        page.data.reports.some((r) => r.id === focusReport)
      )
        onDecision();
      select([]);
      amount({});
      note({});
    } catch {
      if (!signal.aborted) {
        tell(l.error);
        set([]);
      }
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  const visible = rows.filter(
    (r) =>
      assignmentIds.includes(r.assignmentId) &&
      (!focusReport || r.id === focusReport),
  );
  function command(r: Report) {
    return {
      reportId: r.id,
      commandKey: crypto.randomUUID(),
      expectedVersion: r.version,
    };
  }
  function verify(r: Report): Item {
    return {
      ...command(r),
      kind: "VERIFY",
      quantity: (amounts[r.id] ?? r.remaining).replace(",", "."),
    };
  }
  return (
    <details
      id="consumption"
      open={focusReport ? true : undefined}
      className={style.report}
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>{l.title}</summary>
      <fieldset disabled={busy}>
        <button type="button" onClick={() => void load()}>
          {l.reload}
        </button>
        {retry && (
          <button type="button" onClick={() => void load(retry)}>
            {l.retry}
          </button>
        )}
        {(busy || message || !visible.length) && (
          <small role="status">{busy ? l.loading : message || l.empty}</small>
        )}
        {visible.map((r) => {
          const reason = notes[r.id]?.trim() ?? "",
            q = verify(r),
            open = positive(r.remaining),
            eng = role === "ENG" && open && !r.disputed;
          const normal =
            r.allowance !== null &&
            !r.repeat &&
            !r.clarification &&
            decimalCompare(r.quantity, r.allowance);
          const decision =
            role === "DIR" && !open && positive(r.excess) && !r.resolved;
          return (
            <fieldset key={r.id} className={style.expense}>
              <legend>
                <strong>{r.material}</strong> · {r.work}
              </legend>
              <small>
                {labels[r.assignmentId]} · № {r.id.slice(0, 8)}
              </small>
              <div className={style.metrics}>
                {(
                  [
                    "declared",
                    "posted",
                    "pending",
                    "released",
                    "excess",
                  ] as const
                )
                  .filter(
                    (k) =>
                      (k !== "released" && k !== "excess") || positive(r[k]),
                  )
                  .map((k) => (
                    <span key={k}>
                      {l[k]} ·{" "}
                      {(k === "declared"
                        ? r.quantity
                        : k === "pending"
                          ? r.disputed
                            ? "0"
                            : r.remaining
                          : r[k]
                      ).replace(".", ",")}{" "}
                      {r.unit}
                    </span>
                  ))}
                {r.allowance !== null && (
                  <span>
                    {l.suggest} · {r.allowance.replace(".", ",")} {r.unit}
                  </span>
                )}
              </div>
              {r.disputed && <strong>{l.disputed}</strong>}
              {r.repeat && <strong>{l.repeat}</strong>}
              {r.clarification && <strong>{l.waiting}</strong>}
              {r.resolved && <strong>{l.resolved}</strong>}
              {r.reason && <p>{r.reason}</p>}
              {r.note && <p>{r.note}</p>}
              {results[r.id] !== undefined && (
                <strong role="status">{results[r.id] ? l.ok : l.fail}</strong>
              )}
              {eng && (
                <>
                  <label>
                    {l.amountCheck}
                    <input
                      inputMode="decimal"
                      value={amounts[r.id] ?? r.remaining}
                      onChange={(e) =>
                        amount({ ...amounts, [r.id]: e.target.value })
                      }
                    />
                  </label>
                  <button type="button" onClick={() => void load([q])}>
                    {l.verify}
                  </button>
                  {normal && (
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.includes(r.id)}
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...selected, r.id]
                              : selected.filter((x) => x !== r.id),
                          )
                        }
                      />
                      {l.choose}
                    </label>
                  )}
                </>
              )}
              {(decision || eng) && (
                <label>
                  {l.note}
                  <input
                    maxLength={500}
                    value={notes[r.id] ?? ""}
                    onChange={(e) => note({ ...notes, [r.id]: e.target.value })}
                  />
                </label>
              )}
              {eng && q.kind === "VERIFY" && (
                <>
                  <button
                    type="button"
                    disabled={!reason}
                    onClick={() =>
                      void load([{ ...command(r), kind: "CLARIFY", reason }])
                    }
                  >
                    {l.clarify}
                  </button>
                  <button
                    type="button"
                    disabled={!reason}
                    onClick={() =>
                      void load([
                        {
                          ...command(r),
                          kind: "PRESENT",
                          quantity: q.quantity,
                          reason,
                          confirmed: true,
                        },
                      ])
                    }
                  >
                    {l.present}
                  </button>
                </>
              )}
              {decision && (
                <button
                  type="button"
                  disabled={!reason}
                  onClick={() =>
                    void load([{ ...command(r), kind: "RESOLVE", reason }])
                  }
                >
                  {l.resolve}
                </button>
              )}
            </fieldset>
          );
        })}
        {selected.length > 0 && (
          <button
            type="button"
            onClick={() =>
              void load(
                visible.filter((r) => selected.includes(r.id)).map(verify),
              )
            }
          >
            {l.batch}
          </button>
        )}
      </fieldset>
    </details>
  );
}
function decimalCompare(a: string, b: string) {
  const scale = Math.max(
    a.split(".")[1]?.length ?? 0,
    b.split(".")[1]?.length ?? 0,
  );
  const value = (v: string) =>
    BigInt(v.split(".")[0] + (v.split(".")[1] ?? "").padEnd(scale, "0"));
  return value(a) <= value(b);
}
