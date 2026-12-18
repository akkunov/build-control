import {
  decimal as amount,
  type Delegation,
} from "@build-control/contracts/access";
import type { Action } from "./matrix.js";
export type Demand = {
  action: Action;
  material: string;
  category?: string;
  basis: string;
  unit: string;
  quantity: string;
  baseline: string;
  crossProject: boolean;
};

function scaled(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole!) * 1000000n + BigInt(fraction.padEnd(6, "0"));
}
export function applicable(p: Delegation, d: Demand, now: Date) {
  const time = now.getTime();
  return (
    p.action === d.action &&
    p.material === (p.subject === "category" ? d.category : d.material) &&
    p.basis === d.basis &&
    p.unit === d.unit &&
    time >= Date.parse(p.from) &&
    time < Date.parse(p.until) &&
    time >= Date.parse(p.periodStart) &&
    time < Date.parse(p.periodEnd)
  );
}
export function withinLimits(
  p: Delegation,
  d: Demand,
  alreadyCommitted: string,
) {
  if (
    p.effect === "deny" ||
    (d.crossProject && !p.crossProject) ||
    ![d.quantity, d.baseline, alreadyCommitted].every(
      (v) => amount.safeParse(v).success,
    )
  )
    return false;
  const quantity = scaled(d.quantity),
    baseline = scaled(d.baseline),
    absolute = scaled(p.absolute),
    percent = scaled(p.percent);
  if (quantity === 0n || baseline === 0n || absolute === 0n || percent === 0n)
    return false;
  const total = quantity + scaled(alreadyCommitted);
  return (
    total <= absolute && (total - baseline) * 100000000n <= baseline * percent
  );
}
