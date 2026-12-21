BEGIN;
CREATE TABLE project_brigade (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'crew' CHECK (kind='crew'),
  label text NOT NULL CHECK (btrim(label)<>''),
  leader_id uuid NOT NULL,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY(tenant_id,leader_id) REFERENCES iam_membership(tenant_id,id),
  FOREIGN KEY(tenant_id,kind,id) REFERENCES access_resource(tenant_id,kind,id)
);
CREATE FUNCTION register_brigade_scope() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO public.access_resource(tenant_id,kind,id,label)
    VALUES(NEW.tenant_id,'crew',NEW.id,NEW.label);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION register_brigade_scope() FROM PUBLIC;
CREATE TRIGGER brigade_scope BEFORE INSERT ON project_brigade
  FOR EACH ROW EXECUTE FUNCTION register_brigade_scope();

CREATE TABLE project_assignment (
  tenant_id uuid NOT NULL, project_id uuid NOT NULL, id uuid NOT NULL,
  brigade_id uuid NOT NULL, line_id uuid NOT NULL, revision integer NOT NULL,
  unit_scale smallint NOT NULL,
  segment text NOT NULL CHECK (btrim(segment)<>''),
  quantity numeric NOT NULL CHECK (quantity>0 AND quantity<'Infinity'::numeric AND scale(quantity)<=unit_scale),
  accepted numeric NOT NULL DEFAULT 0 CHECK(accepted>=0 AND accepted<=quantity AND scale(accepted)<=unit_scale),
  deadline date NOT NULL CHECK (isfinite(deadline)),
  description text NOT NULL CHECK (btrim(description)<>''),
  PRIMARY KEY(tenant_id,project_id,id),
  FOREIGN KEY(tenant_id,brigade_id) REFERENCES project_brigade(tenant_id,id),
  FOREIGN KEY(tenant_id,project_id,line_id,revision) REFERENCES project_plan_revision(tenant_id,project_id,line_id,revision),
  FOREIGN KEY(tenant_id,project_id,line_id,unit_scale) REFERENCES project_plan_line(tenant_id,project_id,id,unit_scale)
);
CREATE UNIQUE INDEX assignment_physical_segment ON project_assignment(tenant_id,project_id,line_id,work_key(segment));
CREATE TABLE project_assignment_event (
  tenant_id uuid NOT NULL, project_id uuid NOT NULL, assignment_id uuid NOT NULL,
  id uuid NOT NULL UNIQUE, actor_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
  state text NOT NULL CHECK(state IN ('ASSIGNED','ACKNOWLEDGED','IN_PROGRESS')),
  obstacle text CHECK(btrim(obstacle)<>''),
  occurred_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
  PRIMARY KEY(tenant_id,project_id,assignment_id,version),
  FOREIGN KEY(tenant_id,project_id,assignment_id) REFERENCES project_assignment(tenant_id,project_id,id),
  FOREIGN KEY(tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id)
);
REVOKE ALL ON project_brigade,project_assignment,project_assignment_event FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON project_brigade,project_assignment_event TO foundation_auth;
GRANT SELECT,INSERT(tenant_id,project_id,id,brigade_id,line_id,revision,unit_scale,segment,quantity,deadline,description) ON project_assignment TO foundation_auth;
COMMIT;
