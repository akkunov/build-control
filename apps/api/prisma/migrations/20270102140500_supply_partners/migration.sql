BEGIN;
-- The immutable display key uses exactly the same equality as supply_external_document.
CREATE TABLE supply_partner (
  tenant_id uuid NOT NULL REFERENCES iam_organization(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK(char_length(trim(name)) BETWEEN 1 AND 160),
  PRIMARY KEY(tenant_id,id)
);
CREATE UNIQUE INDEX supply_partner_name ON supply_partner(tenant_id,lower(trim(name)));
CREATE TABLE supply_partner_profile (
  tenant_id uuid NOT NULL, partner_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
  legal_name text, registration text, address text, contact text, phone text, email text,
  PRIMARY KEY(tenant_id,partner_id,version),
  FOREIGN KEY(tenant_id,partner_id) REFERENCES supply_partner(tenant_id,id)
);
CREATE TABLE supply_partner_material (
  tenant_id uuid NOT NULL, partner_id uuid NOT NULL, version integer NOT NULL, material_id uuid NOT NULL,
  PRIMARY KEY(tenant_id,partner_id,version,material_id),
  FOREIGN KEY(tenant_id,partner_id,version) REFERENCES supply_partner_profile(tenant_id,partner_id,version),
  FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id)
);
CREATE TABLE supply_partner_document (
  tenant_id uuid NOT NULL, external_id uuid NOT NULL, partner_id uuid NOT NULL, version integer,
  PRIMARY KEY(tenant_id,external_id),
  FOREIGN KEY(tenant_id,external_id) REFERENCES supply_external(tenant_id,id),
  FOREIGN KEY(tenant_id,partner_id) REFERENCES supply_partner(tenant_id,id),
  FOREIGN KEY(tenant_id,partner_id,version) REFERENCES supply_partner_profile(tenant_id,partner_id,version)
);
CREATE INDEX supply_partner_documents ON supply_partner_document(tenant_id,partner_id);
CREATE TABLE supply_followup (
  tenant_id uuid NOT NULL, external_id uuid NOT NULL, material_id uuid NOT NULL,
  version integer NOT NULL CHECK(version>0),
  due date, delivery_id uuid, quantity numeric, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant_id,external_id,material_id,version),
  FOREIGN KEY(tenant_id,external_id,material_id) REFERENCES supply_receipt_line(tenant_id,external_id,material_id),
  FOREIGN KEY(tenant_id,delivery_id) REFERENCES supply_external(tenant_id,id),
  UNIQUE(tenant_id,delivery_id,material_id),
  CHECK ((due IS NOT NULL AND delivery_id IS NULL AND quantity IS NULL) OR
         (due IS NULL AND delivery_id IS NOT NULL AND delivery_id<>external_id AND quantity IS NOT NULL
          AND quantity>0 AND quantity<'Infinity'::numeric))
);

LOCK TABLE supply_external IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO supply_partner(tenant_id,name)
SELECT DISTINCT ON (tenant_id,lower(trim(supplier))) tenant_id,trim(supplier)
FROM supply_external ORDER BY tenant_id,lower(trim(supplier)),id;
INSERT INTO supply_partner_document(tenant_id,external_id,partner_id)
SELECT x.tenant_id,x.id,p.id FROM supply_external x JOIN supply_partner p
 ON p.tenant_id=x.tenant_id AND lower(trim(p.name))=lower(trim(x.supplier));

CREATE FUNCTION record_supply_partner() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO public.supply_partner(tenant_id,name) VALUES(NEW.tenant_id,trim(NEW.supplier)) ON CONFLICT DO NOTHING;
  INSERT INTO public.supply_partner_document(tenant_id,external_id,partner_id,version)
  SELECT NEW.tenant_id,NEW.id,p.id,(SELECT max(r.version) FROM public.supply_partner_profile r
     WHERE r.tenant_id=p.tenant_id AND r.partner_id=p.id)
  FROM public.supply_partner p WHERE p.tenant_id=NEW.tenant_id AND lower(trim(p.name))=lower(trim(NEW.supplier));
  IF NOT FOUND THEN RAISE EXCEPTION 'MISSING_PARTNER'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION record_supply_partner() FROM PUBLIC;
CREATE TRIGGER register_supply_partner AFTER INSERT ON supply_external
  FOR EACH ROW EXECUTE FUNCTION record_supply_partner();

-- One material per external document, including missing positions with no ledger movement.
CREATE VIEW supply_partner_position WITH (security_invoker=true) AS
SELECT x.tenant_id,x.id AS external_id,p.partner_id,x.document,d.posted_at,l.warehouse_id,k.material_id,k.unit_id,
  i.declared,i.note,r.revision_id,b.received,b.net
FROM supply_external x JOIN supply_partner_document p ON (p.tenant_id,p.external_id)=(x.tenant_id,x.id)
JOIN inventory_fact f ON (f.tenant_id,f.id)=(x.tenant_id,x.fact_id) AND f.kind='RECEIPT'
JOIN inventory_document d ON (d.tenant_id,d.id,d.source_id)=(x.tenant_id,f.document_id,x.id)
JOIN stock_location l ON (l.tenant_id,l.id)=(x.tenant_id,f.to_id)
CROSS JOIN LATERAL (
 SELECT material_id,unit_id FROM supply_receipt_line WHERE (tenant_id,external_id)=(x.tenant_id,x.id)
 UNION SELECT material_id,unit_id FROM inventory_fact WHERE (tenant_id,document_id)=(d.tenant_id,d.id) AND kind='RECEIPT'
) k
LEFT JOIN supply_receipt_line i ON (i.tenant_id,i.external_id,i.material_id)=(x.tenant_id,x.id,k.material_id)
LEFT JOIN replenishment_receipt r ON (r.tenant_id,r.external_id,r.material_id)=(x.tenant_id,x.id,k.material_id)
CROSS JOIN LATERAL (
 SELECT coalesce(sum(g.quantity),0) AS received,
   coalesce(sum(g.quantity-coalesce((SELECT sum(c.quantity) FROM inventory_fact c
       WHERE (c.tenant_id,c.correction_of)=(g.tenant_id,g.id) AND c.kind='CORRECTION'),0)),0) AS net
 FROM inventory_fact g WHERE (g.tenant_id,g.document_id,g.material_id)=(x.tenant_id,d.id,k.material_id) AND g.kind='RECEIPT'
) b;
-- A posted delivery can be credited to one original shortage only, and at most for its uncorrected quantity.
CREATE VIEW supply_partner_review WITH (security_invoker=true) AS
SELECT p.*,a.version,a.due,a.credited,a.delivered,
  CASE WHEN p.declared>p.received THEN greatest(p.declared-p.received-a.credited,0) ELSE 0 END AS remaining
FROM supply_partner_position p
CROSS JOIN LATERAL (
 SELECT coalesce(max(n.version),0) AS version,
 (array_agg(n.due ORDER BY n.version DESC) FILTER(WHERE n.due IS NOT NULL))[1] AS due,
 coalesce(sum(least(n.quantity,v.net)) FILTER(WHERE n.delivery_id IS NOT NULL),0) AS credited,
 max(v.posted_at) FILTER(WHERE v.net>0) AS delivered
 FROM supply_followup n LEFT JOIN supply_partner_position v
 ON (v.tenant_id,v.external_id,v.material_id)=(n.tenant_id,n.delivery_id,n.material_id)
 WHERE (n.tenant_id,n.external_id,n.material_id)=(p.tenant_id,p.external_id,p.material_id)
) a;
REVOKE ALL ON supply_partner,supply_partner_profile,supply_partner_material,supply_partner_document,supply_followup,
  supply_partner_position,supply_partner_review FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON supply_partner,supply_partner_profile,supply_partner_material,supply_followup TO foundation_auth;
GRANT SELECT ON supply_partner_document,supply_partner_position,supply_partner_review TO foundation_auth;
CREATE VIEW supply_makeup_option WITH (security_invoker=true) AS
SELECT a.tenant_id,a.external_id,a.material_id,b.external_id AS delivery_id,b.document,b.posted_at,
 least(a.remaining,b.net) AS amount
FROM supply_partner_review a JOIN supply_partner_position b
 ON (a.tenant_id,a.warehouse_id,a.partner_id,a.material_id,a.unit_id)=(b.tenant_id,b.warehouse_id,b.partner_id,b.material_id,b.unit_id)
 AND a.revision_id IS NOT DISTINCT FROM b.revision_id
 AND b.posted_at>a.posted_at AND b.net>0 AND (b.declared IS NULL OR b.declared<=b.received)
WHERE a.remaining>0 AND NOT EXISTS(SELECT FROM supply_followup used
 WHERE (used.tenant_id,used.delivery_id,used.material_id)=(b.tenant_id,b.external_id,b.material_id));
REVOKE ALL ON supply_makeup_option FROM PUBLIC,foundation_runtime,foundation_identity;
GRANT SELECT ON supply_makeup_option TO foundation_auth;
COMMIT;
