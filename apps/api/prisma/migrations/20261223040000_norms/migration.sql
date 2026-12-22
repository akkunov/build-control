BEGIN;
CREATE TABLE material_norm (
 tenant_id uuid NOT NULL, id uuid NOT NULL, material_id uuid NOT NULL, work_type_id uuid NOT NULL,
 project_id uuid, line_id uuid, revision integer NOT NULL CHECK(revision>0),
 rate numeric NOT NULL CHECK(rate>0 AND rate<'Infinity'::numeric),
 reserve numeric NOT NULL CHECK(reserve>=0 AND reserve<'Infinity'::numeric),
 includes_loss boolean NOT NULL CHECK(NOT includes_loss OR reserve=0),
 actor_id uuid NOT NULL REFERENCES iam_user(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,material_id,id),
 UNIQUE NULLS NOT DISTINCT(tenant_id,material_id,work_type_id,project_id,line_id,revision),
 CHECK(line_id IS NULL OR project_id IS NOT NULL),
 FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id),
 FOREIGN KEY(tenant_id,work_type_id) REFERENCES project_work_type(tenant_id,id),
 FOREIGN KEY(tenant_id,project_id) REFERENCES project(tenant_id,id),
 FOREIGN KEY(tenant_id,project_id,line_id) REFERENCES project_plan_line(tenant_id,project_id,id)
);
CREATE TABLE material_need (
 tenant_id uuid NOT NULL, id uuid NOT NULL, material_id uuid NOT NULL, project_id uuid NOT NULL,
 line_id uuid NOT NULL, plan_revision integer NOT NULL, norm_id uuid, reason text,
 quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 actor_id uuid NOT NULL REFERENCES iam_user(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id),
 CHECK((norm_id IS NULL AND reason IS NOT NULL AND btrim(reason)<>'') OR (norm_id IS NOT NULL AND reason IS NULL)),
 FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id),
 FOREIGN KEY(tenant_id,project_id,line_id,plan_revision) REFERENCES project_plan_revision(tenant_id,project_id,line_id,revision),
 FOREIGN KEY(tenant_id,material_id,norm_id) REFERENCES material_norm(tenant_id,material_id,id)
);
CREATE VIEW effective_material_norm AS
 SELECT DISTINCT ON (l.tenant_id,l.project_id,l.id,n.material_id)
 l.tenant_id,l.project_id,l.id AS line_id,n.material_id,n.id AS norm_id,n.rate,n.reserve
 FROM project_plan_line l JOIN material_norm n ON n.tenant_id=l.tenant_id AND n.work_type_id=l.work_type_id
 AND (n.project_id IS NULL OR n.project_id=l.project_id) AND (n.line_id IS NULL OR n.line_id=l.id)
 ORDER BY l.tenant_id,l.project_id,l.id,n.material_id,(n.line_id IS NOT NULL) DESC,(n.project_id IS NOT NULL) DESC,n.revision DESC;

CREATE TABLE assignment_material_norm (
 tenant_id uuid NOT NULL, project_id uuid NOT NULL, assignment_id uuid NOT NULL, material_id uuid NOT NULL, norm_id uuid NOT NULL,
 PRIMARY KEY(tenant_id,project_id,assignment_id,material_id),
 FOREIGN KEY(tenant_id,project_id,assignment_id) REFERENCES project_assignment(tenant_id,project_id,id),
 FOREIGN KEY(tenant_id,material_id,norm_id) REFERENCES material_norm(tenant_id,material_id,id)
);
CREATE FUNCTION snapshot_assignment_norms() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 INSERT INTO assignment_material_norm
 SELECT e.tenant_id,e.project_id,NEW.id,e.material_id,e.norm_id FROM effective_material_norm e
 JOIN catalog_material m ON m.tenant_id=e.tenant_id AND m.id=e.material_id AND m.active
 WHERE e.tenant_id=NEW.tenant_id AND e.project_id=NEW.project_id AND e.line_id=NEW.line_id;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION snapshot_assignment_norms() FROM PUBLIC;
CREATE TRIGGER snapshot_assignment_norms AFTER INSERT ON project_assignment FOR EACH ROW EXECUTE FUNCTION snapshot_assignment_norms();
REVOKE ALL ON material_norm,material_need,effective_material_norm,assignment_material_norm FROM PUBLIC,foundation_auth,foundation_runtime,foundation_identity;
GRANT SELECT,INSERT ON material_norm,material_need TO foundation_auth;
GRANT SELECT ON effective_material_norm,assignment_material_norm TO foundation_auth;
COMMIT;
