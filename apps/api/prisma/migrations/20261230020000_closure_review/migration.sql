BEGIN;

-- Keep each exchange in the immutable, versioned project journal.
ALTER TABLE project_event DROP CONSTRAINT project_event_shape,
 ADD CONSTRAINT project_event_shape CHECK (
   (kind IN ('CREATE','ACTIVATE','ASSIGN_FOREMAN') AND node_change IS NULL)
   OR (kind IN ('ADD_NODE','RENAME_NODE','REMOVE_NODE') AND node_change IS NOT NULL)
   OR (kind IN ('RENUMBER','EDIT_PROJECT','COPY_BLOCK','ADD_BATCH','CLOSE_PROJECT') AND node_change IS NULL AND detail IS NOT NULL)
   OR (kind IN ('REQUEST_CLOSURE','ASK_CLOSURE','ANSWER_CLOSURE','REJECT_CLOSURE')
       AND node_change IS NULL AND detail IS NOT NULL
       AND coalesce(length(btrim(detail->>'reason')),0) BETWEEN 1 AND 500
       AND coalesce(detail->>'origin','') IN ('ENG','WH')
       AND coalesce((detail->>'requestVersion')::int,0) BETWEEN 1 AND version
       AND ((kind='ASK_CLOSURE') = (detail->>'replyBy' IS NOT NULL)))
 );

CREATE INDEX project_event_closure ON project_event(tenant_id,project_id,version DESC)
 WHERE kind IN ('REQUEST_CLOSURE','ASK_CLOSURE','ANSWER_CLOSURE','REJECT_CLOSURE','CLOSE_PROJECT');

-- An unrelated edit to a floor must not lose an unanswered question.
CREATE VIEW project_closure_review WITH (security_invoker=true) AS
 SELECT DISTINCT ON (e.tenant_id,e.project_id)
   e.tenant_id,e.project_id,e.version,e.kind,e.actor_id,e.occurred_at,
   e.detail->>'origin' AS origin,(e.detail->>'requestVersion')::int AS request_version,
   e.detail->>'reason' AS reason,(e.detail->>'replyBy')::date AS reply_by
 FROM project_event e
 WHERE e.kind IN ('REQUEST_CLOSURE','ASK_CLOSURE','ANSWER_CLOSURE','REJECT_CLOSURE','CLOSE_PROJECT')
 ORDER BY e.tenant_id,e.project_id,e.version DESC;

REVOKE ALL ON project_closure_review FROM PUBLIC,foundation_runtime,foundation_identity;
GRANT SELECT ON project_closure_review TO foundation_auth;
COMMIT;
