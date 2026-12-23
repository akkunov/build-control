BEGIN;
CREATE TABLE equipment_service_event (
 tenant_id uuid NOT NULL,asset_id uuid NOT NULL,id uuid NOT NULL,version integer NOT NULL CHECK(version>0),
 kind text NOT NULL CHECK(kind IN ('SCHEDULE_INSPECTION','REPORT_FAULT','QUARANTINE_ASSET','SEND_SERVICE','RETURN_SERVICE','INSPECT_ASSET','RESTORE_ASSET')),
 actor_id uuid NOT NULL REFERENCES iam_user(id),location_id uuid NOT NULL,inspector_id uuid,
 due date CHECK(isfinite(due)),passed boolean,qualification text,document text NOT NULL,reason text NOT NULL,
 condition text NOT NULL CHECK(condition IN ('UNASSESSED','FAULT','QUARANTINE','SERVICE','AWAITING','FIT','FAILED')),
 fact_id uuid,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,asset_id,version),UNIQUE(tenant_id,id),UNIQUE(tenant_id,fact_id),
 FOREIGN KEY(tenant_id,asset_id) REFERENCES equipment_asset(tenant_id,asset_id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,inspector_id) REFERENCES iam_membership(tenant_id,id),
 FOREIGN KEY(tenant_id,fact_id) REFERENCES inventory_fact(tenant_id,id),
 CHECK((kind='INSPECT_ASSET')=(passed IS NOT NULL)),
 CHECK((kind='SCHEDULE_INSPECTION')=(qualification IS NOT NULL)),
 CHECK(kind<>'SCHEDULE_INSPECTION' OR (inspector_id IS NOT NULL AND due IS NOT NULL)),
 CHECK((kind IN ('QUARANTINE_ASSET','SEND_SERVICE','RETURN_SERVICE','RESTORE_ASSET'))=(fact_id IS NOT NULL))
);
CREATE VIEW equipment_condition AS
 SELECT a.tenant_id,a.asset_id,a.material_id,coalesce(e.version,0) AS version,
 coalesce(e.condition,'UNASSESSED') AS condition,e.inspector_id,e.due,
 coalesce(e.due<(clock_timestamp() AT TIME ZONE 'Asia/Bishkek')::date,false) AS overdue,
 coalesce(e.condition NOT IN ('UNASSESSED','FIT') OR e.due<(clock_timestamp() AT TIME ZONE 'Asia/Bishkek')::date,false) AS blocked
 FROM equipment_asset a LEFT JOIN LATERAL (SELECT * FROM equipment_service_event s WHERE s.tenant_id=a.tenant_id AND s.asset_id=a.asset_id ORDER BY s.version DESC LIMIT 1)e ON true;
CREATE FUNCTION guard_equipment_service() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prior equipment_condition%ROWTYPE;
BEGIN
 SELECT * INTO STRICT prior FROM equipment_condition WHERE tenant_id=NEW.tenant_id AND asset_id=NEW.asset_id;
 IF NEW.version<>prior.version+1 OR (NEW.kind<>'SCHEDULE_INSPECTION' AND NEW.inspector_id IS DISTINCT FROM prior.inspector_id)
 OR (NEW.kind='INSPECT_ASSET' AND NOT EXISTS(SELECT 1 FROM iam_membership WHERE tenant_id=NEW.tenant_id AND id=prior.inspector_id AND user_id=NEW.actor_id AND is_active))
 OR (NEW.kind='SCHEDULE_INSPECTION' AND prior.due IS NOT NULL AND NEW.due>prior.due)
 OR (NEW.kind<>'SCHEDULE_INSPECTION' AND NEW.passed IS NOT TRUE AND NEW.due IS DISTINCT FROM prior.due)
 OR (NEW.fact_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact f WHERE f.tenant_id=NEW.tenant_id AND f.id=NEW.fact_id AND f.asset_id=NEW.asset_id AND f.material_id=prior.material_id AND f.kind='MOVE' AND f.quantity=1 AND f.to_id=NEW.location_id))
 THEN RAISE check_violation; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER equipment_service_guard BEFORE INSERT ON equipment_service_event FOR EACH ROW EXECUTE FUNCTION guard_equipment_service();
REVOKE ALL ON FUNCTION guard_equipment_service() FROM PUBLIC;
REVOKE ALL ON equipment_condition,equipment_service_event FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT ON equipment_condition TO foundation_auth;
GRANT SELECT,INSERT ON equipment_service_event TO foundation_auth;
COMMIT;
