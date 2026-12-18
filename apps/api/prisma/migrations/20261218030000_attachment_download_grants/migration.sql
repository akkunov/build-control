BEGIN;
-- Enforce quarantine in the database as well as in the download service.
CREATE VIEW clean_attachment_content WITH (security_barrier = true) AS
SELECT tenant_id, id, parent_kind, parent_id, media_type, content
FROM private_attachment WHERE scan_result = 'clean';
REVOKE SELECT ON private_attachment FROM foundation_auth;
REVOKE ALL ON clean_attachment_content FROM PUBLIC, foundation_identity, foundation_runtime, foundation_auth;
GRANT SELECT ON clean_attachment_content TO foundation_auth;
COMMIT;
