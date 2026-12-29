import { useSyncExternalStore } from "react";
import type { SupplyView } from "../../../widgets/shell/supply-routes";
import { Search } from "../../work/controls";
import type { Labels } from "./labels";

function subscribeWidth(change: () => void) {
  const query = window.matchMedia("(max-width: 767px)");
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
export function SearchBar({
  view,
  l,
  q,
  search,
  directorStock,
}: {
  view: SupplyView;
  l: Labels;
  q: string;
  search: (next: string) => void;
  directorStock: boolean;
}) {
  const small = useSyncExternalStore(
    subscribeWidth,
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false,
  );
  const labels: Record<SupplyView, [string, string]> = {
    stock: [l.searchStock, l.shortStock],
    catalog: [l.searchCatalog, l.shortCatalog],
    reserve: [l.searchRequest, l.shortRequest],
    issue: [l.searchIssue, l.shortRequest],
    receipts: [l.searchReceipt, l.shortReceipt],
    warehouse: directorStock
      ? [l.searchWarehouse, l.searchWarehouse]
      : [l.searchWork, l.searchWork],
    materials: [l.searchInventory, l.shortMaterials],
    supplies: [l.searchWork, l.shortSupplies],
    expense: [l.searchExpense, l.shortExpense],
  };
  const [label, shortened] = labels[view];
  return (
    <Search
      value={q}
      label={label}
      placeholder={small ? shortened : label}
      onChange={search}
    />
  );
}
