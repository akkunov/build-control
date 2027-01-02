import { randomUUID } from "node:crypto";
import {
  invoiceCommand,
  invoiceReceipt,
  invoiceQuery,
  invoicePage,
} from "@build-control/contracts/access";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { CommandError, executeCommand } from "../../common/command.js";
import { lockActors, memberships, type Identity } from "../access/service.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";
import { inventoryDocument, recordInventory } from "../inventory/ledger.js";
import { registerAsset } from "./equipment.js";
import { checkSupplier } from "./suppliers.js";
import { validateOrderLine } from "./fulfillment.js";

function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
const canonical = (s: string) =>
  s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;

async function authorizeReceiver(
  tx: Prisma.TransactionClient,
  actor: Identity,
  t: string,
  location: string,
) {
  await lockActors(tx, [actor.actorId]);
  const wh = (await memberships(tx, actor, t)).find((m) => m.role === "WH");
  if (!wh) deny();
  const [access] = await tx.$queryRaw<
    unknown[]
  >`SELECT l.id FROM stock_location l JOIN access_assignment a
    ON (a.tenant_id,a.resource_id)=(l.tenant_id,l.warehouse_id)
    WHERE l.tenant_id=${t}::uuid AND l.id=${location}::uuid AND l.active AND l.successor_id IS NULL
    AND l.kind IN ('ZONE','TEMP') AND a.active AND a.kind='warehouse' AND a.role='WH' AND a.membership_id=${wh.id}::uuid FOR SHARE OF a`;
  if (!access) deny();
  return "WH" as const;
}

export async function receiveInvoice(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = invoiceCommand.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    { tenantId: t, locationId } = d;
  if (
    new Set(d.lines.map((l) => l.materialId.toLowerCase())).size !==
    d.lines.length
  )
    invalid();
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    commandKey: d.commandKey,
    scopeId: locationId,
    correlationId,
    operation: "transfer.EXTERNAL",
    exclusiveTenant: true,
    payload: d,
    parseResult: (v) => invoiceReceipt.parse(v),
    authorize: (tx) => authorizeReceiver(tx, actor, t, locationId),
    apply: async (tx) => {
      if (d.partner) await checkSupplier(tx, actor, t, d.partner, d.supplier);
      const id = randomUUID();
      const bases = await tx.$queryRaw<
        (Basis & { id: string; unitId: string })[]
      >`
        SELECT m.id,m.tracking_mode AS "trackingMode",m.unit_id AS "unitId",u.symbol,u.scale
        FROM catalog_material m JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(m.tenant_id,m.unit_id)
        WHERE m.tenant_id=${t}::uuid AND m.active AND m.id=ANY(${d.lines.map((l) => l.materialId)}::uuid[]) ORDER BY m.id FOR UPDATE OF m`;
      const byId = new Map(bases.map((b) => [b.id, b]));
      for (const row of d.lines) {
        const b = byId.get(row.materialId);
        const qty = canonical(row.quantity);
        if (
          !b ||
          b.unitId !== row.unitId ||
          !validQuantity(row.quantity, b) ||
          !validQuantity(row.declared, b) ||
          (qty === "0" && canonical(row.declared) === "0") ||
          (qty !== canonical(row.declared) && !row.note)
        )
          invalid();
        if (b.trackingMode === "INDIVIDUAL") {
          if (
            row.expectedVersion !== 0 ||
            String(row.assets?.length ?? 0) !== qty
          )
            invalid();
        } else if (row.assets) invalid();
        if (d.revisionId) {
          if (row.orderVersion === undefined) invalid();
          await validateOrderLine(
            tx,
            { ...row, tenantId: t, locationId },
            { revisionId: d.revisionId, version: row.orderVersion },
          );
        } else if (row.orderVersion !== undefined) invalid();
      }
      // A fully missing position is evidence only. It has no zero-quantity ledger entry.
      const items = d.lines
        .filter((l) => canonical(l.quantity) !== "0")
        .flatMap((l) =>
          (l.assets ?? [null]).map((a) => ({
            ...l,
            ...a,
            assetId: a ? randomUUID() : null,
            quantity: a ? "1" : l.quantity,
          })),
        );
      if (!items.length) invalid();
      const doc = inventoryDocument.parse({
        tenantId: t,
        commandKey: d.commandKey,
        sourceId: id,
        reference: d.document,
        effectiveAt: new Date().toISOString(),
        lines: items.map((l) => ({
          lineId: randomUUID(),
          kind: "RECEIPT",
          materialId: l.materialId,
          unitId: l.unitId,
          assetId: l.assetId,
          quantity: l.quantity,
          from: null,
          to: locationId,
          fromVersion: 0,
          toVersion: l.expectedVersion,
          reason: d.reason,
        })),
      });
      const fact = (await recordInventory(tx, actor, doc, correlationId)).result
        .lines[0]?.factId;
      if (!fact) invalid();
      for (const item of items)
        if (item.assetId)
          await registerAsset(tx, actor.actorId, {
            ...item,
            kind: "EXTERNAL",
            tenantId: t,
            locationId,
            document: d.document,
            reason: d.reason,
          });
      if (
        !(await tx.$executeRaw`INSERT INTO supply_external(tenant_id,id,supplier,document,reason,fact_id)
        VALUES(${t}::uuid,${id}::uuid,${d.supplier},${d.document},${d.reason},${fact}::uuid) ON CONFLICT DO NOTHING`)
      )
        conflict();
      for (const [index, row] of d.lines.entries()) {
        await tx.$executeRaw`INSERT INTO supply_receipt_line(tenant_id,external_id,material_id,unit_id,position,declared,note)
        VALUES(${t}::uuid,${id}::uuid,${row.materialId}::uuid,${row.unitId}::uuid,${index + 1},${row.declared}::numeric,${row.note ?? null})`;
        if (d.revisionId)
          await tx.$executeRaw`INSERT INTO replenishment_receipt(tenant_id,external_id,revision_id,material_id)
          VALUES(${t}::uuid,${id}::uuid,${d.revisionId}::uuid,${row.materialId}::uuid)`;
      }
      return {
        factId: id,
        result: invoiceReceipt.parse({
          id,
          version: 1,
          positions: d.lines.length,
        }),
      };
    },
  });
}

const pageSize = 10;
export async function readInvoices(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const parsed = invoiceQuery.safeParse(input);
  if (!parsed.success) invalid();
  const { tenantId: t, viewRole, supplier, page, partnerId } = parsed.data;
  return db.$transaction(
    async (tx) => {
      const member = (await memberships(tx, actor, t)).find(
        (m) => m.role === viewRole,
      );
      if (!member) deny();
      const director = viewRole === "DIR";
      const rows = await tx.$queryRaw<{ postedAt: Date }[]>`
      WITH docs AS (
        SELECT x.tenant_id,x.id,x.supplier,x.document,x.reason,d.id AS doc,d.posted_at,w.name AS warehouse,l.name AS location,
         (NOT ${director} AND l.active AND l.successor_id IS NULL AND (l.project_id IS NULL OR p.status='ACTIVE')) IS TRUE AS can_attach
        ,CASE WHEN cp.version IS NULL THEN NULL ELSE jsonb_build_object('legalName',cp.legal_name,'registration',cp.registration,
          'address',cp.address,'contact',cp.contact,'phone',cp.phone,'email',cp.email) END AS profile
        FROM supply_external x JOIN supply_partner_document link ON (link.tenant_id,link.external_id)=(x.tenant_id,x.id)
        LEFT JOIN supply_partner_profile cp ON (cp.tenant_id,cp.partner_id,cp.version)=(link.tenant_id,link.partner_id,link.version)
        JOIN inventory_fact f ON (f.tenant_id,f.id)=(x.tenant_id,x.fact_id) AND f.kind='RECEIPT'
        JOIN inventory_document d ON (d.tenant_id,d.id,d.source_id)=(x.tenant_id,f.document_id,x.id)
        JOIN stock_location l ON (l.tenant_id,l.id)=(x.tenant_id,f.to_id)
        JOIN storage_warehouse w ON (w.tenant_id,w.id)=(l.tenant_id,l.warehouse_id)
        LEFT JOIN project p ON (p.tenant_id,p.id)=(l.tenant_id,l.project_id)
        WHERE x.tenant_id=${t}::uuid AND (${partnerId ?? null}::uuid IS NULL OR link.partner_id=${partnerId ?? null}::uuid) AND strpos(lower(x.supplier),lower(${supplier}))>0
        AND (${director} OR EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=x.tenant_id
          AND a.membership_id=${member.id}::uuid AND a.role='WH' AND a.kind='warehouse' AND a.active AND a.resource_id=l.warehouse_id))
        ORDER BY d.posted_at DESC,x.id DESC LIMIT ${pageSize + 1} OFFSET ${page * pageSize}
      )
      SELECT d.id,d.supplier,d.profile,d.document,d.reason,d.warehouse,d.location,d.posted_at AS "postedAt",d.can_attach AS "canAttach",
       coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'mediaType',a.media_type) ORDER BY a.id)
        FROM clean_attachment_content a WHERE (a.tenant_id,a.parent_id)=(d.tenant_id,d.id) AND a.parent_kind='invoice'),'[]') AS attachments,
       (SELECT jsonb_agg(jsonb_build_object('materialId',m.id,'name',m.name,'symbol',u.symbol,
        'declared',trim_scale(i.declared)::text,'received',trim_scale(b.received)::text,'corrected',trim_scale(b.corrected)::text,
        'net',trim_scale(b.received-b.corrected)::text,'numbers',b.numbers,'note',i.note,'revision',r.revision,'project',pr.name)
        ORDER BY i.position,m.name,m.id)
        FROM (
          SELECT material_id,unit_id FROM supply_receipt_line WHERE (tenant_id,external_id)=(d.tenant_id,d.id)
          UNION SELECT material_id,unit_id FROM inventory_fact WHERE (tenant_id,document_id)=(d.tenant_id,d.doc) AND kind='RECEIPT'
        ) keys
        JOIN catalog_material m ON m.tenant_id=d.tenant_id AND m.id=keys.material_id
        JOIN catalog_measurement_unit u ON u.tenant_id=d.tenant_id AND u.id=keys.unit_id
        LEFT JOIN supply_receipt_line i ON (i.tenant_id,i.external_id,i.material_id)=(d.tenant_id,d.id,m.id)
        LEFT JOIN replenishment_receipt rr ON (rr.tenant_id,rr.external_id,rr.material_id)=(d.tenant_id,d.id,m.id)
        LEFT JOIN replenishment_revision r ON (r.tenant_id,r.id)=(rr.tenant_id,rr.revision_id)
        LEFT JOIN project pr ON (pr.tenant_id,pr.id)=(r.tenant_id,r.project_id)
        CROSS JOIN LATERAL (
          SELECT coalesce(sum(f.quantity),0) AS received,coalesce(sum((SELECT sum(c.quantity) FROM inventory_fact c
          WHERE (c.tenant_id,c.correction_of)=(f.tenant_id,f.id) AND c.kind='CORRECTION')),0) AS corrected,
          coalesce(jsonb_agg(e.inventory_number ORDER BY e.inventory_number) FILTER(WHERE e.inventory_number IS NOT NULL),'[]') AS numbers
          FROM inventory_fact f LEFT JOIN equipment_asset e ON (e.tenant_id,e.asset_id)=(f.tenant_id,f.asset_id)
          WHERE (f.tenant_id,f.document_id,f.material_id)=(d.tenant_id,d.doc,m.id) AND f.kind='RECEIPT'
        ) b) AS lines
        FROM docs d ORDER BY d.posted_at DESC,d.id DESC`;
      return invoicePage.parse({
        more: rows.length > pageSize,
        invoices: rows
          .slice(0, pageSize)
          .map((r) => ({ ...r, postedAt: r.postedAt.toISOString() })),
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
