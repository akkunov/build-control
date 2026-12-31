BEGIN;
ALTER TABLE attachment_parent DROP CONSTRAINT attachment_parent_kind_check,
  ADD CONSTRAINT attachment_parent_kind_check CHECK(kind IN ('submission','defect','variance','assignment','stockCase'));
ALTER TABLE private_attachment DROP CONSTRAINT private_attachment_parent_kind_check,
  ADD CONSTRAINT private_attachment_parent_kind_check CHECK(parent_kind IN ('submission','defect','variance','assignment','stockCase'));
CREATE FUNCTION register_stock_case_attachment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO public.attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
    VALUES(NEW.tenant_id,'stockCase',NEW.id,'execute','read');
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION register_stock_case_attachment() FROM PUBLIC;
CREATE TRIGGER stock_case_attachment AFTER INSERT ON stock_case
  FOR EACH ROW EXECUTE FUNCTION register_stock_case_attachment();
INSERT INTO attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
  SELECT tenant_id,'stockCase',id,'execute','read' FROM stock_case;
COMMIT;
