BEGIN;
CREATE TABLE project (
  tenant_id uuid NOT NULL REFERENCES iam_organization(id),
  id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'project' CHECK (kind='project'),
  name text NOT NULL CHECK (btrim(name)<>''),
  address text,
  status text NOT NULL CHECK (status IN ('DRAFT','ACTIVE')),
  version integer NOT NULL CHECK (version>0),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY(tenant_id,kind,id) REFERENCES access_resource(tenant_id,kind,id)
);
-- Registration cannot provision arbitrary crew or warehouse scopes.
CREATE FUNCTION register_project_scope() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO public.access_resource(tenant_id,kind,id,label)
    VALUES(NEW.tenant_id,'project',NEW.id,NEW.name);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION register_project_scope() FROM PUBLIC;
CREATE TRIGGER project_scope BEFORE INSERT ON project
  FOR EACH ROW EXECUTE FUNCTION register_project_scope();

CREATE TABLE project_foreman (
  tenant_id uuid NOT NULL, project_id uuid NOT NULL, membership_id uuid NOT NULL,
  role "IamRole" NOT NULL DEFAULT 'ENG' CHECK(role='ENG'),
  generation uuid NOT NULL DEFAULT gen_random_uuid(),
  PRIMARY KEY(tenant_id,project_id),
  FOREIGN KEY(tenant_id,project_id) REFERENCES project(tenant_id,id),
  FOREIGN KEY(tenant_id,membership_id,role)
    REFERENCES iam_membership_role(tenant_id,membership_id,role) ON DELETE CASCADE
);
CREATE INDEX project_foreman_member ON project_foreman(tenant_id,membership_id,project_id);
CREATE TABLE project_event (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, project_id uuid NOT NULL,
  actor_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
  kind text NOT NULL CHECK(kind IN ('CREATE','ACTIVATE','ASSIGN_FOREMAN')),
  prior_foreman uuid, next_foreman uuid,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(tenant_id,project_id,version),
  FOREIGN KEY(tenant_id,project_id) REFERENCES project(tenant_id,id),
  FOREIGN KEY(tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id),
  FOREIGN KEY(tenant_id,prior_foreman) REFERENCES iam_membership(tenant_id,id),
  FOREIGN KEY(tenant_id,next_foreman) REFERENCES iam_membership(tenant_id,id)
);
CREATE TABLE project_block (
  tenant_id uuid NOT NULL, project_id uuid NOT NULL, id uuid NOT NULL,
  label text NOT NULL CHECK(btrim(label)<>''),
  PRIMARY KEY(tenant_id,project_id,id),
  FOREIGN KEY(tenant_id,project_id) REFERENCES project(tenant_id,id)
);
CREATE TABLE project_floor (
  tenant_id uuid NOT NULL, project_id uuid NOT NULL, id uuid NOT NULL, block_id uuid NOT NULL,
  label text NOT NULL CHECK(btrim(label)<>''),
  PRIMARY KEY(tenant_id,project_id,id),
  FOREIGN KEY(tenant_id,project_id,block_id) REFERENCES project_block(tenant_id,project_id,id)
);
CREATE TABLE project_zone (
  tenant_id uuid NOT NULL, project_id uuid NOT NULL, id uuid NOT NULL, floor_id uuid NOT NULL,
  label text NOT NULL CHECK(btrim(label)<>''),
  PRIMARY KEY(tenant_id,project_id,id),
  FOREIGN KEY(tenant_id,project_id,floor_id) REFERENCES project_floor(tenant_id,project_id,id)
);
REVOKE ALL ON project,project_event,project_foreman,project_block,project_floor,project_zone
  FROM PUBLIC,foundation_auth,foundation_runtime,foundation_identity;
GRANT SELECT,INSERT ON project,project_event,project_foreman,project_block,project_floor,project_zone TO foundation_auth;
GRANT UPDATE(status,version) ON project TO foundation_auth;
GRANT UPDATE(membership_id,generation) ON project_foreman TO foundation_auth;
COMMIT;
