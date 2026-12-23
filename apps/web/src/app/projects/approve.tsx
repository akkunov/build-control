import { DateField } from "../date-field";
import { useEffect, useRef, useState } from "react";
import { planCommand } from "@build-control/contracts/access";
import { access } from "../login/auth-request";
import type { NodeRow } from "./projects";
import type { fetchPage, planLabels } from "./plans";
import s from "./projects.module.css";
type Command = Extract<
  Parameters<typeof access.writePlan>[0],
  { kind: "APPROVE" }
>;
const words = {
  ru: {
    zones: "Зоны",
    all: "Выбрать все найденные",
    clear: "Снять выбор",
    search: "Поиск по блоку, этажу или зоне",
    each: "Объём на каждую зону",
    total: "Итого",
    block: "Блок",
    floor: "Этаж",
    excluded: "Уже в плане",
    selected: "Выбрано",
    resume: "Продолжить",
    stop: "Вернуться к плану",
    hint: "Для каждой выбранной зоны создаётся отдельная строка плана с одинаковым объёмом.",
  },
  ky: {
    zones: "Аймактар",
    all: "Табылгандардын баарын тандоо",
    clear: "Тандоону тазалоо",
    search: "Блок, кабат же аймак боюнча издөө",
    each: "Ар бир аймактын көлөмү",
    total: "Жалпы",
    block: "Блок",
    floor: "Кабат",
    excluded: "Планда бар",
    selected: "Тандалды",
    resume: "Улантуу",
    stop: "Планга кайтуу",
    hint: "Ар бир тандалган аймак үчүн бирдей көлөмдө өзүнчө план сабы түзүлөт.",
  },
};
function total(value: string, count: number) {
  const precision = value.split(".")[1]?.length ?? 0;
  const digits = (BigInt(value.replace(".", "")) * BigInt(count))
    .toString()
    .padStart(precision + 1, "0");
  return precision
    ? digits.slice(0, -precision) + "." + digits.slice(-precision)
    : digits;
}
export function Approve({
  tenantId,
  projectId,
  nodes,
  page,
  language,
  l,
  close,
  refresh,
  lock,
}: {
  tenantId: string;
  projectId: string;
  nodes: NodeRow[];
  page: Awaited<ReturnType<typeof fetchPage>>;
  language: keyof typeof words;
  l: typeof planLabels.ru;
  close: () => void;
  refresh: () => void;
  lock: (busy: boolean) => void;
}) {
  const t = words[language],
    works = page.works.filter((w) => w.active);
  const [work, choose] = useState(works[0]?.id ?? ""),
    [search, find] = useState(""),
    [picked, pick] = useState(new Set<string>()),
    [commands, review] = useState<Command[]>([]),
    [error, fail] = useState(""),
    [done, progress] = useState(0);
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  const unit = page.units.find(
    (u) => u.id === works.find((w) => w.id === work)?.unitId,
  );
  const existing = new Set(
    page.lines
      .filter((line) => line.workTypeId === work)
      .map((line) => line.zoneId),
  );
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const zones = nodes
    .filter((z) => z.level === "ZONE" && !existing.has(z.id))
    .map((z) => {
      const f = byId.get(z.parentId ?? ""),
        b = byId.get(f?.parentId ?? "");
      return {
        id: z.id,
        name: z.label,
        group: t.block + " " + b?.label + " · " + t.floor + " " + f?.label,
        floor: z.parentId ?? "",
      };
    })
    .sort(
      (a, b) =>
        a.group.localeCompare(b.group, undefined, { numeric: true }) ||
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
  const selected = zones.filter((z) => picked.has(z.id));
  const checking = commands.length > 0;
  const visible = checking
    ? selected
    : zones.filter((z) =>
        (z.group + " " + z.name)
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      );
  const groups = new Map<string, typeof zones>();
  for (const row of visible) {
    const list = groups.get(row.floor) ?? [];
    list.push(row);
    groups.set(row.floor, list);
  }
  function toggle(list: typeof zones, on: boolean) {
    const next = new Set(picked);
    for (const z of list) {
      if (on) next.add(z.id);
      else next.delete(z.id);
    }
    pick(next);
  }
  async function save() {
    if (ref.current) return;
    const ac = new AbortController();
    ref.current = ac;
    lock(true);
    fail("");
    try {
      for (let i = done; i < commands.length; i++) {
        const result = await access.writePlan(commands[i]!, ac.signal);
        if (ac.signal.aborted) return;
        if (!result.ok) {
          fail(
            [401, 403, 404].includes(result.status)
              ? l.denied
              : result.status === 409
                ? l.conflict
                : result.status >= 500
                  ? l.unknown
                  : l.invalid,
          );
          return;
        }
        progress(i + 1);
      }
      refresh();
    } catch {
      if (!ac.signal.aborted) fail(l.unknown);
    } finally {
      ref.current = null;
      if (!ac.signal.aborted) lock(false);
    }
  }
  return (
    <form
      data-plan-batch=""
      onSubmit={(e) => {
        e.preventDefault();
        if (checking) {
          void save();
          return;
        }
        const form = new FormData(e.currentTarget);
        const quantity = String(form.get("qty")).trim().replace(",", ".");
        const list = selected.map((z) => ({
          kind: "APPROVE" as const,
          tenantId,
          projectId,
          zoneId: z.id,
          workTypeId: work,
          quantity,
          deadline: String(form.get("date")),
          note: String(form.get("note")).trim() || null,
          commandKey: crypto.randomUUID(),
        }));
        if (
          !list.length ||
          !unit ||
          !/[1-9]/.test(quantity) ||
          (quantity.split(".")[1]?.length ?? 0) > unit.scale ||
          list.some((c) => !planCommand.safeParse(c).success)
        ) {
          fail(l.invalid);
          return;
        }
        fail("");
        review(list);
      }}
    >
      <fieldset disabled={checking}>
        <label>
          {l.work}
          <select
            name="work"
            value={work}
            onChange={(e) => {
              choose(e.target.value);
              pick(new Set());
              find("");
              fail("");
            }}
          >
            {works.map((w) => (
              <option key={w.id} value={w.id}>
                {language === "ky" ? (w.labelKy ?? w.label) : w.label} ·{" "}
                {page.units.find((u) => u.id === w.unitId)?.symbol}
              </option>
            ))}
          </select>
        </label>
        <h3>
          {t.zones} · {t.selected} {picked.size} / {zones.length} · {t.excluded}{" "}
          {existing.size}
        </h3>
        {!checking && (
          <>
            <input
              type="search"
              placeholder={t.search}
              aria-label={t.search}
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <div className={s.row}>
              <button
                type="button"
                disabled={!visible.length}
                onClick={() => toggle(visible, true)}
              >
                {t.all} ({visible.length})
              </button>
              <button type="button" onClick={() => pick(new Set())}>
                {t.clear}
              </button>
            </div>
          </>
        )}
        <div className={s.floorPicker}>
          {!visible.length && l.none}
          {[...groups].map(([floor, list]) => {
            const checked = list.every((z) => picked.has(z.id));
            return (
              <div key={floor}>
                <button
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggle(list, !checked)}
                >
                  {list[0]!.group}
                </button>
                {list.map((z) => (
                  <label key={z.id}>
                    <input
                      aria-label={z.group + " · " + z.name}
                      type="checkbox"
                      checked={picked.has(z.id)}
                      onChange={(e) => toggle([z], e.target.checked)}
                    />
                    {z.name}
                  </label>
                ))}
              </div>
            );
          })}
        </div>
        <p>{t.hint}</p>
        <div className={s.pair}>
          <label>
            {t.each} · {unit?.symbol}
            <input name="qty" inputMode="decimal" maxLength={128} required />
          </label>
          <label>
            {l.date}
            <DateField name="date" required />
          </label>
        </div>
        <label>
          {l.note}
          <input name="note" maxLength={1000} />
        </label>
      </fieldset>
      {commands[0] && (
        <p role="status">
          {t.total} · {commands.length} × {commands[0].quantity} ={" "}
          {total(commands[0].quantity, commands.length)} {unit?.symbol} ·{" "}
          {l.saved} {done} / {commands.length}
        </p>
      )}
      {error && (
        <p role="alert">
          {error} {checking && selected[done]?.group}{" "}
          {checking && selected[done]?.name}
        </p>
      )}
      <div className={s.row}>
        {checking && error ? (
          <button type="button" onClick={refresh}>
            {t.stop}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => (checking ? review([]) : close())}
          >
            {l.back}
          </button>
        )}
        {(!checking || !error || error === l.unknown) && (
          <button type="submit" disabled={!picked.size}>
            {checking ? (error ? t.resume : l.approve) : l.review}
          </button>
        )}
      </div>
    </form>
  );
}
