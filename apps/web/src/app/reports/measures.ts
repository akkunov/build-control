import type { Row, Metric, Code } from "./model";
// A report cutoff is a Bishkek wall clock. The server resolves its UTC instant.
export function reportTime(input?: string) {
  const value = input?.trim();
  if (!value) return undefined;
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
  return match ? [match[1], match[2], match[3] ?? "00"].join(":") : null;
}
export const amount = (x?: string | null) => x?.replace(".", ",") ?? "—";
export const metric = (r: Row, key: Metric) =>
  r.measures.find((x) => x.key === key)?.value;
export const positive = (v?: string | null) =>
  !!v && !v.startsWith("-") && /[1-9]/.test(v);
export function flagged(r: Row, code: Code, director = false) {
  switch (code) {
    case "R01":
      return positive(metric(r, "reserved"));
    case "R02":
      return positive(metric(r, director ? "free" : "held"));
    case "R03":
      return r.status === "TRANSIT";
    case "R04":
      return positive(metric(r, "deviation"));
    case "R05":
      return /[1-9]/.test(metric(r, "deviation") ?? "");
    case "R06":
      return director
        ? ["AWAITING", "OVERDUE_CHECK", "UNASSESSED"].includes(r.status)
        : positive(metric(r, "loan"));
  }
}
// All three quantities are from the same stock position. Reserves are part of holds.
export function splitStock(row: Row) {
  const values = (["physical", "free", "reserved"] as const).map((k) =>
    metric(row, k),
  );
  if (values.some((v) => v == null)) return [];
  const scale = Math.max(...values.map((v) => v?.split(".")[1]?.length ?? 0));
  function units(v?: string | null) {
    if (!v) return 0n;
    const [whole, fraction = ""] = v.split(".");
    return BigInt(whole + fraction.padEnd(scale, "0"));
  }
  const total = units(values[0]),
    free = units(values[1]),
    reserved = units(values[2]),
    rest = total - free - reserved;
  if (total <= 0n || free < 0n || reserved < 0n || rest < 0n) return [];
  const parts = [
    ["free", free],
    ["reserved", reserved],
    ["remainder", rest],
  ] as const;
  return parts
    .filter(([key, v]) => key !== "remainder" || v > 0n)
    .map(([key, v]) => {
      const raw = v.toString().padStart(scale + 1, "0");
      return {
        key,
        width: ((v * 10000n) / total).toString(),
        value: scale ? raw.slice(0, -scale) + "," + raw.slice(-scale) : raw,
      };
    });
}
