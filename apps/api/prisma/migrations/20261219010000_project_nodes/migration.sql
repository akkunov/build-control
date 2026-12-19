BEGIN;
ALTER TABLE project_event DROP CONSTRAINT project_event_kind_check,
  ADD COLUMN node_change jsonb,
  ADD CHECK ((kind IN ('CREATE','ACTIVATE','ASSIGN_FOREMAN') AND node_change IS NULL)
          OR (kind IN ('ADD_NODE','RENAME_NODE','REMOVE_NODE') AND node_change IS NOT NULL));
GRANT UPDATE(label), DELETE ON project_block, project_floor, project_zone TO foundation_auth;
CREATE INDEX project_floor_parent ON project_floor(tenant_id,project_id,block_id);
CREATE INDEX project_zone_parent ON project_zone(tenant_id,project_id,floor_id);
CREATE FUNCTION remove_project_node(t uuid,p uuid,n uuid,l text) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog, public AS $$
BEGIN
  CASE l
    WHEN 'BLOCK' THEN DELETE FROM public.project_block WHERE tenant_id=t AND project_id=p AND id=n;
    WHEN 'FLOOR' THEN DELETE FROM public.project_floor WHERE tenant_id=t AND project_id=p AND id=n;
    WHEN 'ZONE' THEN DELETE FROM public.project_zone WHERE tenant_id=t AND project_id=p AND id=n;
  END CASE;
  RETURN FOUND;
EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN RETURN false;
END $$;
REVOKE ALL ON FUNCTION remove_project_node(uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION remove_project_node(uuid,uuid,uuid,text) TO foundation_auth;
COMMIT;
