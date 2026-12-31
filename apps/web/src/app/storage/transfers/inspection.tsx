import { subtractVolume } from "../../projects/progress";
import type { Fields } from "../supply/commands";
import { amount, positive } from "../supply/use-supply";
import { Numbers } from "../supply/lists";
import { checkAmount } from "../supply/quantities";
import { handover } from "../supply/handover-labels";
import type { Model, Position, Dispute } from "./model";
import { quarantineLabels } from "./quarantine-labels";
import styles from "./quarantine.module.css";
export function inspectPosition(
  p: Position,
  values: Fields,
  language: Model["language"],
) {
  const q = quarantineLabels[language],
    h = handover[language];
  const inZone = p.kind === "QUARANTINE";
  const isolate = !inZone && values.category === "DAMAGE" && !p.assetId;
  const free = inZone
    ? (subtractVolume(p.physical, p.held) ?? "0")
    : p.available;
  const stock =
    values.category === "SURPLUS"
      ? null
      : checkAmount(values.quantity ?? "", free, {
          ...p,
          individual: !!p.assetId,
        });
  const stale =
    !!values.positionVersion && values.positionVersion !== String(p.version);
  const problem = stale
    ? q.stale
    : p.counting
      ? q.count
      : isolate && !p.isolation.length
        ? q.unassigned
        : stock?.error && values.quantity
          ? h[stock.error]
          : "";
  const blocked =
    !!problem ||
    !!stock?.error ||
    (isolate && !p.isolation.some((x) => x.id === values.zone));
  return { inZone, isolate, free, stock, problem, blocked };
}
export function InspectionPreview({
  p,
  m,
  values,
}: {
  p: Position;
  m: Model;
  values: Fields;
}) {
  const q = quarantineLabels[m.language],
    t = m.s;
  const { inZone, isolate, free, stock, problem } = inspectPosition(
    p,
    values,
    m.language,
  );
  const qty = (v: string) => amount(v, p.unit);
  const held = positive(p.held);
  const summary: [string, string][] = [
    [inZone ? q.current : t.physical, qty(p.physical)],
    [inZone ? q.disputed : t.held, qty(p.held)],
    [inZone ? q.reviewable : q.now, qty(free)],
  ];
  const after: [string, string][] = [];
  if (stock?.value) {
    if (isolate) {
      after.push(
        [q.remains, qty(subtractVolume(p.physical, stock.value) ?? "0")],
        [q.separated, qty(stock.value)],
        [q.after, qty(stock.left)],
      );
    } else if (inZone)
      after.push([q.inspect, qty(stock.value)], [q.rest, qty(stock.left)]);
  }
  return (
    <div className={styles.preview} data-inspection-preview="">
      <strong>
        {[p.number, p.name, p.location].filter(Boolean).join(" · ")}
      </strong>
      <Numbers items={summary} />
      {held && !inZone && <p>{q.held}</p>}
      {problem && <p role="alert">{problem}</p>}
      {!!after.length && <Numbers items={after} />}
      {inZone ? (
        <p>{q.same}</p>
      ) : isolate ? (
        <p>{q.movement}</p>
      ) : values.category === "SHORTAGE" ? (
        <p>{q.shortage}</p>
      ) : null}
      {p.assetId && <small>{q.tool}</small>}
    </div>
  );
}
export function DecisionPreview({
  record,
  m,
  resolution,
  target,
}: {
  record: Dispute;
  m: Model;
  resolution?: string | undefined;
  target?: string | undefined;
}) {
  const q = quarantineLabels[m.language];
  const choice = resolution ?? record.resolution;
  const to = resolution
    ? record.destinations.find((x) => x.id === target)?.name
    : record.target;
  return (
    <div className={styles.preview} data-decision-preview="">
      <strong>
        {[record.number, record.location, to && "→ " + to]
          .filter(Boolean)
          .join(" ")}
      </strong>
      <p>
        {record.reason} · {record.evidence}
      </p>
      {record.resolution && !resolution && (
        <strong>{m.l[record.resolution]}</strong>
      )}
      {choice === "WRITE_OFF" && <p>{q.written}</p>}
      {choice === "FOUND" && <p>{q.found}</p>}
      {choice === "RELOCATE" && record.inQuarantine && <p>{q.returned}</p>}
      <small>{q.own}</small>
    </div>
  );
}
