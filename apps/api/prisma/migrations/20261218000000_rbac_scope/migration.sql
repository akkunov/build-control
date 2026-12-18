BEGIN;
-- Scope targets are registered by the owning aggregate, never by a web client.
CREATE TABLE access_resource (
  tenant_id uuid NOT NULL REFERENCES iam_organization(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('project','crew','warehouse')),
  id uuid NOT NULL,
  label text NOT NULL CHECK (length(trim(label)) > 0),
  PRIMARY KEY (tenant_id,kind,id)
);
CREATE TABLE access_assignment (
  tenant_id uuid NOT NULL, membership_id uuid NOT NULL, role "IamRole" NOT NULL,
  kind text NOT NULL, resource_id uuid NOT NULL, version integer NOT NULL CHECK(version > 0),
  generation uuid NOT NULL DEFAULT gen_random_uuid(),
  active boolean NOT NULL, policies jsonb NOT NULL CHECK(jsonb_typeof(policies)='array'),
  PRIMARY KEY (tenant_id,membership_id,role,kind,resource_id),
  FOREIGN KEY (tenant_id,membership_id,role) REFERENCES iam_membership_role(tenant_id,membership_id,role) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id,kind,resource_id) REFERENCES access_resource(tenant_id,kind,id),
  CHECK (role='DIR' OR (role='ENG' AND kind='project') OR (role='BRG' AND kind='crew') OR (role='WH' AND kind='warehouse'))
);
-- The immutable event is also the transactional outbox entry. Consumers use
-- its ID for deduplication and store their delivery cursor separately.
CREATE TABLE access_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, actor_id uuid NOT NULL,
  command_key uuid NOT NULL, membership_id uuid NOT NULL, role "IamRole" NOT NULL,
  kind text NOT NULL, resource_id uuid NOT NULL, generation uuid NOT NULL,
  version integer NOT NULL CHECK(version > 0), payload jsonb NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(tenant_id,actor_id,command_key), UNIQUE(generation,version),
  FOREIGN KEY (tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id),
  FOREIGN KEY (tenant_id,membership_id) REFERENCES iam_membership(tenant_id,id),
  FOREIGN KEY (tenant_id,kind,resource_id) REFERENCES access_resource(tenant_id,kind,id)
);
CREATE TABLE access_commitment (
  tenant_id uuid NOT NULL, actor_id uuid NOT NULL, operation_id uuid NOT NULL,
  action text NOT NULL, basis uuid NOT NULL, material uuid NOT NULL, unit text NOT NULL,
  category uuid, command jsonb NOT NULL, policies jsonb NOT NULL,
  quantity numeric(24,6) NOT NULL CHECK(quantity > 0), occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant_id,operation_id), FOREIGN KEY(tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id)
);
CREATE INDEX access_commitment_period ON access_commitment(tenant_id,action,basis,material,unit,occurred_at);
REVOKE ALL ON access_resource,access_assignment,access_event,access_commitment
  FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT ON access_resource,access_assignment,access_event,access_commitment TO foundation_auth;
GRANT INSERT,UPDATE ON access_assignment TO foundation_auth;
GRANT INSERT ON access_event,access_commitment TO foundation_auth;
COMMIT;
