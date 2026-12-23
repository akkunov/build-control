import { DateField, displayDate } from "../date-field";
import { useEffect, useState, useRef } from "react";
import { brigadeCommand } from "@build-control/contracts/access";
import { access } from "../login/auth-request";
import { fetchPage } from "../projects/plans";
import b from "./brigades.module.css";
type Page = Extract<
  Awaited<ReturnType<typeof access.queryBrigades>>,
  { ok: true }
>["data"];
type Assign = Extract<
  Parameters<typeof access.writeBrigade>[0],
  { kind: "ASSIGN" }
>;
type Scope = { tenantId: string; projectId: string };
type Labels = Record<
  | "crew"
  | "segment"
  | "deadline"
  | "description"
  | "need"
  | "assign"
  | "qty"
  | "retry"
  | "loading"
  | "saved"
  | "invalid"
  | "unknown"
  | "fail"
  | "conflict"
  | "noLines",
  string
>;
const copy = {
  ru: {
    work: "Вид работ",
    all: "Выбрать все",
    clear: "Снять выбор",
    zones: "Зоны",
    available: "Свободно",
    review: "Проверить назначения",
    edit: "Изменить",
    total: "Всего",
    hint: "Укажите объём для каждой зоны. Участок, срок и описание общие.",
    refresh: "Обновить остатки",
    resume: "Продолжить",
    invalid: "Проверьте объёмы и сроки по зонам",
    block: "Блок",
    floor: "Этаж",
    search: "Поиск по блоку, этажу или зоне",
  },
  ky: {
    work: "Иштин түрү",
    all: "Баарын тандоо",
    clear: "Тандоону тазалоо",
    zones: "Аймактар",
    available: "Бош",
    review: "Дайындоолорду текшерүү",
    edit: "Өзгөртүү",
    total: "Жалпы",
    hint: "Ар бир аймактын көлөмүн жазыңыз. Тилке, мөөнөт жана сүрөттөмө жалпы.",
    refresh: "Калдыктарды жаңыртуу",
    resume: "Улантуу",
    invalid: "Аймактардын көлөмүн жана мөөнөтүн текшериңиз",
    block: "Блок",
    floor: "Кабат",
    search: "Блок, кабат же аймак боюнча издөө",
  },
};
async function resolveLines(
  scope: Scope,
  lines: Page["lines"],
  signal: AbortSignal,
  ky: boolean,
) {
  const [plan, result] = await Promise.all([
    fetchPage(scope, signal),
    access.queryProjects(scope, signal),
  ]);
  if (!result.ok) throw Error();
  const nodes = new Map(result.data.nodes?.map((n) => [n.id, n]));
  const approved = new Map(plan.lines.map((l) => [l.id, l]));
  const works = new Map(plan.works.map((w) => [w.id, w]));
  const units = new Map(plan.units.map((u) => [u.id, u]));
  const t = ky ? copy.ky : copy.ru;
  return lines
    .filter((r) => /[1-9]/.test(r.remaining))
    .map((r) => {
      const a = approved.get(r.id),
        work = a && works.get(a.workTypeId),
        unit = work && units.get(work.unitId);
      const zone = a && nodes.get(a.zoneId),
        floor = zone?.parentId && nodes.get(zone.parentId),
        block = floor && floor.parentId && nodes.get(floor.parentId);
      if (
        !a ||
        !work ||
        !unit ||
        !zone ||
        !floor ||
        !block ||
        a.version !== r.revision
      )
        throw Error();
      return {
        ...r,
        type: work.id,
        scale: unit.scale,
        title:
          (ky ? (work.labelKy ?? work.label) : work.label) +
          (work.code ? " · " + work.code : ""),
        path: [
          t.block + " " + block.label,
          t.floor + " " + floor.label,
          zone.label,
        ].join(" / "),
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
}
function decimals(v: string) {
  return v.split(".")[1]?.length ?? 0;
}
function scaled(v: string, n: number) {
  return BigInt(v.replace(".", "") + "0".repeat(n - decimals(v)));
}
function valid(q: string, max: string, scale: number) {
  if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(q) || decimals(q) > scale) return false;
  const n = Math.max(decimals(q), decimals(max));
  return scaled(q, n) > BigInt(0) && scaled(q, n) <= scaled(max, n);
}
function sum(values: string[]) {
  const n = values.reduce((a, v) => Math.max(a, decimals(v)), 0);
  const s = values
    .reduce((a, v) => a + scaled(v, n), BigInt(0))
    .toString()
    .padStart(n + 1, "0");
  return n ? s.slice(0, -n) + "." + s.slice(-n) : s;
}
export function Multi({
  tenantId,
  projectId,
  lines,
  crews,
  initial,
  ky,
  l,
  lockBoard,
  done,
}: {
  tenantId: string;
  projectId: string;
  lines: Page["lines"];
  crews: Page["crews"];
  initial: string;
  ky: boolean;
  l: Labels;
  lockBoard: (v: boolean) => void;
  done: (count: number) => void;
}) {
  const t = ky ? copy.ky : copy.ru;
  const [rows, setRows] = useState<Awaited<ReturnType<typeof resolveLines>>>(),
    [type, select] = useState(""),
    [qty, setQty] = useState<Record<string, string>>({}),
    [search, find] = useState(""),
    [commands, review] = useState<Assign[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [completed, count] = useState(0);
  const ref = useRef<AbortController | null>(null),
    lock = useRef(false);
  useEffect(() => {
    const c = new AbortController();
    ref.current = c;
    void resolveLines({ tenantId, projectId }, lines, c.signal, ky)
      .then((r) => {
        if (!c.signal.aborted) {
          setRows(r);
          select(r[0]?.type ?? "");
        }
      })
      .catch(() => {
        if (!c.signal.aborted) fail(l.fail);
      });
    return () => c.abort();
  }, [tenantId, projectId, lines, ky, l.fail]);
  async function submit() {
    const signal = ref.current?.signal;
    if (lock.current || !signal || signal.aborted) return;
    lock.current = true;
    lockBoard(true);
    wait(true);
    fail("");
    try {
      for (let i = completed; i < commands.length; i++) {
        if (signal.aborted) return;
        const r = await access.writeBrigade(commands[i]!, signal);
        if (!r.ok) {
          fail(
            r.status === 409
              ? l.conflict
              : r.status === 422
                ? l.invalid
                : r.status >= 500
                  ? l.unknown
                  : l.fail,
          );
          return;
        }
        count(i + 1);
      }
      if (!signal.aborted) done(commands.length);
    } catch {
      if (!signal.aborted) fail(l.unknown);
    } finally {
      lock.current = false;
      lockBoard(false);
      wait(false);
    }
  }
  if (!rows)
    return error ? (
      <div role="alert">
        {error} <button onClick={() => done(0)}>{t.refresh}</button>
      </div>
    ) : (
      <p role="status">{l.loading}</p>
    );
  if (!rows.length) return <p>{l.noLines}</p>;
  const options = new Map(rows.map((r) => [r.type, r.title]));
  const group = rows.filter((r) => r.type === type),
    picked = group.filter((r) => qty[r.id] !== undefined),
    visible = group.filter((r) =>
      r.path.toLowerCase().includes(search.trim().toLowerCase()),
    );
  const ok =
    picked.length > 0 &&
    picked.every((r) =>
      valid(qty[r.id]!.replace(",", "."), r.remaining, r.scale),
    );
  const checking = commands.length > 0;
  return (
    <form
      data-multi=""
      onSubmit={(e) => {
        e.preventDefault();
        if (checking) {
          void submit();
          return;
        }
        const v = new FormData(e.currentTarget),
          get = (k: string) => String(v.get(k) ?? "").trim();
        const list: Assign[] = picked.map((r) => ({
          kind: "ASSIGN",
          tenantId,
          projectId,
          brigadeId: get("crew"),
          lineId: r.id,
          revision: r.revision,
          quantity: qty[r.id]!.replace(",", "."),
          deadline: get("date"),
          segment: get("segment"),
          description: get("description"),
          ...(get("need") ? { materialNeed: get("need") } : {}),
          commandKey: crypto.randomUUID(),
        }));
        if (
          !ok ||
          list.some(
            (cmd, i) =>
              !brigadeCommand.safeParse(cmd).success ||
              cmd.deadline > picked[i]!.deadline,
          )
        ) {
          fail(t.invalid);
          return;
        }
        fail("");
        find("");
        review(list);
      }}
    >
      <p>{t.hint}</p>
      <fieldset disabled={checking || busy}>
        <div className={b.form}>
          <label>
            {l.crew}
            <select
              name="crew"
              required
              defaultValue={
                crews.some((c) => c.enabled && c.id === initial) ? initial : ""
              }
            >
              <option value="">—</option>
              {crews
                .filter((c) => c.enabled)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t.work}
            <select
              value={type}
              onChange={(e) => {
                select(e.target.value);
                setQty({});
                find("");
                fail("");
              }}
            >
              {[...options].map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!checking && (
          <div className={b.bar}>
            <input
              type="search"
              aria-label={t.search}
              placeholder={t.search}
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <button
              type="button"
              onClick={() =>
                setQty({
                  ...Object.fromEntries(
                    visible.map((r) => [r.id, r.remaining]),
                  ),
                  ...qty,
                })
              }
            >
              {t.all} ({visible.length})
            </button>
            <button type="button" onClick={() => setQty({})}>
              {t.clear}
            </button>
          </div>
        )}
        <div className={b.zones}>
          {(checking ? picked : visible).map((r) => (
            <div key={r.id}>
              <label>
                <input
                  type="checkbox"
                  checked={qty[r.id] !== undefined}
                  onChange={(e) => {
                    const next = { ...qty };
                    if (e.target.checked) next[r.id] = r.remaining;
                    else delete next[r.id];
                    setQty(next);
                  }}
                />
                <span>
                  {r.path}
                  <small>
                    {t.available} · {r.remaining} {r.unit} ·{" "}
                    {displayDate(r.deadline)}
                  </small>
                </span>
              </label>
              {qty[r.id] !== undefined && (
                <input
                  aria-label={l.qty + " · " + r.path}
                  inputMode="decimal"
                  maxLength={128}
                  required
                  aria-invalid={
                    !valid(qty[r.id]!.replace(",", "."), r.remaining, r.scale)
                  }
                  value={qty[r.id]}
                  onChange={(e) => setQty({ ...qty, [r.id]: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
        <p role="status">
          {t.zones} · {picked.length} / {group.length}{" "}
          {ok && (
            <>
              {" "}
              · {t.total} ·{" "}
              {sum(picked.map((r) => qty[r.id]!.replace(",", ".")))}{" "}
              {picked[0]!.unit}
            </>
          )}
        </p>
        <div className={b.form}>
          <label>
            {l.segment}
            <input name="segment" required maxLength={180} />
          </label>
          <label>
            {l.deadline}
            <DateField
              name="date"
              required
              max={picked.map((r) => r.deadline).sort()[0]}
            />
          </label>
          <label>
            {l.description}
            <input name="description" required maxLength={2000} />
          </label>
          <label>
            {l.need}
            <input name="need" maxLength={2000} />
          </label>
        </div>
      </fieldset>
      {checking && (
        <p role="status">
          {l.saved} · {completed} / {commands.length} ·{" "}
          {picked[completed]?.path}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className={b.bar}>
        {checking && !busy && !completed && !error && (
          <button type="button" onClick={() => review([])}>
            {t.edit}
          </button>
        )}
        {error && checking && (
          <button type="button" onClick={() => done(completed)}>
            {t.refresh}
          </button>
        )}
        {(!checking || !error || error === l.unknown) && (
          <button type="submit" disabled={!ok || busy}>
            {checking ? (error ? t.resume : l.assign) : t.review}
          </button>
        )}
      </div>
    </form>
  );
}
