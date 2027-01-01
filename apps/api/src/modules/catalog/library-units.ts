import { randomUUID } from "node:crypto";
import { CommandError } from "../../common/command.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { units, type Unit } from "./library/model.js";
import { isPiece } from "./quantity.js";
import { normalizeLabel } from "./library/index.js";
export type { Unit };

type Tx = Prisma.TransactionClient;
type Existing = { id: string; symbol: string; scale: number };
export const symbolKey = (s: string) =>
  isPiece(s.trim()) ? "шт" : normalizeLabel(s).replace(/\.$/, "");
export function existingUnits(tx: Tx, t: string) {
  return tx.$queryRaw<
    Existing[]
  >`SELECT id,symbol,scale FROM catalog_measurement_unit WHERE tenant_id=${t}::uuid ORDER BY symbol,id`;
}

// Work volumes preserve the company's chosen precision. Pieces remain integral.
// With several equivalent spellings only a unique exact scale can disambiguate.
export function workUnit(key: Unit, existing: readonly Existing[]) {
  const base = units[key];
  const candidates = existing.filter(
    (u) => symbolKey(u.symbol) === symbolKey(base.symbol),
  );
  const matches = candidates.filter((u) => u.scale === base.scale);
  const unit =
    matches.length === 1
      ? matches[0]
      : key !== "pc" && candidates.length === 1
        ? candidates[0]
        : undefined;
  return {
    unitId: unit?.id ?? null,
    symbol: unit?.symbol ?? base.symbol,
    scale: unit?.scale ?? base.scale,
    conflict: !unit && candidates.length > 0,
  };
}

export async function createWorkUnit(
  tx: Tx,
  source: {
    tenantId: string;
    commandKey: string;
    code: string;
    edition: string;
  },
  key: Unit,
) {
  const { tenantId, commandKey, code, edition } = source;
  const id = randomUUID();
  const { symbol, scale } = units[key];
  const count =
    await tx.$executeRaw`INSERT INTO catalog_measurement_unit(tenant_id,id,symbol,scale)
     VALUES(${tenantId}::uuid,${id}::uuid,${symbol},${scale}::smallint) ON CONFLICT DO NOTHING`;
  if (!count) throw new CommandError(409, "VERSION_CONFLICT");
  const payload = {
    tenantId,
    commandKey,
    code,
    edition,
    kind: "UNIT",
    symbol,
    scale,
  };
  await tx.$executeRaw`INSERT INTO catalog_event(tenant_id,id,target_id,version,kind,payload)
   VALUES(${tenantId}::uuid,${randomUUID()}::uuid,${id}::uuid,1,'UNIT',${JSON.stringify(payload)}::jsonb)`;
  return id;
}
