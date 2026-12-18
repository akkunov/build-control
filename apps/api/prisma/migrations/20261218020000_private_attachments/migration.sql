BEGIN;
-- Domain writers publish the parent and required scopes in their aggregate
-- transaction. The HTTP role cannot register parents or change these links.
CREATE TABLE attachment_parent (
  tenant_id uuid NOT NULL REFERENCES iam_organization(id),
  kind text NOT NULL CHECK (kind IN ('submission','defect','variance')),
  id uuid NOT NULL,
  upload_intent text NOT NULL CHECK (upload_intent IN ('execute','request','explain','participate','assist','receive')),
  download_intent text NOT NULL CHECK (download_intent IN ('read','execute','request','explain','participate','assist','receive')),
  PRIMARY KEY (tenant_id,kind,id)
);
CREATE TABLE attachment_parent_scope (
  tenant_id uuid NOT NULL, parent_kind text NOT NULL, parent_id uuid NOT NULL,
  scope_kind text NOT NULL, scope_id uuid NOT NULL,
  PRIMARY KEY (tenant_id,parent_kind,parent_id,scope_kind,scope_id),
  FOREIGN KEY (tenant_id,parent_kind,parent_id) REFERENCES attachment_parent(tenant_id,kind,id),
  FOREIGN KEY (tenant_id,scope_kind,scope_id) REFERENCES access_resource(tenant_id,kind,id)
);
REVOKE ALL ON attachment_parent,attachment_parent_scope FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT ON attachment_parent,attachment_parent_scope TO foundation_auth;
CREATE TABLE private_attachment (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  parent_kind text NOT NULL CHECK (parent_kind IN ('submission','defect','variance')),
  parent_id uuid NOT NULL,
  media_type text NOT NULL,
  content bytea NOT NULL CHECK (octet_length(content) > 0),
  digest bytea NOT NULL CHECK (digest = sha256(content)),
  scan_result text NOT NULL CHECK (scan_result IN ('clean','infected','unavailable')),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,parent_kind,parent_id) REFERENCES attachment_parent(tenant_id,kind,id),
  FOREIGN KEY (tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id)
);
REVOKE ALL ON private_attachment FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT INSERT, SELECT ON private_attachment TO foundation_auth;
COMMIT;
