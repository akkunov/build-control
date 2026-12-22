BEGIN;
CREATE TABLE supply_request (
 tenant_id uuid NOT NULL,id uuid NOT NULL,project_id uuid NOT NULL,assignment_id uuid,
 recipient_id uuid NOT NULL,warehouse_id uuid NOT NULL,due date NOT NULL CHECK(isfinite(due)),
 priority text NOT NULL CHECK(btrim(priority)<>''), reason text NOT NULL CHECK(btrim(reason)<>''),
 author_id uuid NOT NULL, submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id),
 FOREIGN KEY(tenant_id,author_id) REFERENCES iam_membership(tenant_id,user_id),
 FOREIGN KEY(tenant_id,project_id) REFERENCES project(tenant_id,id),
 FOREIGN KEY(tenant_id,project_id,assignment_id) REFERENCES project_assignment(tenant_id,project_id,id),
 FOREIGN KEY(tenant_id,recipient_id) REFERENCES project_brigade(tenant_id,id),
 FOREIGN KEY(tenant_id,warehouse_id) REFERENCES storage_warehouse(tenant_id,id)
);
CREATE INDEX supply_scope ON supply_request(tenant_id,project_id,assignment_id);
CREATE TABLE supply_line (
 tenant_id uuid NOT NULL, request_id uuid NOT NULL, id uuid NOT NULL, need_id uuid NOT NULL,
 material_id uuid NOT NULL, unit_id uuid NOT NULL,quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,request_id,material_id),
 FOREIGN KEY(tenant_id,request_id) REFERENCES supply_request(tenant_id,id),
 FOREIGN KEY(tenant_id,need_id) REFERENCES material_need(tenant_id,id),
 FOREIGN KEY(tenant_id,material_id,unit_id) REFERENCES catalog_material(tenant_id,id,unit_id)
);
CREATE TABLE supply_event (
 tenant_id uuid NOT NULL,request_id uuid NOT NULL,id uuid NOT NULL,actor_id uuid NOT NULL,
 version integer NOT NULL CHECK(version>0), reason text NOT NULL CHECK(btrim(reason)<>''),
 state text NOT NULL CHECK(state IN ('SUBMITTED','REVIEW','APPROVED','REJECTED','NEEDS_REVISION','CANCELED_REMAINDER')),
 evidence jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,request_id,version), UNIQUE(tenant_id,id),
 FOREIGN KEY(tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id),
 FOREIGN KEY(tenant_id,request_id) REFERENCES supply_request(tenant_id,id)
);
CREATE VIEW supply_current AS SELECT DISTINCT ON (tenant_id,request_id) * FROM supply_event ORDER BY tenant_id,request_id,version DESC;
-- Only supply owners can bind downstream facts. A reservation is a subset of open commitments.
CREATE TABLE supply_progress (
 tenant_id uuid NOT NULL,line_id uuid NOT NULL,version integer NOT NULL CHECK(version>0),
 reserved numeric NOT NULL,transit numeric NOT NULL,received numeric NOT NULL,usable numeric NOT NULL,consumed numeric NOT NULL,
 CHECK(least(reserved,transit,received,usable,consumed)>=0 AND reserved+transit+received<'Infinity'::numeric AND usable+consumed<=received),
 PRIMARY KEY(tenant_id,line_id,version), FOREIGN KEY(tenant_id,line_id) REFERENCES supply_line(tenant_id,id)
);
CREATE VIEW supply_balance AS SELECT l.*,r.project_id,r.assignment_id,n.line_id AS plan_line,n.quantity AS planned,
 c.state,coalesce(f.reserved,0) AS reserved,coalesce(f.transit,0) AS transit,coalesce(f.received,0) AS received,
 coalesce(f.usable,0) AS usable,coalesce(f.consumed,0) AS consumed,
 CASE WHEN c.state='APPROVED' THEN l.quantity-coalesce(f.transit+f.received,0) ELSE 0 END AS outstanding
 FROM supply_line l JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.id=l.request_id
 JOIN material_need n ON n.tenant_id=l.tenant_id AND n.id=l.need_id
 JOIN supply_current c ON c.tenant_id=l.tenant_id AND c.request_id=l.request_id
 LEFT JOIN LATERAL(SELECT * FROM supply_progress WHERE tenant_id=l.tenant_id AND line_id=l.id ORDER BY version DESC LIMIT 1) f ON true;
REVOKE ALL ON supply_request,supply_line,supply_event,supply_current,supply_progress,supply_balance FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON supply_request,supply_line,supply_event TO foundation_auth;
GRANT SELECT ON supply_current,supply_balance TO foundation_auth;
CREATE FUNCTION supply_references() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NEW.state='SUBMITTED' THEN
  INSERT INTO catalog_material_reference SELECT tenant_id,material_id,'REQUEST',request_id FROM supply_line WHERE tenant_id=NEW.tenant_id AND request_id=NEW.request_id;
 ELSIF NEW.state IN ('NEEDS_REVISION','REJECTED','CANCELED_REMAINDER') THEN
  DELETE FROM catalog_material_reference WHERE tenant_id=NEW.tenant_id AND kind='REQUEST' AND source_id=NEW.request_id;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION supply_references() FROM PUBLIC;
CREATE TRIGGER supply_references AFTER INSERT ON supply_event FOR EACH ROW EXECUTE FUNCTION supply_references();
CREATE FUNCTION supply_progress_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supply_balance WHERE tenant_id=NEW.tenant_id AND id=NEW.line_id AND state='APPROVED' AND NEW.reserved+NEW.transit+NEW.received<=quantity) THEN
 RAISE EXCEPTION 'invalid supply progress' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER supply_progress_guard BEFORE INSERT ON supply_progress FOR EACH ROW EXECUTE FUNCTION supply_progress_guard();
COMMIT;
