import { useState } from "react";
import { Button } from "@build-control/ui";
import { initialCellLimit } from "@build-control/contracts/access";
import type { FormProps, Project, NodeRow } from "./projects";
import s from "./projects.module.css";
export function Create({ l, people, send, back, director }: FormProps) {
  const [name, setName] = useState(""),
    [address, setAddress] = useState(""),
    [person, choose] = useState(""),
    [blocks, setBlocks] = useState("1"),
    [floors, setFloors] = useState("1"),
    [review, setReview] = useState(false),
    [error, invalid] = useState(false);
  const b = Number(blocks),
    f = Number(floors);
  const valid =
    Number.isSafeInteger(b) &&
    Number.isSafeInteger(f) &&
    b > 0 &&
    f > 0 &&
    b * f <= initialCellLimit;
  const preview = (
    <section>
      <h2>{l.preview}</h2>
      <small>{l.cells}</small>
      <strong className={s.count}>{valid ? b * f : "—"}</strong>
      {valid && (
        <>
          <table>
            <thead>
              <tr>
                <th>{l.floor}</th>
                {Array.from({ length: Math.min(b, 3) }, (_, i) => (
                  <th key={i}>
                    {l.block} {i + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from(
                { length: Math.min(f, 3) },
                (_, i) => Math.min(f, 3) - i,
              ).map((n) => (
                <tr key={n}>
                  <th>{n}</th>
                  {Array.from({ length: Math.min(b, 3) }, (_, i) => (
                    <td key={i}>{String(n).padStart(2, "0")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <small>{l.grid}</small>
        </>
      )}
    </section>
  );
  return (
    <div className={s.columns}>
      <form
        className={s.card}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid || !name.trim()) {
            invalid(true);
            return;
          }
          invalid(false);
          if (!review) setReview(true);
          else
            send({
              kind: "CREATE",
              name: name.trim(),
              address: address.trim() || null,
              foremanId: person || null,
              layout: { blocks: b, floors: f },
            });
        }}
      >
        <strong className={s.step}>{review ? l.check : l.step}</strong>
        <h2>{l.info}</h2>
        {error && <p role="alert">{l.invalid}</p>}
        {review ? (
          <>
            <h3>{name}</h3>
            <p>{address}</p>
            <p>
              {l.responsible} ·{" "}
              {people.find((p) => p.id === person)?.label ?? director}
            </p>
            <p>
              {l.cells} · {b} × {f}
            </p>
          </>
        ) : (
          <>
            <label>
              {l.name} *
              <input
                required
                aria-invalid={error && !name.trim()}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  invalid(false);
                }}
              />
            </label>
            <label>
              {l.address}
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>
            <label>
              {l.engineer}
              <select value={person} onChange={(e) => choose(e.target.value)}>
                <option value="">{director}</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <h2 className={s.line}>{l.structure}</h2>
            <div className={s.pair}>
              <label>
                {l.blocks} *
                <input
                  type="number"
                  required
                  min="1"
                  value={blocks}
                  onChange={(e) => setBlocks(e.target.value)}
                />
              </label>
              <label>
                {l.floors} *
                <input
                  type="number"
                  required
                  min="1"
                  value={floors}
                  onChange={(e) => setFloors(e.target.value)}
                />
              </label>
            </div>
            <small>{l.hint}</small>
          </>
        )}
        <div className={s.inlinePreview}>{preview}</div>
        <div className={s.row}>
          <button
            type="button"
            onClick={() => (review ? setReview(false) : back())}
          >
            {review ? l.edit : l.cancel}
          </button>
          <Button type="submit">{review ? l.save : l.review}</Button>
        </div>
      </form>
      <div className={s.sidePreview}>{preview}</div>
    </div>
  );
}
type Level = NodeRow["level"];
type Action =
  | { kind: "ADD_NODE"; level: Level; parentId: string | null }
  | { kind: "RENAME_NODE" | "REMOVE_NODE"; level: Level; nodeId: string };
export function Detail({
  l,
  people,
  send,
  back,
  project: p,
  nodes,
  director,
}: FormProps & { project: Project; nodes: NodeRow[] }) {
  const [person, choose] = useState(""),
    [action, edit] = useState<Action | null>(null),
    [label, setLabel] = useState("");
  const key = { projectId: p.id, expectedVersion: p.version };
  const names = { BLOCK: l.block, FLOOR: l.floor, ZONE: l.zone };
  const children = new Map<string | null, NodeRow[]>();
  for (const n of nodes) {
    const list = children.get(n.parentId) ?? [];
    list.push(n);
    children.set(n.parentId, list);
  }
  function tree(id: string | null, level: Level) {
    return (
      <div className={s.branch}>
        {children
          .get(id)
          ?.sort((a, b) =>
            a.label.localeCompare(b.label, undefined, { numeric: true }),
          )
          .map((n) => (
            <details key={n.id}>
              <summary>
                {names[n.level]} · {n.label}
              </summary>
              <div className={s.row}>
                <button
                  onClick={() => {
                    edit({ kind: "RENAME_NODE", level, nodeId: n.id });
                    setLabel(n.label);
                  }}
                >
                  {l.rename}
                </button>
                <button
                  onClick={() => {
                    edit({ kind: "REMOVE_NODE", level, nodeId: n.id });
                    setLabel(n.label);
                  }}
                >
                  {l.remove}
                </button>
              </div>
              {level !== "ZONE" &&
                tree(n.id, level === "BLOCK" ? "FLOOR" : "ZONE")}
            </details>
          ))}
        <button
          onClick={() => {
            edit({ kind: "ADD_NODE", level, parentId: id });
            setLabel("");
          }}
        >
          + {names[level]}
        </button>
      </div>
    );
  }
  return (
    <>
      <div className={s.row}>
        <button onClick={back}>{l.back}</button>
        {p.status === "DRAFT" ? (
          <Button onClick={() => send({ ...key, kind: "ACTIVATE" })}>
            {l.activate}
          </Button>
        ) : (
          <span className={s.badge}>{l.active}</span>
        )}
      </div>
      <div className={s.columns}>
        <section className={s.card}>
          <h2>{l.structure}</h2>
          {action ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (action.kind === "REMOVE_NODE")
                  send({ ...key, ...action, kind: "REMOVE_NODE" });
                else if (label.trim())
                  send(
                    action.kind === "ADD_NODE"
                      ? { ...key, ...action, label }
                      : { ...key, ...action, kind: "RENAME_NODE", label },
                  );
              }}
            >
              <h3>
                {names[action.level]} ·{" "}
                {action.kind === "REMOVE_NODE"
                  ? label
                  : action.kind === "ADD_NODE"
                    ? l.add
                    : l.rename}
              </h3>
              {action.kind !== "REMOVE_NODE" && (
                <label>
                  {l.label}
                  <input
                    required
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                  />
                </label>
              )}
              <div className={s.row}>
                <button type="button" onClick={() => edit(null)}>
                  {l.cancel}
                </button>
                <Button type="submit">
                  {action.kind === "REMOVE_NODE"
                    ? l.confirm
                    : action.kind === "ADD_NODE"
                      ? l.add
                      : l.rename}
                </Button>
              </div>
            </form>
          ) : (
            tree(null, "BLOCK")
          )}
        </section>
        <section className={s.card}>
          <h2>{l.responsible}</h2>
          <p>
            {p.foremanId
              ? (people.find((m) => m.id === p.foremanId)?.label ?? l.unknown)
              : director}
          </p>
          <label>
            {l.choose}
            <select value={person} onChange={(e) => choose(e.target.value)}>
              <option value="">—</option>
              {people
                .filter((m) => m.id !== p.foremanId)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
            </select>
          </label>
          <Button
            disabled={!person}
            onClick={() =>
              send({ ...key, kind: "ASSIGN_FOREMAN", foremanId: person })
            }
          >
            {p.foremanId ? l.replace : l.assign}
          </Button>
        </section>
      </div>
    </>
  );
}
