BEGIN;
ALTER TABLE project_assignment ADD COLUMN material_need text CHECK (length(material_need) BETWEEN 1 AND 2000);
GRANT INSERT(material_need) ON project_assignment TO foundation_auth;
ALTER TABLE attachment_parent DROP CONSTRAINT attachment_parent_kind_check,
  ADD CONSTRAINT attachment_parent_kind_check CHECK(kind IN ('submission','defect','variance','assignment'));
ALTER TABLE private_attachment DROP CONSTRAINT private_attachment_parent_kind_check,
  ADD CONSTRAINT private_attachment_parent_kind_check CHECK(parent_kind IN ('submission','defect','variance','assignment'));
CREATE UNIQUE INDEX assignment_attachment_identity ON project_assignment(tenant_id,id);
CREATE FUNCTION register_assignment_attachment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO public.attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
    VALUES(NEW.tenant_id,'assignment',NEW.id,'execute','read');
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION register_assignment_attachment() FROM PUBLIC;
CREATE TRIGGER assignment_attachment AFTER INSERT ON project_assignment
  FOR EACH ROW EXECUTE FUNCTION register_assignment_attachment();
INSERT INTO attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
  SELECT tenant_id,'assignment',id,'execute','read' FROM project_assignment;
COMMIT;
