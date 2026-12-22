BEGIN;
ALTER TABLE work_submission ADD UNIQUE(tenant_id,project_id,assignment_id,id);
CREATE TABLE consumption_report (
 tenant_id uuid NOT NULL,id uuid NOT NULL,project_id uuid NOT NULL,assignment_id uuid NOT NULL,submission_id uuid NOT NULL,
 location_id uuid NOT NULL,material_id uuid NOT NULL,source_id uuid,allocation_id uuid,
 author_id uuid NOT NULL REFERENCES iam_user(id), quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 norm_id uuid,allowance numeric CHECK(allowance>=0),reason text,repeat_work boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,allocation_id),
 FOREIGN KEY(tenant_id,project_id,assignment_id,submission_id) REFERENCES work_submission(tenant_id,project_id,assignment_id,id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id),
 FOREIGN KEY(tenant_id,material_id,norm_id) REFERENCES material_norm(tenant_id,material_id,id),
 FOREIGN KEY(tenant_id,source_id) REFERENCES brigade_allocation(tenant_id,id),
 FOREIGN KEY(tenant_id,allocation_id) REFERENCES brigade_allocation(tenant_id,id)
);
CREATE INDEX consumption_work ON consumption_report(tenant_id,project_id,assignment_id,material_id);
CREATE TABLE consumption_event (
 tenant_id uuid NOT NULL,id uuid NOT NULL,report_id uuid NOT NULL,version integer NOT NULL CHECK(version>1),
 kind text NOT NULL CHECK(kind IN ('VERIFY','PRESENT','CLARIFY','RESOLVE')),actor_id uuid NOT NULL REFERENCES iam_user(id),
 quantity numeric NOT NULL CHECK(quantity>=0 AND quantity<'Infinity'::numeric),reason text,release_id uuid,fact_id uuid,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,report_id,version),UNIQUE(tenant_id,release_id),UNIQUE(tenant_id,fact_id),
 FOREIGN KEY(tenant_id,report_id) REFERENCES consumption_report(tenant_id,id),
 FOREIGN KEY(tenant_id,release_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,fact_id) REFERENCES inventory_fact(tenant_id,id),
 CHECK((kind='VERIFY' AND quantity>0 AND release_id IS NOT NULL AND fact_id IS NOT NULL) OR
 (kind='PRESENT' AND quantity>0 AND release_id IS NOT NULL AND fact_id IS NULL AND reason IS NOT NULL) OR (kind NOT IN ('VERIFY','PRESENT') AND quantity=0 AND reason IS NOT NULL AND release_id IS NULL AND fact_id IS NULL))
);
CREATE VIEW consumption_balance AS
 SELECT r.*,q.version,q.posted,q.released,r.quantity-q.posted-q.released AS remaining,q.resolved,q.last_kind,q.note,
 greatest(q.posted-r.allowance,0) AS excess
 FROM consumption_report r CROSS JOIN LATERAL (
 SELECT coalesce(max(e.version),1) AS version,coalesce(sum(e.quantity) FILTER(WHERE e.kind='VERIFY'),0) AS posted,coalesce(sum(e.quantity) FILTER(WHERE e.kind='PRESENT'),0) AS released,
 coalesce(bool_or(e.kind='RESOLVE'),false) AS resolved,
 (array_agg(e.kind ORDER BY version DESC))[1] AS last_kind,(array_agg(e.reason ORDER BY version DESC))[1] AS note
 FROM consumption_event e WHERE e.tenant_id=r.tenant_id AND e.report_id=r.id) q;
CREATE OR REPLACE VIEW brigade_segment AS
 SELECT a.*,x.line_id,x.segment,CASE WHEN a.kind='REQUEST' THEN a.quantity ELSE a.quantity-coalesce(q.used,0)-coalesce(c.posted+c.released,0) END AS remaining
 FROM brigade_allocation a JOIN project_assignment x ON x.tenant_id=a.tenant_id AND x.project_id=a.project_id AND x.id=a.assignment_id
 LEFT JOIN LATERAL (SELECT sum(quantity) AS used FROM brigade_allocation u WHERE u.tenant_id=a.tenant_id AND u.source_id=a.id AND u.release_id IS NOT NULL) q ON true
 LEFT JOIN consumption_balance c ON c.tenant_id=a.tenant_id AND c.allocation_id=a.id
 WHERE a.hold_id IS NOT NULL OR (a.kind='REQUEST' AND NOT EXISTS(SELECT 1 FROM brigade_allocation e WHERE e.tenant_id=a.tenant_id AND e.request_id=a.id));
CREATE FUNCTION consumption_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE r consumption_balance%ROWTYPE;
BEGIN
 SELECT * INTO STRICT r FROM consumption_balance WHERE tenant_id=NEW.tenant_id AND id=NEW.report_id;
 IF NEW.actor_id=r.author_id OR NEW.version<>r.version+1 OR NEW.quantity>r.remaining OR
 (NEW.kind='PRESENT' AND NOT EXISTS(SELECT 1 FROM brigade_allocation a JOIN inventory_fact h ON h.tenant_id=a.tenant_id AND h.hold_id=a.hold_id WHERE a.tenant_id=r.tenant_id AND a.id=r.allocation_id AND h.id=NEW.release_id AND h.quantity=NEW.quantity AND h.kind='RELEASE')) OR
 (NEW.kind='VERIFY' AND NOT EXISTS(
 SELECT 1 FROM brigade_allocation a JOIN inventory_fact h ON h.tenant_id=a.tenant_id AND h.hold_id=a.hold_id
 JOIN inventory_fact f ON f.tenant_id=h.tenant_id AND f.document_id=h.document_id
 WHERE a.tenant_id=r.tenant_id AND a.id=r.allocation_id AND a.kind='EXPENSE' AND a.assignment_id=r.assignment_id
 AND h.id=NEW.release_id AND h.kind='RELEASE' AND h.quantity=NEW.quantity AND f.id=NEW.fact_id AND f.kind='CONSUMPTION'
 AND f.quantity=NEW.quantity AND f.material_id=r.material_id AND f.from_id=r.location_id))
 THEN RAISE EXCEPTION 'invalid consumption' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION consumption_guard() FROM PUBLIC;
CREATE TRIGGER consumption_guard BEFORE INSERT ON consumption_event FOR EACH ROW EXECUTE FUNCTION consumption_guard();
REVOKE ALL ON consumption_report,consumption_event,consumption_balance FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON consumption_report,consumption_event TO foundation_auth;
GRANT SELECT ON consumption_balance TO foundation_auth;
COMMIT;
