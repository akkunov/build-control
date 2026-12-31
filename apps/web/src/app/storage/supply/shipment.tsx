import { icon_truck } from "@build-control/ui/icons";
import { subtractVolume } from "../../projects/progress";
import { type Language } from "../../work/labels";
import { Entry, Numbers } from "./lists";
import { handover } from "./handover-labels";
import { amount, positive, type Shipment } from "./use-supply";
import { formatDay } from "../transfers/model";
import { transferLabels } from "../transfers/labels";

function eventName(kind: Shipment["events"][number]["kind"], lang: Language) {
  switch (kind) {
    case "GOOD":
    case "DAMAGED":
    case "REFUSE":
    case "EXCESS":
    case "LOSS":
    case "CLOSE":
    case "REORDER":
      return handover[lang][kind];
    default:
      return handover[lang].delivery;
  }
}
export function shipmentStatus(x: Shipment) {
  if (positive(x.remaining)) return positive(x.received) ? "partial" : "travel";
  return positive(x.lost)
    ? "shipmentLoss"
    : positive(x.damaged)
      ? positive(subtractVolume(x.received, x.damaged) ?? "0")
        ? "partialIsolation"
        : "damaged"
      : "accepted";
}
export function shipmentRoute(x: Shipment, warehouse: string) {
  return warehouse + " → " + x.project + " · " + x.recipient;
}
export function ShipmentEntry({
  x,
  language,
  warehouse,
}: {
  x: Shipment;
  language: Language;
  warehouse?: string;
}) {
  const h = handover[language],
    t = transferLabels[language];
  const open = positive(x.remaining),
    damaged = positive(x.damaged),
    lost = positive(x.lost);
  // A delivery includes damaged goods in received. Custody movements count them separately.
  const usable = subtractVolume(x.received, x.damaged);
  const qty = (n: string) => amount(n, x.unit);
  return (
    <Entry
      title={x.document + " · " + x.material}
      icon={icon_truck}
      sub={[
        warehouse
          ? shipmentRoute(x, warehouse)
          : x.project + " · " + x.recipient,
        qty(x.shipped),
      ].join(" · ")}
      value={t[shipmentStatus(x)]}
      tone={lost || damaged ? "warn" : open ? "blue" : "ok"}
    >
      <p>
        {[formatDay(x.createdDay, language), x.carrier ?? h.noCarrier].join(
          " · ",
        )}
      </p>
      <h3>{h.result}</h3>
      <Numbers
        items={[
          [h.sent, qty(x.shipped)],
          [h.good, usable === null ? "—" : qty(usable)],
          [h.DAMAGED, qty(x.damaged)],
          [h.remaining, qty(x.remaining)],
          [h.loss, qty(x.lost)],
          [h.accepted, qty(x.received)],
        ]}
      />
      {x.events.map((e) => (
        <small key={e.id}>
          {[
            e.at,
            eventName(e.kind, language),
            e.document,
            qty(e.quantity),
            e.reason,
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      ))}
    </Entry>
  );
}
