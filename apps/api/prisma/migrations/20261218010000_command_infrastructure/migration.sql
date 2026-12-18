BEGIN;
-- The receipt also serves as the immutable audit entry. The fact reference
-- identifies the domain's immutable before/after evidence.
CREATE TABLE command_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  actor_role "IamRole" NOT NULL,
  operation text NOT NULL,
  command_key uuid NOT NULL,
  request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
  scope_id uuid NOT NULL,
  fact_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  result jsonb NOT NULL,
  correlation_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (tenant_id, actor_id, operation, command_key),
  FOREIGN KEY (tenant_id, actor_id) REFERENCES iam_membership(tenant_id, user_id)
);

-- Preserve historical responses. These completed commands had no request
-- correlation ID. Do not dispatch historical changes during an upgrade.
INSERT INTO command_audit (id, tenant_id, actor_id, actor_role, operation,
  command_key, request_hash, scope_id, fact_id, version, result, occurred_at)
SELECT id, tenant_id, actor_id, 'DIR', 'access.assignment', command_key,
  sha256(convert_to(payload::text, 'UTF8')), resource_id, id, version,
  jsonb_build_object('generation', generation, 'version', version), occurred_at
FROM access_event;

CREATE TABLE command_outbox (
  event_id uuid PRIMARY KEY REFERENCES command_audit(id),
  available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_token uuid,
  delivered_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0)
);
CREATE INDEX command_outbox_pending ON command_outbox(available_at,event_id)
  WHERE delivered_at IS NULL;
REVOKE ALL ON command_audit, command_outbox FROM PUBLIC, foundation_auth, foundation_runtime, foundation_identity;
GRANT SELECT, INSERT ON command_audit TO foundation_auth;
GRANT INSERT(event_id) ON command_outbox TO foundation_auth;
GRANT USAGE ON SCHEMA public TO foundation_runtime;
GRANT SELECT(id,tenant_id,operation,fact_id,version) ON command_audit TO foundation_runtime;
GRANT SELECT, UPDATE(available_at,lease_token,delivered_at,attempts) ON command_outbox TO foundation_runtime;
COMMIT;
