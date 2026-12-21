import { Operations } from "./operations";
import { useEffect, useId, useRef, useState } from "react";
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
          max={max}
          aria-invalid={!Number.isInteger(n) || n < 1 || n > max}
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
export function Create({
  language,
  created,
  open,
  l,
  people,
  send,
  back,
  director,
}: FormProps & {
  language: "ru" | "ky";
  created: boolean;
  open: (board: boolean) => void;
}) {
  const ru = language === "ru";
  const boardLabel = ru ? "Открыть шахматку" : "Шахматканы ачуу";
  const sample = ru ? "Первые блоки и этажи" : "Алгачкы блоктор жана кабаттар";
  const example = ru ? "Например, ЖК Ала-Тоо" : "Мисалы, ЖК Ала-Тоо";
  const city = ru ? "Город, улица" : "Шаар, көчө";
  const check = ru
    ? "Проверьте данные перед созданием объекта."
    : "Объектти түзүүдөн мурда маалыматты текшериңиз.";
  const waiting = ru
    ? "Введите число блоков и этажей"
    : "Блоктордун жана кабаттардын санын киргизиңиз";
  const section = "Б";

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
    b * f <= initialCellLimit &&
    floorNumber(numbers.start, f - 1, numbers.skipZero) <= 2147483647;
  const columns = valid
    ? Array.from(
        { length: Math.min(3, b) },
        (_, i) => section + String(i + 1).padStart(2, "0"),
      )
    : [];
  const floorsShown = valid
    ? Array.from({ length: Math.min(3, f) }, (_, i) =>
        floorNumber(numbers.start, i, numbers.skipZero),
      ).reverse()
    : [];

  const preview = (
    <section>
      <h2>{l.preview}</h2>
      <small>{l.cells}</small>
      <strong aria-live="polite" className={s.count}>
        {valid ? b * f : "—"}
      </strong>
      {valid ? (
        <>
          <small>
            {l.block} · {b} × {l.floor} · {f}
          </small>
          <div className={s.sample} data-sample="">
            <div>
              <span>{l.floor}</span>
              {columns.map((col) => (
                <span key={col}>{col}</span>
              ))}
            </div>
            {floorsShown.map((floor) => (
              <div key={floor}>
                <span>{floor}</span>
                {columns.map((col) => (
                  <span key={col}>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 6v6l4 2" />
                    </svg>
                    {String(floor).padStart(2, "0")}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <small>
            {sample} · {columns.length} × {floorsShown.length}
          </small>
          <small>
            {l.first} · {floorNumber(numbers.start, 0, numbers.skipZero)} →{" "}
            {floorNumber(numbers.start, f - 1, numbers.skipZero)}
          </small>
        </>
      ) : (
        <small>{waiting}</small>
      )}
      <small className={s.line}>
        {l.numberHint} {l.hint}
      </small>
    </section>
  );
  return (
    <div className={s.columns} data-create="">
      {created ? (
        <section className={s.card}>
          <strong className={s.step}>{l.check}</strong>
          <p role="status" className={s.success}>
            {l.saved}
          </p>
          <h2>{name}</h2>
          <small>
            {address} · {b} × {f}
          </small>
          <div className={s.inlinePreview}>{preview}</div>
          <div className={s.row}>
            <Button onClick={() => open(true)}>{boardLabel}</Button>
            <button onClick={() => open(false)}>{l.open}</button>
            <button onClick={back}>{l.back}</button>
          </div>
        </section>
      ) : (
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
                  numbering: {
                    start: numbers.start,
                    skipZero: numbers.skipZero,
                  },
                },
              });
          }}
        >
          <strong className={s.step}>{review ? l.check : l.step}</strong>
          {review && <p className={s.notice}>{check}</p>}
          <h2>{l.info}</h2>
          {error && <p role="alert">{l.invalid}</p>}
          <fieldset disabled={review}>
            <label>
              {l.name} *
              <input
                required
                placeholder={example}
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
                placeholder={city}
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
                change={(v) => {
                  setBlocks(v);
                  invalid(false);
                }}
                max={Math.floor(initialCellLimit / Math.max(1, f))}
              />
              <Dimension
                label={l.floors}
                value={floors}
                change={(v) => {
                  setFloors(v);
                  invalid(false);
                }}
                max={Math.floor(initialCellLimit / Math.max(1, b))}
              />
            </div>
            {numbers.controls}
            <small>{l.numberHint}</small>
          </fieldset>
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
      )}
      <div className={s.sidePreview}>{preview}</div>
    </div>
  );
}
type Level = NodeRow["level"];
type Action =
  | { kind: "ADD_NODE"; level: Level; parentId: string | null }
  | { kind: "RENAME_NODE" | "REMOVE_NODE"; level: Level; nodeId: string };
export function Detail({
  matrix,
  busy,
  retryPending,
  message,
  language,
  location,
  selectLocation,
  l,
  people,
  send,
  back,
  project: p,
  nodes,
  director,
}: FormProps & {
  matrix: boolean;
  busy: boolean;
  retryPending: boolean;
  message: string;
  language: "ru" | "ky";
  location: { block: string; floor: string };
  selectLocation: (v: { block: string; floor: string }) => void;
  project: Project;
  nodes: NodeRow[];
}) {
  const [person, choose] = useState(""),
    [action, edit] = useState<Action | null>(null),
    [label, setLabel] = useState("");
  const [bulk, setBulk] = useState<NodeRow | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogTitle = useId();
  const [submitted, setSubmitted] = useState(false);
  function dismiss() {
    dialog.current?.close();
    edit(null);
    setReason("");
    setSubmitted(false);
  }
  useEffect(() => {
    const el = dialog.current;
    if (!action || !el) return;
    el.showModal();
    const input = el.querySelector("input");
    if (action.kind !== "REMOVE_NODE") input?.select();
    return () => el.close();
  }, [action]);
  useEffect(() => {
    if (retryPending && action) dismiss();
  }, [retryPending, action]);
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
  const copy = {
    ky: {
      apartment: "Батир",
      createZone: "Зона кошуу",
      addZone:
        "Иш планын бекитүү үчүн кабатка батир, бөлмө же башка зона кошуңуз.",
      addFloor: "Блокко кабат кошуңуз.",
    },
    ru: {
      apartment: "Квартира",
      createZone: "Добавить зону",
      addZone:
        "Чтобы утвердить план работ, добавьте на этаж квартиру, помещение или другую зону.",
      addFloor: "Добавьте этаж в этот блок.",
    },
  }[language];
  const sorted = (id: string | null) =>
    (children.get(id) ?? []).sort((a, b) =>
      /^[+-]?\d+$/.test(a.label) && /^[+-]?\d+$/.test(b.label)
        ? Number(a.label) - Number(b.label)
        : a.label.localeCompare(b.label, undefined, { numeric: true }),
    );
  const blocks = sorted(null),
    block = blocks.find((x) => x.id === location.block) ?? blocks[0],
    floors = block ? sorted(block.id) : [],
    floor = floors.find((x) => x.id === location.floor) ?? floors[0],
    zones = floor ? sorted(floor.id) : [];
  function add(level: Level, parentId: string | null) {
    return (
      <button
        data-zone-add={level === "ZONE" ? "" : undefined}
        className={level === "ZONE" ? s.zoneAdd : undefined}
        onClick={() => {
          edit({ kind: "ADD_NODE", level, parentId });
          let next = zones.length + 1;
          const taken = new Set(zones.map((z) => z.label.toLowerCase()));
          while (taken.has((copy.apartment + " " + next).toLowerCase())) next++;
          setLabel(level === "ZONE" ? copy.apartment + " " + next : "");
        }}
      >
        + {level === "ZONE" ? copy.createZone : names[level]}
      </button>
    );
  }
  function actions(n: NodeRow) {
    return (
      <div className={s.nodeActions}>
        {(["RENAME_NODE", "REMOVE_NODE"] as const).map((kind) => (
          <button
            key={kind}
            aria-label={
              (kind === "RENAME_NODE" ? l.rename : l.remove) +
              " · " +
              names[n.level] +
              " " +
              n.label
            }
            onClick={() => {
              edit({ kind, level: n.level, nodeId: n.id });
              setLabel(n.label);
            }}
          >
            {kind === "RENAME_NODE" ? l.rename : l.remove}
          </button>
        ))}
      </div>
    );
  }
  function structure() {
    return (
      <>
        <div className={s.blockBar}>
          {blocks.map((x) => (
            <button
              key={x.id}
              data-block={x.id}
              aria-pressed={x === block}
              onClick={() => selectLocation({ block: x.id, floor: "" })}
            >
              {l.block} {x.label}
            </button>
          ))}
          {add("BLOCK", null)}
        </div>
        {block && (
          <div className={s.split}>
            <div className={s.levels}>
              <div className={s.nodeTitle}>
                <h3>
                  {l.block} {block.label}
                </h3>
                {add("FLOOR", block.id)}
              </div>
              <div className={s.floorList}>
                {floors.map((x) => (
                  <button
                    key={x.id}
                    data-level="FLOOR"
                    id={"node-" + x.id}
                    aria-pressed={x === floor}
                    onClick={() =>
                      selectLocation({ block: block.id, floor: x.id })
                    }
                  >
                    <strong>
                      {l.floor} · {x.label}
                    </strong>
                    <small>
                      {l.zone} · {children.get(x.id)?.length ?? 0}
                    </small>
                  </button>
                ))}
              </div>
              {floors.length > 0 && (
                <button onClick={() => setBulk(block)}>{l.bulk}</button>
              )}
              {actions(block)}
            </div>
            <div className={s.zoneList}>
              {floor ? (
                <>
                  <small>
                    {l.block} {block.label} / {l.floor} {floor.label}
                  </small>
                  <div className={s.nodeTitle}>
                    <h3>
                      {l.zone} · {zones.length}
                    </h3>
                    {actions(floor)}
                  </div>
                  {zones.map((z) => (
                    <div className={s.zoneRow} data-zone={z.id} key={z.id}>
                      <strong>{z.label}</strong>
                      {actions(z)}
                    </div>
                  ))}
                  {zones.length === 0 && <p>{copy.addZone}</p>}
                  {add("ZONE", floor.id)}
                </>
              ) : (
                <p>{copy.addFloor}</p>
              )}
            </div>
          </div>
        )}
      </>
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
      {!bulk && (
        <Operations
          matrix={matrix}
          language={language}
          selected={floor?.id}
          reveal={(x) => {
            selectLocation({ block: x.parentId ?? "", floor: x.id });
            requestAnimationFrame(() => {
              const el = document.getElementById("node-" + x.id);
              el?.focus({ preventScroll: true });
              el?.scrollIntoView({ block: "center" });
            });
          }}
          l={l}
          project={p}
          nodes={nodes}
          send={send}
        />
      )}
      <div className={s.structureLayout}>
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
          ) : (
            structure()
          )}
          {action && (
            <dialog
              ref={dialog}
              aria-labelledby={dialogTitle}
              className={s.nodeDialog}
              onCancel={(e) => {
                e.preventDefault();
                if (!busy) dismiss();
              }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSubmitted(true);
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
                <h3 id={dialogTitle}>
                  {names[action.level]} ·{" "}
                  {action.kind === "REMOVE_NODE"
                    ? label
                    : action.kind === "ADD_NODE"
                      ? l.add
                      : l.rename}
                </h3>
                {action.level === "ZONE" && floor && block && (
                  <p>
                    {l.block} {block.label} / {l.floor} {floor.label}
                  </p>
                )}
                {submitted && message && <p role="alert">{message}</p>}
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
                  <button type="button" onClick={dismiss}>
                    {l.cancel}
                  </button>
                  <Button
                    type="submit"
                    disabled={
                      busy || (action.kind !== "REMOVE_NODE" && !label.trim())
                    }
                  >
                    {action.kind === "REMOVE_NODE"
                      ? l.confirm
                      : action.kind === "ADD_NODE"
                        ? l.add
                        : l.rename}
                  </Button>
                </div>
              </form>
            </dialog>
          )}
        </section>
        <section className={s.ownerPanel}>
          <div>
            <h2>{l.responsible}</h2>
            <p>
              {p.foremanId
                ? (people.find((m) => m.id === p.foremanId)?.label ?? l.unknown)
                : director}
            </p>
          </div>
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
