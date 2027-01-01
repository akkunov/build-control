BEGIN;
-- Tracking pins one saved selection to the receiving warehouse. Stock remains
-- owned by Inventory. Neither of these append-only facts stores a balance.
CREATE TABLE replenishment_tracking (
  tenant_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  warehouse_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id,revision_id),
  FOREIGN KEY (tenant_id,revision_id) REFERENCES replenishment_revision(tenant_id,id),
  FOREIGN KEY (tenant_id,warehouse_id) REFERENCES storage_warehouse(tenant_id,id),
  FOREIGN KEY (tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id)
);
CREATE TABLE replenishment_receipt (
  tenant_id uuid NOT NULL,
  external_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  material_id uuid NOT NULL,
  PRIMARY KEY (tenant_id,external_id),
  FOREIGN KEY (tenant_id,external_id) REFERENCES supply_external(tenant_id,id),
  FOREIGN KEY (tenant_id,revision_id) REFERENCES replenishment_tracking(tenant_id,revision_id),
  FOREIGN KEY (tenant_id,revision_id,material_id) REFERENCES replenishment_item(tenant_id,revision_id,material_id)
);
CREATE INDEX replenishment_by_material ON replenishment_receipt(tenant_id,revision_id,material_id);
CREATE INDEX replenishment_by_warehouse ON replenishment_tracking(tenant_id,warehouse_id);
CREATE INDEX replenishment_by_date ON replenishment_revision(tenant_id,created_at DESC,id DESC);
-- One document may contain multiple individually tracked assets. Net each
-- receipt against reversals of those specific ledger lines, never against usage.
CREATE VIEW replenishment_delivery WITH (security_invoker=true) AS
SELECT r.tenant_id,r.revision_id,r.material_id,r.external_id,x.supplier,x.document,d.posted_at,
       sum(f.quantity) AS received, sum(c.amount) AS corrected, 1 + sum(c.changes)::int AS changes
FROM replenishment_receipt r
JOIN supply_external x ON (x.tenant_id,x.id)=(r.tenant_id,r.external_id)
JOIN inventory_document d ON (d.tenant_id,d.source_id)=(x.tenant_id,x.id)
JOIN inventory_fact f ON (f.tenant_id,f.document_id,f.material_id)=(d.tenant_id,d.id,r.material_id) AND f.kind='RECEIPT'
CROSS JOIN LATERAL (
  SELECT coalesce(sum(b.quantity),0) AS amount,count(*) AS changes FROM inventory_fact b
  WHERE (b.tenant_id,b.correction_of)=(f.tenant_id,f.id) AND b.kind='CORRECTION'
) c
GROUP BY r.tenant_id,r.revision_id,r.material_id,r.external_id,x.supplier,x.document,d.posted_at;
CREATE VIEW replenishment_pending WITH (security_invoker=true) AS
 SELECT k.tenant_id,k.warehouse_id,k.revision_id,i.material_id,i.unit_id,p.name AS project,r.revision,
  s.version, i.quantity-s.net AS remaining
 FROM replenishment_tracking k
 JOIN replenishment_revision r ON (r.tenant_id,r.id)=(k.tenant_id,k.revision_id)
 JOIN replenishment_item i ON (i.tenant_id,i.revision_id)=(k.tenant_id,k.revision_id)
 LEFT JOIN project p ON (p.tenant_id,p.id)=(r.tenant_id,r.project_id)
 CROSS JOIN LATERAL (
   SELECT coalesce(sum(d.received-d.corrected),0) AS net,coalesce(sum(d.changes),0)::int AS version
   FROM replenishment_delivery d WHERE (d.tenant_id,d.revision_id,d.material_id)=(i.tenant_id,i.revision_id,i.material_id)
 ) s
 WHERE (p.id IS NULL OR p.status='ACTIVE') AND i.quantity>s.net;
REVOKE ALL ON replenishment_tracking,replenishment_receipt,replenishment_delivery,replenishment_pending
  FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON replenishment_tracking,replenishment_receipt TO foundation_auth;
GRANT SELECT ON replenishment_delivery,replenishment_pending TO foundation_auth;
COMMIT;
