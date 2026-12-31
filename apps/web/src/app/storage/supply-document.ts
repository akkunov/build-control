import {
  supplyHref,
  type SupplyView,
} from "../../widgets/shell/supply-routes.ts";
import type { Snapshot } from "../inbox/home-model";

type SupplyRow = Pick<Snapshot["supply"][number], "id" | "source">;

// A dispatch to a crew and a custody movement both appear as TRANSIT.
// They use different journals and different receipt commands.
export function supplyDocumentHref(
  tenant: string,
  role: Exclude<Snapshot["role"], "DIR">,
  item: SupplyRow,
) {
  const target = (view: SupplyView, tab: string) =>
    supplyHref(tenant, view) +
    "&document=" +
    encodeURIComponent(item.id) +
    "#" +
    tab;
  if (role === "WH") {
    switch (item.source) {
      case "CASE":
        return target("quarantine", "control");
      case "REQUEST":
        return target("reserve", "requests");
      case "MOVEMENT":
        return target("transfers", "moves");
      case "DISPATCH":
        return target("issue", "transit");
    }
  }
  if (role === "BRG") {
    if (item.source === "MOVEMENT") return target("tools", "handover");
    return target(
      "supplies",
      item.source === "DISPATCH" ? "deliveries" : "orders",
    );
  }
  return target(
    "materials",
    item.source === "DISPATCH" ? "dispatch" : "requests",
  );
}
