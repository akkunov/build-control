BEGIN;
-- A supplier document is still unique. Each material can discharge one order line.
ALTER TABLE replenishment_receipt DROP CONSTRAINT replenishment_receipt_pkey,
  ADD PRIMARY KEY (tenant_id,external_id,material_id);
CREATE TABLE supply_invoice_line (
  tenant_id uuid NOT NULL, external_id uuid NOT NULL,
  material_id uuid NOT NULL, unit_id uuid NOT NULL,
  position integer NOT NULL CHECK(position>0),
  declared numeric NOT NULL CHECK(declared>=0 AND declared<'Infinity'::numeric),
  note text CHECK(char_length(trim(note)) BETWEEN 1 AND 500),
  PRIMARY KEY(tenant_id,external_id,material_id),
  UNIQUE(tenant_id,external_id,position),
  FOREIGN KEY(tenant_id,external_id) REFERENCES supply_external(tenant_id,id),
  FOREIGN KEY(tenant_id,material_id,unit_id) REFERENCES catalog_material(tenant_id,id,unit_id)
);
REVOKE ALL ON supply_invoice_line FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON supply_invoice_line TO foundation_auth;

ALTER TABLE attachment_parent DROP CONSTRAINT attachment_parent_kind_check,
  ADD CONSTRAINT attachment_parent_kind_check CHECK(kind IN ('submission','defect','variance','assignment','stockCase','invoice'));
ALTER TABLE private_attachment DROP CONSTRAINT private_attachment_parent_kind_check,
  ADD CONSTRAINT private_attachment_parent_kind_check CHECK(parent_kind IN ('submission','defect','variance','assignment','stockCase','invoice'));
CREATE FUNCTION register_invoice_attachment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO public.attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
    VALUES(NEW.tenant_id,'invoice',NEW.id,'execute','read');
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION register_invoice_attachment() FROM PUBLIC;
CREATE TRIGGER invoice_attachment AFTER INSERT ON supply_external
  FOR EACH ROW EXECUTE FUNCTION register_invoice_attachment();
INSERT INTO attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
  SELECT tenant_id,'invoice',id,'execute','read' FROM supply_external;
COMMIT;
