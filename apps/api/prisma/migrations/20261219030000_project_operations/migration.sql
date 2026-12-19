BEGIN;
ALTER TABLE project_event DROP CONSTRAINT project_event_shape,
 ADD CONSTRAINT project_event_shape CHECK (
   (kind IN ('CREATE','ACTIVATE','ASSIGN_FOREMAN') AND node_change IS NULL)
   OR (kind IN ('ADD_NODE','RENAME_NODE','REMOVE_NODE') AND node_change IS NOT NULL)
   OR (kind IN ('RENUMBER','EDIT_PROJECT','COPY_BLOCK','ADD_BATCH') AND node_change IS NULL AND detail IS NOT NULL)
 );
GRANT UPDATE(name,address) ON project TO foundation_auth;
CREATE FUNCTION sync_project_label() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  UPDATE public.access_resource SET label=NEW.name
    WHERE tenant_id=NEW.tenant_id AND kind='project' AND id=NEW.id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION sync_project_label() FROM PUBLIC;
CREATE TRIGGER sync_project_label AFTER UPDATE OF name ON project
  FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name) EXECUTE FUNCTION sync_project_label();
COMMIT;
