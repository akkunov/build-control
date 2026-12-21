import { useState } from "react";
import { Button } from "@build-control/ui";
import { floorNumber, initialCellLimit } from "@build-control/contracts/access";
import type { FormProps, NodeRow, Project } from "./projects";
import s from "./projects.module.css";
type Props = Pick<FormProps, "l" | "send"> & {
  language: "ru" | "ky";
  project: Project;
  nodes: NodeRow[];
};
type Mode = "copyBlock" | "batchAdd" | "editProject" | "board";
type Level = NodeRow["level"];
export function compare(a: NodeRow, b: NodeRow) {
  if (/^-?\d+$/.test(a.label) && /^-?\d+$/.test(b.label))
    return Number(a.label) - Number(b.label);
  return a.label.localeCompare(b.label, undefined, { numeric: true });
}
export function Operations(
  props: Props & {
    matrix: () => void;
  },
) {
  const { l, project: p, nodes } = props;
  const [mode, setMode] = useState<Exclude<Mode, "board"> | null>(null);
  const blocks = nodes.filter((n) => n.level === "BLOCK").sort(compare);
  const floors = nodes.filter((n) => n.level === "FLOOR").sort(compare);
  const zones = nodes.filter((n) => n.level === "ZONE");
  const counts = new Map<string, number>();
  for (const z of zones)
    if (z.parentId) counts.set(z.parentId, (counts.get(z.parentId) ?? 0) + 1);
  const levels = { BLOCK: l.block, FLOOR: l.floor, ZONE: l.zone };
  const modes: Mode[] = ["editProject", "copyBlock", "batchAdd", "board"];
  return (
    <section className={s.card}>
      <h2>{l.summary}</h2>
      <div className={s.totals}>
        {(
          [
            ["BLOCK", p.blocks],
            ["FLOOR", p.floors],
            ["ZONE", p.zones],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <small>{levels[k]}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className={s.row}>
        {modes.map((k) => (
          <button
            key={k}
            disabled={k === "copyBlock" && !blocks.length}
            aria-pressed={mode === k}
            onClick={() =>
              k === "board" ? props.matrix() : setMode(k === mode ? null : k)
            }
          >
            {l[k]}
          </button>
        ))}
      </div>
      {mode && (
        <Batch
          key={mode}
          {...props}
          mode={mode}
          blocks={blocks}
          floors={floors}
          counts={counts}
          close={() => setMode(null)}
        />
      )}
    </section>
  );
}
function Batch({
  nodes,
  language,
  l,
  project: p,
  mode,
  blocks,
  floors,
  counts,
  send,
  close,
}: Props & {
  mode: Exclude<Mode, "board">;
  blocks: NodeRow[];
  floors: NodeRow[];
  counts: Map<string, number>;
  close: () => void;
}) {
  const [name, setName] = useState(p.name),
    [address, setAddress] = useState(p.address ?? ""),
    [reason, setReason] = useState("");
  const [level, setLevel] = useState<Level>("BLOCK"),
    [parent, choose] = useState(""),
    [list, setList] = useState(""),
    [review, preview] = useState(false);
  const [prefix, setPrefix] = useState(""),
    [amount, setAmount] = useState("2"),
    [start, setStart] = useState("1"),
    [skip, setSkip] = useState(true);
  const editing = mode === "editProject",
    copy = mode === "copyBlock";
  const [picked, pick] = useState<string[]>([]);
  const ru = language === "ru",
    all = ru ? "Выбрать все" : "Баарын тандоо",
    clear = ru ? "Снять выбор" : "Тандоону тазалоо",
    skipped = ru ? "Уже существуют" : "Мурда түзүлгөн",
    duplicate = ru
      ? "Повторяются названия зон"
      : "Аймактардын аттары кайталанууда";
  const multi = level === "ZONE";
  const selected = floors.filter((x) => picked.includes(x.id));
  const parents = level === "ZONE" ? floors : blocks;
  const needsParent = copy || level !== "BLOCK";
  const names = new Map(blocks.map((b) => [b.id, b.label]));
  const labels = list
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean);
  const normalize = (x: string) => x.trim().normalize().toLowerCase();
  const repeated =
    multi && new Set(labels.map(normalize)).size !== labels.length;
  const existing = new Set(
    nodes
      .filter((x) => x.level === "ZONE")
      .map((x) => x.parentId + "/" + normalize(x.label)),
  );
  const over = multi && selected.length * labels.length > initialCellLimit;
  const groups = over
    ? []
    : selected.map((x) => ({
        floor: x,
        add: labels.filter(
          (label) => !existing.has(x.id + "/" + normalize(label)),
        ),
      }));
  const source = copy ? floors.filter((f) => f.parentId === parent) : [];
  const n = labels.length;
  const b = level === "BLOCK" ? n : 0,
    f = level === "FLOOR" ? n : source.length * n,
    z =
      level === "ZONE"
        ? groups.reduce((sum, g) => sum + g.add.length, 0)
        : source.reduce((sum, x) => sum + (counts.get(x.id) ?? 0), 0) * n;
  const key = {
    projectId: p.id,
    expectedVersion: p.version,
    ...(reason.trim() ? { reason: reason.trim() } : {}),
  };
  const valid = editing
    ? !!name.trim() &&
      (name.trim() !== p.name || address.trim() !== (p.address ?? ""))
    : n > 0 &&
      (multi ? z > 0 && !repeated : !needsParent || !!parent) &&
      b + f + z <= initialCellLimit;
  const count = Number(amount),
    first = Number(start.replace("−", "-"));
  const generate =
    Number.isInteger(count) &&
    count > 0 &&
    count <= initialCellLimit &&
    !!start.trim() &&
    Number.isSafeInteger(first) &&
    Number.isSafeInteger(first + count);
  const parentLabel = (r: NodeRow) =>
    r.parentId ? names.get(r.parentId) + " / " + r.label : r.label;
  return (
    <form
      className={s.operation}
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        if (!review) {
          preview(true);
          return;
        }
        if (editing)
          send({
            ...key,
            kind: "EDIT_PROJECT",
            name: name.trim(),
            address: address.trim() || null,
          });
        else if (copy)
          send({ ...key, kind: "COPY_BLOCK", blockId: parent, labels });
        else if (multi) {
          const commands = groups
            .filter((g) => g.add.length)
            .map((g) => ({
              ...key,
              kind: "ADD_BATCH" as const,
              level: "ZONE" as const,
              parentId: g.floor.id,
              labels: g.add,
            }));
          if (commands[0]) send(commands[0], commands.slice(1));
        } else
          send({
            ...key,
            kind: "ADD_BATCH",
            level,
            parentId: parent || null,
            labels,
          });
      }}
    >
      <h3>{l[mode]}</h3>
      {copy && <p>{l.copyHelp}</p>}
      {review ? (
        <>
          {editing ? (
            <>
              <p>
                {l.name} · {p.name} → {name}
              </p>
              <p>
                {l.address} · {p.address || "—"} → {address || "—"}
              </p>
            </>
          ) : (
            <>
              {multi && (
                <div className={s.mapping}>
                  {groups.map((g) => (
                    <p key={g.floor.id}>
                      {parentLabel(g.floor)} · +{g.add.length} · {skipped}{" "}
                      {n - g.add.length}
                    </p>
                  ))}
                </div>
              )}
              {needsParent && !multi && (
                <p>
                  {copy ? l.chooseBlock : l.parentNode} ·{" "}
                  {parentLabel(parents.find((r) => r.id === parent)!)}
                </p>
              )}
              <div className={s.mapping}>{labels.join(", ")}</div>
              <p>
                {l.block} · {b} / {l.floor} · {f} / {l.zone} · {z}
              </p>
            </>
          )}
          {reason.trim() && (
            <p>
              {l.reason} · {reason}
            </p>
          )}
        </>
      ) : (
        <>
          {editing ? (
            <div className={s.pair}>
              <label>
                {l.name}
                <input
                  value={name}
                  required
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                {l.address}
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </label>
            </div>
          ) : (
            <>
              <div className={s.row}>
                {!copy &&
                  (["BLOCK", "FLOOR", "ZONE"] as const).map((k) => (
                    <button
                      type="button"
                      key={k}
                      aria-pressed={k === level}
                      onClick={() => {
                        setLevel(k);
                        pick([]);
                        choose("");
                        setList("");
                      }}
                    >
                      {{ BLOCK: l.block, FLOOR: l.floor, ZONE: l.zone }[k]}
                    </button>
                  ))}
              </div>
              {multi && (
                <fieldset data-zone-floors="">
                  <legend>
                    {l.floors} · {picked.length} / {floors.length}
                  </legend>
                  <div className={s.row}>
                    <button
                      type="button"
                      onClick={() => pick(floors.map((x) => x.id))}
                    >
                      {all}
                    </button>
                    <button type="button" onClick={() => pick([])}>
                      {clear}
                    </button>
                  </div>
                  <div className={s.floorPicker}>
                    {blocks.map((block) => {
                      const items = floors.filter(
                        (x) => x.parentId === block.id,
                      );
                      if (!items.length) return null;
                      const checked = items.every((x) => picked.includes(x.id));
                      return (
                        <div key={block.id}>
                          <button
                            type="button"
                            aria-pressed={checked}
                            onClick={() =>
                              pick(
                                checked
                                  ? picked.filter(
                                      (id) => !items.some((x) => x.id === id),
                                    )
                                  : [
                                      ...new Set([
                                        ...picked,
                                        ...items.map((x) => x.id),
                                      ]),
                                    ],
                              )
                            }
                          >
                            {l.block} {block.label}
                          </button>
                          {items.map((x) => (
                            <label key={x.id}>
                              <input
                                type="checkbox"
                                checked={picked.includes(x.id)}
                                aria-label={parentLabel(x)}
                                onChange={(e) =>
                                  pick(
                                    e.target.checked
                                      ? [...picked, x.id]
                                      : picked.filter((id) => id !== x.id),
                                  )
                                }
                              />
                              {l.floor} {x.label}
                            </label>
                          ))}
                        </div>
                      );
                    })}
                    {!floors.length && l.noNodes}
                  </div>
                </fieldset>
              )}
              {needsParent && !multi && (
                <label>
                  {copy ? l.chooseBlock : l.parentNode}
                  <select
                    required
                    value={parent}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">—</option>
                    {parents.map((r) => (
                      <option key={r.id} value={r.id}>
                        {parentLabel(r)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className={s.filters}>
                <label>
                  {l.prefix}
                  <input
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                  />
                </label>
                <label>
                  {l.startAt}
                  <input
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                <label>
                  {l.amount}
                  <input
                    type="number"
                    min={1}
                    max={initialCellLimit}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </label>
              </div>
              {level === "FLOOR" && (
                <div className={s.numbering}>
                  <label>
                    <input
                      type="checkbox"
                      checked={skip}
                      onChange={(e) => setSkip(e.target.checked)}
                    />
                    {l.skip}
                  </label>
                </div>
              )}
              <div className={s.row}>
                <button
                  type="button"
                  disabled={!generate}
                  onClick={() =>
                    setList(
                      Array.from(
                        { length: count },
                        (_, i) =>
                          prefix +
                          floorNumber(first, i, level === "FLOOR" && skip),
                      ).join("\n"),
                    )
                  }
                >
                  {l.generate}
                </button>
              </div>
              <label>
                {l.list}
                <textarea
                  rows={5}
                  required
                  value={list}
                  onChange={(e) => setList(e.target.value)}
                />
              </label>
              {multi && !over && !repeated && (
                <p role="status">
                  {l.zone} · +{z} · {skipped} {n * selected.length - z}
                </p>
              )}
              {repeated && <p role="alert">{duplicate}</p>}
              {(over || b + f + z > initialCellLimit) && (
                <p role="alert">{l.limitBatch}</p>
              )}
            </>
          )}
          <label>
            {l.why}
            <input value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        </>
      )}
      <div className={s.row}>
        <button
          type="button"
          onClick={() => (review ? preview(false) : close())}
        >
          {review ? l.edit : l.cancel}
        </button>
        <Button type="submit" disabled={!valid}>
          {review ? (editing ? l.saveInfo : l.accept) : l.review}
        </Button>
      </div>
    </form>
  );
}
