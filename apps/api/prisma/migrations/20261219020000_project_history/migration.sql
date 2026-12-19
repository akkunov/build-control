BEGIN;
ALTER TABLE project_event
 DROP CONSTRAINT project_event_check,
 ADD COLUMN detail jsonb,
 ADD CONSTRAINT project_event_shape CHECK (
   (kind IN ('CREATE','ACTIVATE','ASSIGN_FOREMAN') AND node_change IS NULL)
   OR (kind IN ('ADD_NODE','RENAME_NODE','REMOVE_NODE') AND node_change IS NOT NULL)
   OR (kind='RENUMBER' AND node_change IS NULL AND detail IS NOT NULL)
 );
COMMIT;
