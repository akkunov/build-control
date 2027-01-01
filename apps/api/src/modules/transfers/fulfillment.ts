import type { Prisma } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";
type Tx = Prisma.TransactionClient;

export async function receivingOrders(tx: Tx, t: string, member: string) {
  return tx.$queryRaw`
 SELECT l.revision_id AS "revisionId",l.warehouse_id AS "warehouseId",l.material_id AS "materialId",
 l.project,l.revision,l.version,u.scale,trim_scale(l.remaining)::text AS remaining
 FROM replenishment_pending l JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(l.tenant_id,l.unit_id)
 WHERE l.tenant_id=${t}::uuid
 AND EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=l.tenant_id AND a.membership_id=${member}::uuid
 AND a.role='WH' AND a.kind='warehouse' AND a.resource_id=l.warehouse_id AND a.active)
 ORDER BY l.project,l.revision DESC,l.revision_id,l.material_id`;
}

// Called only inside the existing EXTERNAL command, after checking the
// receiving location and before writing any stock or registering an asset.
export async function validateOrderLine(
  tx: Tx,
  d: {
    tenantId: string;
    locationId: string;
    materialId: string;
    unitId: string;
    quantity: string;
  },
  selection: { revisionId: string; version: number },
) {
  const [line] = await tx.$queryRaw<{ version: number; fits: boolean }[]>`
 SELECT o.version, o.remaining>=${d.quantity}::numeric AS fits
 FROM replenishment_pending o JOIN stock_location l ON (l.tenant_id,l.warehouse_id)=(o.tenant_id,o.warehouse_id)
 WHERE l.tenant_id=${d.tenantId}::uuid AND l.id=${d.locationId}::uuid AND l.active AND l.successor_id IS NULL
 AND l.kind IN ('ZONE','TEMP') AND o.revision_id=${selection.revisionId}::uuid
 AND o.material_id=${d.materialId}::uuid AND o.unit_id=${d.unitId}::uuid`;
  if (!line || line.version !== selection.version)
    throw new CommandError(409, "VERSION_CONFLICT");
  if (!line.fits) throw new CommandError(422, "INVALID_REQUEST");
}
