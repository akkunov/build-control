import { subtractVolume } from "../../projects/progress.ts";
type StockUnit = { unit: string; scale: number; individual: boolean };
export function checkAmount(
  raw: string,
  limit: string,
  basis: StockUnit,
  zero = false,
) {
  const value = raw.trim().replace(",", ".");
  const fraction = value.split(".")[1] ?? "";
  if (
    value.length > 128 ||
    !/^(0|[1-9]\d*)(\.\d+)?$/.test(value) ||
    (!zero && !/[1-9]/.test(value)) ||
    fraction.length > basis.scale ||
    ((basis.individual ||
      /^(шт(ука|уки|ук)?|даана)\.?$/iu.test(basis.unit.trim())) &&
      /[1-9]/.test(fraction))
  )
    return { error: "invalid" } as const;
  const left = subtractVolume(limit, value);
  if (left === null) return { error: "excess" } as const;
  return { value, left } as const;
}
export function inspection(
  arrived: string,
  damaged: string,
  move: StockUnit & { remaining: string },
) {
  const delivered = checkAmount(arrived, move.remaining, move);
  if (delivered.error) return { error: delivered.error } as const;
  const separated = checkAmount(damaged || "0", delivered.value, move, true);
  if (separated.error)
    return {
      error: separated.error === "excess" ? "invalidDamage" : "invalid",
    } as const;
  return {
    good: separated.left,
    damaged: separated.value,
    remaining: delivered.left,
  } as const;
}
