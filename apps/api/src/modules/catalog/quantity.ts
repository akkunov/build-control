export type Basis = {
  symbol: string;
  scale: number;
  trackingMode: "INDIVIDUAL" | "QUANTITY";
};
export function isPiece(symbol: string) {
  return /^(шт(ука|уки|ук)?|даана)\.?$/iu.test(symbol.trim());
}
// Validate text before conversion to NUMERIC. Never round or coerce through Number.
export function validQuantity(value: string, unit: Basis) {
  if (
    !Number.isInteger(unit.scale) ||
    unit.scale < 0 ||
    unit.scale > 16383 ||
    value.length > 128 ||
    !/^(0|[1-9]\d*)(\.\d+)?$/.test(value)
  )
    return false;
  const fraction = value.split(".")[1] ?? "";
  if (fraction.length > unit.scale) return false;
  return (
    !(unit.trackingMode === "INDIVIDUAL" || isPiece(unit.symbol)) ||
    !/[1-9]/.test(fraction)
  );
}
