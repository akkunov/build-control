import { useState } from "react";
import { Button } from "@build-control/ui";
import { floorNumber, initialCellLimit } from "@build-control/contracts/access";
import type { FormProps, NodeRow, Project } from "./projects";
import s from "./projects.module.css";
type Props = Pick<FormProps, "l" | "send"> & {
  project: Project;
  nodes: NodeRow[];
};
type Mode = "copyBlock" | "batchAdd" | "editProject" | "board";
type Level = NodeRow["level"];
function compare(a: NodeRow, b: NodeRow) {
  if (/^-?\d+$/.test(a.label) && /^-?\d+$/.test(b.label))
    return Number(a.label) - Number(b.label);
  return a.label.localeCompare(b.label, undefined, { numeric: true });
}
export function Operations(
  props: Props & {
    language: "ru" | "ky";
    matrix: boolean;
    selected: string | undefined;
    reveal: (f: NodeRow) => void;
  },
) {
  const { l, project: p, nodes } = props;
  const [mode, setMode] = useState<Mode | null>(props.matrix ? "board" : null);
  const blocks = nodes.filter((n) => n.level === "BLOCK").sort(compare);
  const floors = nodes.filter((n) => n.level === "FLOOR").sort(compare);
  const zones = nodes.filter((n) => n.level === "ZONE");
  const counts = new Map<string, number>();
  for (const z of zones)
    if (z.parentId) counts.set(z.parentId, (counts.get(z.parentId) ?? 0) + 1);
  const levels = { BLOCK: l.block, FLOOR: l.floor, ZONE: l.zone };
  const modes: Mode[] = ["editProject", "copyBlock", "batchAdd", "board"];
  const [compact, density] = useState(false);
  const [search, find] = useState("");
  const copy = {
    ky: {
      normal: "Кадимки",
      compactLabel: "Чакан",
      legend: "Сан зоналардын санын көрсөтөт. Сызыкча — кабат жок.",
    },
    ru: {
      normal: "Обычный",
      compactLabel: "Компактный",
      legend:
        "Число в ячейке — количество зон. Прочерк означает, что в блоке нет такого этажа.",
    },
  }[props.language];
  const visible =
    mode === "board"
      ? blocks.filter((x) =>
          x.label.toLowerCase().includes(search.trim().toLowerCase()),
        )
      : [];
  const labels = [...new Set(floors.map((f) => f.label))].reverse();
  const cells = new Map(floors.map((f) => [f.parentId + "/" + f.label, f]));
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
            onClick={() => setMode(k === mode ? null : k)}
          >
            {l[k]}
          </button>
        ))}
      </div>
      {mode === "board" ? (
        <>
          <h3>{l.board}</h3>
          <p>{l.boardHint}</p>
          <div className={s.row}>
            <label>
              {l.block}
              <input
                type="search"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
            </label>
            <button aria-pressed={!compact} onClick={() => density(false)}>
              {copy.normal} · 100%
            </button>
            <button aria-pressed={compact} onClick={() => density(true)}>
              {copy.compactLabel}
            </button>
            <button
              onClick={() => {
                find("");
                density(false);
              }}
            >
              {l.reset}
            </button>
          </div>
          {!visible.length || !labels.length ? (
            <p>{l.noNodes}</p>
          ) : (
            <div
              className={s.matrix}
              data-compact={compact}
              role="region"
              aria-label={l.board}
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">{l.floor}</th>
                    {visible.map((x) => (
                      <th scope="col" key={x.id}>
                        {l.block} {x.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {labels.map((label) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {visible.map((x) => {
                        const f = cells.get(x.id + "/" + label);
                        const count = f ? (counts.get(f.id) ?? 0) : 0;
                        return (
                          <td key={x.id}>
                            {f ? (
                              <button
                                data-floor={f.id}
                                data-filled={count > 0}
                                aria-pressed={props.selected === f.id}
                                aria-label={[
                                  l.block,
                                  x.label,
                                  l.floor,
                                  label,
                                  l.zone,
                                  count,
                                ].join(" ")}
                                onClick={() => props.reveal(f)}
                              >
                                <strong>{count}</strong>
                                <span>{l.zone}</span>
                              </button>
                            ) : (
                              "—"
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p>
            <small>{copy.legend}</small>
          </p>
        </>
      ) : (
        mode && (
          <Batch
            key={mode}
            {...props}
            mode={mode}
            blocks={blocks}
            floors={floors}
            counts={counts}
            close={() => setMode(null)}
          />
        )
      )}
    </section>
  );
}
function Batch({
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
  const parents = level === "ZONE" ? floors : blocks;
  const needsParent = copy || level !== "BLOCK";
  const names = new Map(blocks.map((b) => [b.id, b.label]));
  const labels = list
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean);
  const source = copy ? floors.filter((f) => f.parentId === parent) : [];
  const n = labels.length;
  const b = level === "BLOCK" ? n : 0,
    f = level === "FLOOR" ? n : source.length * n,
    z =
      level === "ZONE"
        ? n
        : source.reduce((sum, x) => sum + (counts.get(x.id) ?? 0), 0) * n;
  const key = {
    projectId: p.id,
    expectedVersion: p.version,
    ...(reason.trim() ? { reason: reason.trim() } : {}),
  };
  const valid = editing
    ? !!name.trim() &&
      (name.trim() !== p.name || address.trim() !== (p.address ?? ""))
    : n > 0 && (!needsParent || !!parent) && b + f + z <= initialCellLimit;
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
        else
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
              {needsParent && (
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
                        choose("");
                        setList("");
                      }}
                    >
                      {{ BLOCK: l.block, FLOOR: l.floor, ZONE: l.zone }[k]}
                    </button>
                  ))}
              </div>
              {needsParent && (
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
              {b + f + z > initialCellLimit && (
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
