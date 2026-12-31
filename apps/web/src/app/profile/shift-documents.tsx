import { quantity } from "../brigades/index/model";
import { warehouseLabels } from "../inbox/warehouse-copy";
import { stamp } from "../local-stamp";
import { dateText } from "../requests/queue-model";
import { warehouseTarget } from "../storage/warehouse-target";
import type { Context, Item } from "./model";
import { Group, Note, Row } from "./parts";
import type { ShiftEvent, shiftDocuments } from "./shift";

type Contents = ReturnType<typeof shiftDocuments>;
const join = (...values: (string | null | undefined)[]) =>
  values.filter(Boolean).join(" · ");

function reference(c: Context, item: Item, event: ShiftEvent | undefined) {
  const { l, language } = c;
  const wh = warehouseLabels[language],
    d = event?.context;
  return join(
    item.project,
    item.detail,
    d?.total && item.unit && wh.total + " " + quantity(d.total, item.unit),
    item.quantity &&
      item.unit &&
      (item.kind === "ISSUE" ? l.quantity : wh.left) +
        " " +
        quantity(item.quantity, item.unit),
    item.reserved &&
      item.unit &&
      l.reserved + " " + quantity(item.reserved, item.unit),
    d?.shortage && d.shortage !== "0" && item.unit
      ? wh.need + " " + quantity(d.shortage, item.unit)
      : null,
    d?.expiresAt && wh.expiry + " " + stamp(d.expiresAt, language),
    item.due && wh.due + " " + dateText(item.due),
  );
}

export function ShiftList({
  c,
  documents,
}: {
  c: Context;
  documents: Contents["documents"];
}) {
  if (!documents.length) return <Note title={c.l.empty}>{c.l.emptyHint}</Note>;
  return (
    <Group title={c.l.documents + " · " + documents.length}>
      {documents.map(({ item, event }) => (
        <Row
          key={item.source + item.kind + item.id}
          title={
            event?.kind === "RESERVE"
              ? event.subject
              : join(item.document, item.name)
          }
          tag={c.l[item.kind]}
          icon={
            item.kind === "RECEIVE"
              ? "receive"
              : item.kind === "CASE"
                ? "shield"
                : item.kind === "TRANSIT"
                  ? "moves"
                  : "doc"
          }
          detail={reference(c, item, event)}
          to={(event && warehouseTarget(event, c.tenant)) ?? c.supplyLink(item)}
        />
      ))}
    </Group>
  );
}

export function ShiftChecks({
  c,
  events,
}: {
  c: Context;
  events: ShiftEvent[];
}) {
  const wh = warehouseLabels[c.language];
  if (!events.length) return null;
  return (
    <Group title={c.l.checks + " · " + events.length}>
      {events.map((event) => {
        const count = event.kind === "COUNT" || event.kind === "COUNT_ACTIVE";
        const name = event.urgent
          ? wh.urgent
          : event.kind === "LATE_RETURN"
            ? wh.returnBy
            : event.kind === "COUNT_ACTIVE"
              ? wh.ongoing
              : c.caption("inventory");
        const target = warehouseTarget(event, c.tenant);
        return (
          target && (
            <Row
              key={event.kind + event.caseId}
              title={name}
              icon={event.urgent ? "warn" : count ? "count" : "tools"}
              detail={join(
                event.subject,
                event.project,
                event.due && dateText(event.due),
              )}
              to={target}
            />
          )
        );
      })}
    </Group>
  );
}
