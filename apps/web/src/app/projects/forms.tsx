import { Operations } from "./operations";
import { useId, useState } from "react";
import { Button } from "@build-control/ui";
import {
  initialCellLimit,
  floorNumber,
  floorChanges,
} from "@build-control/contracts/access";
import type { FormProps, Project, NodeRow } from "./projects";
import s from "./projects.module.css";
function useNumbering(l: FormProps["l"]) {
  const [first, setFirst] = useState("1"),
    [skipZero, setSkip] = useState(true);
  const start = Number(first.replace("−", "-"));
  const valid =
    first.trim() !== "" &&
    Number.isInteger(start) &&
    start >= -2147483648 &&
    start <= 2147483647;
  const controls = (
    <div className={s.numbering}>
      <label>
        {l.first}
        <input
          type="text"
          value={first}
          onChange={(e) => setFirst(e.target.value)}
          aria-invalid={!valid}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={skipZero}
          onChange={(e) => setSkip(e.target.checked)}
        />
        {l.skip}
      </label>
      {!valid && <p role="alert">{l.range}</p>}
    </div>
  );
  return { controls, start, skipZero, valid };
}
function Dimension({
  label,
  value,
  change,
  max,
}: {
  label: string;
  value: string;
  change: (next: string) => void;
  max: number;
}) {
  const id = useId();
  const n = Number(value);
  function shift(step: number) {
    change(String(Math.max(1, Math.min(max, Math.trunc(n || 0) + step))));
  }
  return (
    <div>
      <label htmlFor={id}>{label} *</label>
      <div className={s.dimension}>
        <button
          type="button"
          aria-label={"− " + label}
          disabled={n <= 1}
          onClick={() => shift(-1)}
        >
          −
        </button>
        <input
          id={id}
          type="number"
          required
          min="1"
          value={value}
          onChange={(e) => change(e.target.value)}
        />
        <button
          type="button"
          aria-label={"+ " + label}
          disabled={n >= max}
          onClick={() => shift(1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
export function Create({ l, people, send, back, director }: FormProps) {
  const [name, setName] = useState(""),
    [address, setAddress] = useState(""),
    [person, choose] = useState(""),
    [blocks, setBlocks] = useState("1"),
    [floors, setFloors] = useState("1"),
    [review, setReview] = useState(false),
    [error, invalid] = useState(false);
  const numbers = useNumbering(l);
  const b = Number(blocks),
    f = Number(floors);
  const valid =
    numbers.valid &&
    Number.isSafeInteger(b) &&
    Number.isSafeInteger(f) &&
    b > 0 &&
    f > 0 &&
    b * f <= initialCellLimit;
  const preview = (
    <section>
      <h2>{l.preview}</h2>
      <small>{l.cells}</small>
      <strong aria-live="polite" className={s.count}>
        {valid ? b * f : "—"}
      </strong>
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
              {Array.from({ length: Math.min(f, 3) }, (_, i) =>
                floorNumber(
                  numbers.start,
                  Math.min(f, 3) - i - 1,
                  numbers.skipZero,
                ),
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
    <div className={s.columns} data-create="">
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
              layout: {
                blocks: b,
                floors: f,
                numbering: { start: numbers.start, skipZero: numbers.skipZero },
              },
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
              <Dimension
                label={l.blocks}
                value={blocks}
                change={setBlocks}
                max={Math.floor(initialCellLimit / Math.max(1, f))}
              />
              <Dimension
                label={l.floors}
                value={floors}
                change={setFloors}
                max={Math.floor(initialCellLimit / Math.max(1, b))}
              />
            </div>
            {numbers.controls}
            <small>
              {l.numberHint} {l.hint}
            </small>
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
  const [bulk, setBulk] = useState<NodeRow | null>(null);
  const numbers = useNumbering(l);
  const changes =
    bulk && numbers.valid
      ? floorChanges(
          nodes.filter((n) => n.level === "FLOOR" && n.parentId === bulk.id),
          numbers.start,
          numbers.skipZero,
        )
      : [];
  const [reason, setReason] = useState(""),
    [assignmentReason, setAssignmentReason] = useState("");
  const key = { projectId: p.id, expectedVersion: p.version };
  const structureKey = {
    ...key,
    ...(reason.trim() ? { reason: reason.trim() } : {}),
  };
  const why = (
    <label>
      {l.why}
      <input value={reason} onChange={(e) => setReason(e.target.value)} />
    </label>
  );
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
            level === "FLOOR" &&
            /^[+-]?\d+$/.test(a.label) &&
            /^[+-]?\d+$/.test(b.label)
              ? Number(a.label) - Number(b.label)
              : a.label.localeCompare(b.label, undefined, { numeric: true }),
          )
          .map((n) => (
            <details id={"node-" + n.id} data-level={n.level} key={n.id}>
              <summary>
                {names[n.level]} · {n.label}
              </summary>
              <div className={s.row}>
                {level === "BLOCK" && children.get(n.id)?.length && (
                  <button onClick={() => setBulk(n)}>{l.bulk}</button>
                )}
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
      {!bulk && !action && (
        <Operations l={l} project={p} nodes={nodes} send={send} />
      )}
      <div className={s.columns} style={{ marginTop: 16 }}>
        <section className={s.card}>
          <h2>{l.structure}</h2>
          {bulk ? (
            <>
              <h3>
                {l.bulk} · {l.block} {bulk.label}
              </h3>
              <p>{l.bulkHint}</p>
              {numbers.controls}
              {changes.length ? (
                <div className={s.mapping}>
                  <table>
                    <thead>
                      <tr>
                        <th>{l.before}</th>
                        <th>{l.after}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {changes.map((c) => (
                        <tr key={c.id}>
                          <td>{c.before}</td>
                          <td>{c.after}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                numbers.valid && <p>{l.unchanged}</p>
              )}
              {why}
              <div className={s.row}>
                <button
                  onClick={() => {
                    setBulk(null);
                    setReason("");
                  }}
                >
                  {l.cancel}
                </button>
                <Button
                  disabled={!changes.length}
                  onClick={() =>
                    send({
                      ...structureKey,
                      kind: "RENUMBER",
                      blockId: bulk.id,
                      start: numbers.start,
                      skipZero: numbers.skipZero,
                    })
                  }
                >
                  {l.apply}
                </Button>
              </div>
            </>
          ) : action ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (action.kind === "REMOVE_NODE")
                  send({ ...structureKey, ...action, kind: "REMOVE_NODE" });
                else if (label.trim())
                  send(
                    action.kind === "ADD_NODE"
                      ? { ...structureKey, ...action, label }
                      : {
                          ...structureKey,
                          ...action,
                          kind: "RENAME_NODE",
                          label,
                        },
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
                    onChange={(e) =>
                      setLabel(
                        action.level === "FLOOR"
                          ? e.target.value.replace(/^−/, "-")
                          : e.target.value,
                      )
                    }
                  />
                </label>
              )}
              {why}
              <div className={s.row}>
                <button
                  type="button"
                  onClick={() => {
                    edit(null);
                    setReason("");
                  }}
                >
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
          <label>
            {l.why}
            <input
              value={assignmentReason}
              onChange={(e) => setAssignmentReason(e.target.value)}
            />
          </label>
          <Button
            disabled={!person}
            onClick={() =>
              send({
                ...key,
                kind: "ASSIGN_FOREMAN",
                foremanId: person,
                ...(assignmentReason.trim()
                  ? { reason: assignmentReason.trim() }
                  : {}),
              })
            }
          >
            {p.foremanId ? l.replace : l.assign}
          </Button>
        </section>
      </div>
    </>
  );
}
