BEGIN;
CREATE TABLE brigade_allocation (
 tenant_id uuid NOT NULL,id uuid NOT NULL,project_id uuid NOT NULL,location_id uuid NOT NULL,
 material_id uuid NOT NULL,asset_id uuid,assignment_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('ALLOCATE','REASSIGN','RELEASE','EXPENSE','REQUEST','APPROVE','REJECT')),
 quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 actor_id uuid NOT NULL,source_id uuid,request_id uuid,reason text,hold_id uuid,release_id uuid,
 version integer NOT NULL CHECK(version>0),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,hold_id),UNIQUE(tenant_id,release_id),UNIQUE(tenant_id,request_id),
 FOREIGN KEY(tenant_id,project_id,assignment_id) REFERENCES project_assignment(tenant_id,project_id,id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id),
 FOREIGN KEY(tenant_id,source_id) REFERENCES brigade_allocation(tenant_id,id),
 FOREIGN KEY(tenant_id,request_id) REFERENCES brigade_allocation(tenant_id,id),
 FOREIGN KEY(tenant_id,hold_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,release_id) REFERENCES inventory_fact(tenant_id,id),
 CHECK((kind IN ('APPROVE','REJECT'))=(request_id IS NOT NULL)),
 CHECK((kind NOT IN ('REQUEST','REJECT','RELEASE'))=(hold_id IS NOT NULL)),
 CHECK((source_id IS NOT NULL AND kind NOT IN ('REQUEST','REJECT'))=(release_id IS NOT NULL))
);
CREATE INDEX allocation_position ON brigade_allocation(tenant_id,location_id,material_id);
CREATE INDEX allocation_source ON brigade_allocation(tenant_id,source_id);
CREATE VIEW brigade_segment AS
 SELECT a.*,x.line_id,x.segment,CASE WHEN a.kind='REQUEST' THEN a.quantity ELSE a.quantity-coalesce(q.used,0) END AS remaining
 FROM brigade_allocation a JOIN project_assignment x ON x.tenant_id=a.tenant_id AND x.project_id=a.project_id AND x.id=a.assignment_id
 LEFT JOIN LATERAL (SELECT sum(quantity) AS used FROM brigade_allocation u WHERE u.tenant_id=a.tenant_id AND u.source_id=a.id AND u.release_id IS NOT NULL) q ON true
 WHERE a.hold_id IS NOT NULL OR (a.kind='REQUEST' AND NOT EXISTS(SELECT 1 FROM brigade_allocation e WHERE e.tenant_id=a.tenant_id AND e.request_id=a.id));
CREATE FUNCTION brigade_allocation_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM stock_location l JOIN project_assignment a ON a.tenant_id=l.tenant_id AND a.project_id=l.project_id AND a.brigade_id=l.brigade_id
 WHERE l.tenant_id=NEW.tenant_id AND l.id=NEW.location_id AND l.kind='BRIGADE' AND l.active AND a.project_id=NEW.project_id AND a.id=NEW.assignment_id)
 THEN RAISE EXCEPTION 'invalid custody' USING ERRCODE='23514'; END IF;
 IF NEW.hold_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact f WHERE f.tenant_id=NEW.tenant_id AND f.id=NEW.hold_id AND f.kind='HOLD' AND f.from_id=NEW.location_id AND f.material_id=NEW.material_id AND f.asset_id IS NOT DISTINCT FROM NEW.asset_id AND f.quantity=NEW.quantity)
 THEN RAISE EXCEPTION 'invalid allocation hold' USING ERRCODE='23514'; END IF;
 IF NEW.release_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM brigade_segment a JOIN inventory_fact f ON f.tenant_id=a.tenant_id AND f.hold_id=a.hold_id WHERE a.tenant_id=NEW.tenant_id AND a.id=NEW.source_id AND a.kind<>'EXPENSE' AND a.remaining>=NEW.quantity AND f.id=NEW.release_id AND f.kind='RELEASE' AND f.quantity=NEW.quantity AND a.location_id=NEW.location_id AND a.material_id=NEW.material_id AND a.asset_id IS NOT DISTINCT FROM NEW.asset_id)
 THEN RAISE EXCEPTION 'invalid allocation release' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION brigade_allocation_guard() FROM PUBLIC;
CREATE TRIGGER brigade_allocation_guard BEFORE INSERT ON brigade_allocation FOR EACH ROW EXECUTE FUNCTION brigade_allocation_guard();
REVOKE ALL ON brigade_allocation,brigade_segment FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON brigade_allocation TO foundation_auth;
GRANT SELECT ON brigade_segment TO foundation_auth;
COMMIT;
