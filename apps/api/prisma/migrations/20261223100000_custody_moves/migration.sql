BEGIN;
CREATE TABLE custody_move (
 tenant_id uuid NOT NULL, id uuid NOT NULL, hold_id uuid NOT NULL, target_id uuid NOT NULL, transit_id uuid NOT NULL,
 line_id uuid, sender_id uuid NOT NULL, recipient_id uuid NOT NULL, document text NOT NULL CHECK (btrim(document)<>''),
 reason text NOT NULL CHECK(btrim(reason)<>''), approval text NOT NULL CHECK(approval IN ('NONE','ENG','DIR')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,hold_id), UNIQUE(tenant_id,document),
 FOREIGN KEY(tenant_id,hold_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,target_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,transit_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,line_id) REFERENCES supply_line(tenant_id,id),
 FOREIGN KEY(tenant_id,sender_id) REFERENCES iam_membership(tenant_id,id),
 FOREIGN KEY(tenant_id,recipient_id) REFERENCES iam_membership(tenant_id,id),
 CHECK(sender_id<>recipient_id AND target_id<>transit_id AND (approval='DIR')=(line_id IS NOT NULL))
);
CREATE TABLE custody_step (
 tenant_id uuid NOT NULL, id uuid NOT NULL, move_id uuid NOT NULL, version integer NOT NULL CHECK(version>1),
 kind text NOT NULL CHECK(kind IN ('AUTHORIZE','VOID','SHIP','ACCEPT','ISOLATE')),
 actor_id uuid NOT NULL, document text NOT NULL CHECK(btrim(document)<>''), reason text NOT NULL,
 fact_id uuid, release_id uuid, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,move_id,version), UNIQUE(tenant_id,move_id,document),
 UNIQUE(tenant_id,fact_id), UNIQUE(tenant_id,release_id),
 FOREIGN KEY(tenant_id,move_id) REFERENCES custody_move(tenant_id,id),
 FOREIGN KEY(tenant_id,fact_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,release_id) REFERENCES inventory_fact(tenant_id,id),
 CHECK((kind IN ('VOID','SHIP'))=(release_id IS NOT NULL)),
 CHECK((kind IN ('SHIP','ACCEPT','ISOLATE'))=(fact_id IS NOT NULL))
);
CREATE VIEW custody_state AS SELECT m.*,h.from_id,h.material_id,h.unit_id,h.asset_id,h.quantity,
 s.version,s.approved,s.shipped,s.canceled,s.received,s.damaged,h.quantity-s.received-s.damaged AS remaining
 FROM custody_move m JOIN inventory_fact h ON h.tenant_id=m.tenant_id AND h.id=m.hold_id
 CROSS JOIN LATERAL (SELECT coalesce(max(e.version),1) AS version,
 bool_or(e.kind='AUTHORIZE') IS TRUE AS approved,bool_or(e.kind='SHIP') IS TRUE AS shipped,bool_or(e.kind='VOID') IS TRUE AS canceled,
 coalesce(sum(f.quantity) FILTER(WHERE e.kind='ACCEPT'),0) AS received,
 coalesce(sum(f.quantity) FILTER(WHERE e.kind='ISOLATE'),0) AS damaged
 FROM custody_step e LEFT JOIN inventory_fact f ON f.tenant_id=e.tenant_id AND f.id=e.fact_id
 WHERE e.tenant_id=m.tenant_id AND e.move_id=m.id) s;
CREATE FUNCTION custody_open() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE h inventory_fact%ROWTYPE;
BEGIN
 SELECT * INTO STRICT h FROM inventory_fact WHERE tenant_id=NEW.tenant_id AND id=NEW.hold_id AND kind='HOLD';
 IF h.from_id IN (NEW.transit_id,NEW.target_id) THEN RAISE check_violation; END IF;
 INSERT INTO storage_blocker(tenant_id,location_id,kind,source_id)
 SELECT NEW.tenant_id,x,'TRANSFER',NEW.id FROM unnest(ARRAY[h.from_id,NEW.transit_id,NEW.target_id]) x;
 RETURN NEW;
END $$;
CREATE FUNCTION custody_apply() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE m custody_state%ROWTYPE; f inventory_fact%ROWTYPE; b supply_reservable%ROWTYPE;
BEGIN
 PERFORM 1 FROM custody_move WHERE tenant_id=NEW.tenant_id AND id=NEW.move_id FOR UPDATE;
 SELECT * INTO STRICT m FROM custody_state WHERE tenant_id=NEW.tenant_id AND id=NEW.move_id;
 IF m.version+1<>NEW.version OR m.canceled OR m.remaining<=0
 OR m.shipped<>(NEW.kind IN ('ACCEPT','ISOLATE'))
 OR (NEW.kind='AUTHORIZE' AND (m.approved OR m.approval='NONE'))
 OR (NEW.kind='SHIP' AND NOT m.approved AND m.approval<>'NONE') THEN RAISE check_violation; END IF;
 IF NEW.release_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact WHERE tenant_id=m.tenant_id AND id=NEW.release_id AND kind='RELEASE' AND hold_id=m.hold_id AND quantity=m.quantity) THEN RAISE check_violation; END IF;
 IF NEW.fact_id IS NOT NULL THEN
  SELECT * INTO STRICT f FROM inventory_fact WHERE tenant_id=m.tenant_id AND id=NEW.fact_id AND kind='MOVE';
  IF f.material_id<>m.material_id OR f.asset_id IS DISTINCT FROM m.asset_id OR f.unit_id<>m.unit_id OR f.quantity>m.remaining
  OR (NEW.kind='SHIP' AND (f.from_id<>m.from_id OR f.to_id<>m.transit_id OR f.quantity<>m.quantity))
  OR (m.shipped AND f.from_id<>m.transit_id)
  OR (NEW.kind='ACCEPT' AND f.to_id<>m.target_id)
  OR (NEW.kind='ISOLATE' AND NOT EXISTS (SELECT 1 FROM stock_location a JOIN stock_location b2 USING(tenant_id,warehouse_id)
   WHERE a.tenant_id=m.tenant_id AND a.id=m.target_id AND b2.id=f.to_id AND b2.kind='QUARANTINE')) THEN RAISE check_violation; END IF;
  IF m.line_id IS NOT NULL THEN
   PERFORM 1 FROM supply_line WHERE tenant_id=m.tenant_id AND id=m.line_id FOR UPDATE;
   SELECT * INTO STRICT b FROM supply_reservable WHERE tenant_id=m.tenant_id AND id=m.line_id;
   IF b.material_id<>m.material_id OR (NEW.kind='SHIP' AND (b.state<>'APPROVED' OR b.shortage<f.quantity)) THEN RAISE check_violation; END IF;
   INSERT INTO supply_progress(tenant_id,line_id,version,reserved,transit,received,usable,consumed)
   VALUES(m.tenant_id,m.line_id,b.version+1,b.reserved,b.transit+CASE WHEN m.shipped THEN -f.quantity ELSE f.quantity END,
    b.received+CASE WHEN m.shipped THEN f.quantity ELSE 0 END,b.usable+CASE WHEN NEW.kind='ACCEPT' THEN f.quantity ELSE 0 END,b.consumed);
  END IF;
 END IF;
 IF NEW.kind='VOID' OR (m.shipped AND f.quantity=m.remaining) THEN
  DELETE FROM storage_blocker WHERE tenant_id=m.tenant_id AND source_id=m.id AND kind='TRANSFER';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION custody_open(),custody_apply() FROM PUBLIC;
CREATE TRIGGER custody_open AFTER INSERT ON custody_move FOR EACH ROW EXECUTE FUNCTION custody_open();
CREATE TRIGGER custody_apply BEFORE INSERT ON custody_step FOR EACH ROW EXECUTE FUNCTION custody_apply();
REVOKE ALL ON custody_move,custody_step,custody_state FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON custody_move,custody_step TO foundation_auth;
GRANT SELECT ON custody_state TO foundation_auth;
COMMIT;
