BEGIN;
CREATE TABLE stock_case (
 tenant_id uuid NOT NULL,id uuid NOT NULL,location_id uuid NOT NULL,material_id uuid NOT NULL,
 unit_id uuid NOT NULL,asset_id uuid,category text NOT NULL CHECK(category IN ('SHORTAGE','SURPLUS','DAMAGE','DOCUMENT')),
 quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 reporter_id uuid NOT NULL REFERENCES iam_user(id),holder_id uuid NOT NULL REFERENCES iam_user(id),
 document text NOT NULL CHECK(btrim(document)<>''),reason text NOT NULL,evidence text NOT NULL,
 hold_id uuid,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,hold_id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,material_id,unit_id) REFERENCES catalog_material(tenant_id,id,unit_id),
 FOREIGN KEY(tenant_id,hold_id) REFERENCES inventory_fact(tenant_id,id),
 CHECK((category<>'SURPLUS')=(hold_id IS NOT NULL))
);
CREATE UNIQUE INDEX stock_case_document ON stock_case(tenant_id,lower(btrim(document)),location_id,material_id,asset_id) NULLS NOT DISTINCT;
CREATE TABLE stock_case_event (
 tenant_id uuid NOT NULL,case_id uuid NOT NULL,id uuid NOT NULL,version integer NOT NULL CHECK(version>=2),
 action text NOT NULL CHECK(action IN ('INVESTIGATE','APPROVE','RETURN','POST_CASE','CLOSE_CASE')),
 actor_id uuid NOT NULL REFERENCES iam_user(id),document text NOT NULL,reason text NOT NULL,evidence text,
 resolution text CHECK(resolution IN ('FOUND','RELOCATE','WRITE_OFF','ADJUST','REVERSE','QUARANTINE','DISMISS')),
 stock_version integer,original_id uuid,target_id uuid,release_id uuid,fact_id uuid,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,case_id,version), UNIQUE(tenant_id,id), UNIQUE(tenant_id,fact_id), UNIQUE(tenant_id,release_id),
 FOREIGN KEY(tenant_id,case_id) REFERENCES stock_case(tenant_id,id),
 FOREIGN KEY(tenant_id,original_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,target_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,release_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,fact_id) REFERENCES inventory_fact(tenant_id,id),
 CHECK((action='INVESTIGATE')=(resolution IS NOT NULL)),
 CHECK((action='INVESTIGATE')=(evidence IS NOT NULL)),
 CHECK((action='INVESTIGATE')=(stock_version IS NOT NULL)),
 CHECK(action='POST_CASE' OR (release_id IS NULL AND fact_id IS NULL))
);
CREATE UNIQUE INDEX stock_case_post ON stock_case_event(tenant_id,case_id) WHERE action='POST_CASE';
CREATE VIEW stock_case_state AS
 SELECT c.*,coalesce(e.version,1) AS version,p.actor_id AS investigator,p.stock_version,p.resolution,p.target_id,p.original_id,
 CASE e.action WHEN 'INVESTIGATE' THEN CASE WHEN p.resolution IN ('WRITE_OFF','ADJUST','REVERSE') THEN 'ESCALATED' ELSE 'INVESTIGATING' END
 WHEN 'APPROVE' THEN 'RESOLUTION_APPROVED' WHEN 'POST_CASE' THEN 'RESOLVED' WHEN 'CLOSE_CASE' THEN 'CLOSED' ELSE 'OPEN' END AS stage
 FROM stock_case c
 LEFT JOIN LATERAL (SELECT version,action FROM stock_case_event WHERE tenant_id=c.tenant_id AND case_id=c.id ORDER BY version DESC LIMIT 1)e ON true
 LEFT JOIN LATERAL (SELECT actor_id,stock_version,resolution,target_id,original_id FROM stock_case_event WHERE tenant_id=c.tenant_id AND case_id=c.id AND action='INVESTIGATE' ORDER BY version DESC LIMIT 1)p ON e.action<>'RETURN';
CREATE FUNCTION stock_case_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE s stock_case_state%ROWTYPE;
BEGIN
 IF TG_TABLE_NAME='stock_case' THEN
  IF NEW.hold_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact f WHERE f.tenant_id=NEW.tenant_id AND f.id=NEW.hold_id AND f.kind='HOLD' AND f.from_id=NEW.location_id AND f.material_id=NEW.material_id AND f.asset_id IS NOT DISTINCT FROM NEW.asset_id AND f.quantity=NEW.quantity) THEN RAISE check_violation; END IF;
  INSERT INTO storage_blocker(tenant_id,location_id,kind,source_id) VALUES(NEW.tenant_id,NEW.location_id,'CUSTODY',NEW.id);
 ELSE
  SELECT * INTO STRICT s FROM stock_case_state WHERE tenant_id=NEW.tenant_id AND id=NEW.case_id;
  IF NEW.version<>s.version+1 OR NOT (CASE NEW.action
   WHEN 'INVESTIGATE' THEN s.stage='OPEN'
   WHEN 'APPROVE' THEN s.stage IN ('ESCALATED','INVESTIGATING') AND NEW.actor_id NOT IN(s.holder_id,s.reporter_id,s.investigator)
   WHEN 'RETURN' THEN s.stage IN ('ESCALATED','INVESTIGATING','RESOLUTION_APPROVED')
   WHEN 'POST_CASE' THEN s.stage='RESOLUTION_APPROVED'
   WHEN 'CLOSE_CASE' THEN s.stage='RESOLVED' END) THEN RAISE check_violation; END IF;
  IF NEW.action='POST_CASE' THEN
   IF (s.hold_id IS NULL)<>(NEW.release_id IS NULL) OR (s.resolution IN ('FOUND','DISMISS'))<>(NEW.fact_id IS NULL)
   OR (s.hold_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact f WHERE f.tenant_id=s.tenant_id AND f.id=NEW.release_id AND f.hold_id=s.hold_id AND f.quantity=s.quantity))
   OR (NEW.fact_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact f WHERE f.tenant_id=s.tenant_id AND f.id=NEW.fact_id AND f.material_id=s.material_id AND f.quantity=s.quantity AND f.asset_id IS NOT DISTINCT FROM s.asset_id AND
    CASE s.resolution WHEN 'WRITE_OFF' THEN f.kind='DISPOSAL' AND f.from_id=s.location_id
     WHEN 'ADJUST' THEN f.kind='RECEIPT' AND f.to_id=s.location_id
     WHEN 'REVERSE' THEN f.kind='CORRECTION' AND f.correction_of=s.original_id AND f.from_id=s.location_id
     ELSE f.kind='MOVE' AND f.from_id=s.location_id AND f.to_id=s.target_id END)) THEN RAISE check_violation; END IF;
  END IF;
  IF NEW.action='CLOSE_CASE' THEN DELETE FROM storage_blocker WHERE tenant_id=s.tenant_id AND source_id=s.id AND kind='CUSTODY'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION stock_case_guard() FROM PUBLIC;
CREATE TRIGGER stock_case_open AFTER INSERT ON stock_case FOR EACH ROW EXECUTE FUNCTION stock_case_guard();
CREATE TRIGGER stock_case_step BEFORE INSERT ON stock_case_event FOR EACH ROW EXECUTE FUNCTION stock_case_guard();
REVOKE ALL ON stock_case,stock_case_event,stock_case_state FROM PUBLIC,foundation_auth,foundation_runtime,foundation_identity;
GRANT SELECT,INSERT ON stock_case,stock_case_event TO foundation_auth;
GRANT SELECT ON stock_case_state TO foundation_auth;
COMMIT;
