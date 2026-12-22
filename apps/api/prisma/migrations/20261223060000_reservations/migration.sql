BEGIN;
CREATE TABLE supply_reservation_event (
 tenant_id uuid NOT NULL, id uuid NOT NULL, line_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
 hold_id uuid NOT NULL, fact_id uuid NOT NULL, move_id uuid, kind text NOT NULL CHECK(kind IN ('RESERVE','RELEASE','EXPIRE','DISPATCH')),
 expires_at timestamptz NOT NULL CHECK(isfinite(expires_at)), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,line_id,version), UNIQUE(tenant_id,fact_id), UNIQUE(tenant_id,move_id),
 FOREIGN KEY(tenant_id,line_id) REFERENCES supply_line(tenant_id,id),
 FOREIGN KEY(tenant_id,hold_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,fact_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,move_id) REFERENCES inventory_fact(tenant_id,id),
 CHECK((kind='RESERVE')=(hold_id=fact_id)),CHECK((kind='DISPATCH')=(move_id IS NOT NULL))
);
CREATE INDEX reservation_hold ON supply_reservation_event(tenant_id,hold_id);
CREATE INDEX reservation_due ON supply_reservation_event(tenant_id,expires_at) WHERE kind='RESERVE';
CREATE VIEW supply_hold AS
 SELECT e.tenant_id,e.line_id,e.hold_id,e.expires_at,h.from_id AS location_id,h.asset_id,h.quantity AS original,
 h.quantity-coalesce(sum(f.quantity),0) AS remaining,
 coalesce(sum(f.quantity) FILTER(WHERE x.kind='DISPATCH'),0) AS dispatched,
 bool_or(x.kind='EXPIRE') IS TRUE AS expired
 FROM supply_reservation_event e JOIN inventory_fact h ON h.tenant_id=e.tenant_id AND h.id=e.hold_id
 LEFT JOIN supply_reservation_event x ON x.tenant_id=e.tenant_id AND x.hold_id=e.hold_id AND x.kind<>'RESERVE'
 LEFT JOIN inventory_fact f ON f.tenant_id=x.tenant_id AND f.id=x.fact_id
 WHERE e.kind='RESERVE' GROUP BY e.tenant_id,e.line_id,e.hold_id,e.expires_at,h.from_id,h.asset_id,h.quantity;

CREATE FUNCTION supply_apply_reservation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE b supply_balance%ROWTYPE; f inventory_fact%ROWTYPE; h supply_hold%ROWTYPE; v integer;
BEGIN
 PERFORM 1 FROM supply_line WHERE tenant_id=NEW.tenant_id AND id=NEW.line_id FOR UPDATE;
 SELECT * INTO STRICT b FROM supply_balance WHERE tenant_id=NEW.tenant_id AND id=NEW.line_id;
 SELECT coalesce(max(version),0) INTO v FROM supply_progress WHERE tenant_id=NEW.tenant_id AND line_id=NEW.line_id;
 SELECT * INTO STRICT f FROM inventory_fact WHERE tenant_id=NEW.tenant_id AND id=NEW.fact_id;
 IF b.state<>'APPROVED' OR v+1<>NEW.version OR f.material_id<>b.material_id OR f.unit_id<>b.unit_id OR NOT EXISTS(
 SELECT 1 FROM stock_location l JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.warehouse_id=l.warehouse_id
 WHERE l.tenant_id=b.tenant_id AND r.id=b.request_id AND l.id=f.from_id AND l.active AND l.kind IN ('ZONE','TEMP')
 ) THEN RAISE EXCEPTION 'invalid reservation basis' USING ERRCODE='23514'; END IF;
 IF NEW.kind='RESERVE' THEN
  IF f.kind<>'HOLD' OR NEW.expires_at<=NEW.recorded_at THEN RAISE EXCEPTION 'invalid hold' USING ERRCODE='23514'; END IF;
  b.reserved:=b.reserved+f.quantity;
 ELSE
  SELECT * INTO STRICT h FROM supply_hold WHERE tenant_id=NEW.tenant_id AND line_id=NEW.line_id AND hold_id=NEW.hold_id;
  IF f.kind<>'RELEASE' OR f.hold_id IS DISTINCT FROM h.hold_id OR h.expires_at<>NEW.expires_at OR f.quantity>h.remaining
    OR (NEW.kind='EXPIRE')<>(h.expires_at<=NEW.recorded_at) OR (NEW.kind='EXPIRE' AND f.quantity<>h.remaining)
  THEN RAISE EXCEPTION 'invalid release' USING ERRCODE='23514'; END IF;
  b.reserved:=b.reserved-f.quantity;
  IF NEW.kind='DISPATCH' THEN
   IF NOT EXISTS(SELECT 1 FROM inventory_fact m JOIN stock_location l ON l.tenant_id=m.tenant_id AND l.id=m.to_id JOIN stock_location s ON s.tenant_id=m.tenant_id AND s.id=m.from_id WHERE m.tenant_id=f.tenant_id AND m.id=NEW.move_id AND m.document_id=f.document_id AND m.kind='MOVE' AND m.material_id=f.material_id AND m.asset_id IS NOT DISTINCT FROM f.asset_id AND m.quantity=f.quantity AND m.from_id=f.from_id AND l.kind='TRANSIT' AND l.warehouse_id=s.warehouse_id)
   THEN RAISE EXCEPTION 'missing transit' USING ERRCODE='23514'; END IF;
   b.transit:=b.transit+f.quantity;
  END IF;
 END IF;
 INSERT INTO supply_progress(tenant_id,line_id,version,reserved,transit,received,usable,consumed)
 VALUES(NEW.tenant_id,NEW.line_id,NEW.version,b.reserved,b.transit,b.received,b.usable,b.consumed);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION supply_apply_reservation() FROM PUBLIC;
CREATE TRIGGER supply_apply_reservation BEFORE INSERT ON supply_reservation_event FOR EACH ROW EXECUTE FUNCTION supply_apply_reservation();
REVOKE ALL ON supply_reservation_event,supply_hold FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON supply_reservation_event TO foundation_auth;
GRANT SELECT ON supply_hold TO foundation_auth;
CREATE VIEW supply_reservable AS SELECT b.*,coalesce(v.version,0) AS version,b.outstanding-b.reserved AS shortage FROM supply_balance b
 LEFT JOIN LATERAL (SELECT version FROM supply_progress WHERE tenant_id=b.tenant_id AND line_id=b.id ORDER BY version DESC LIMIT 1) v ON true;
GRANT SELECT ON supply_reservable TO foundation_auth;
COMMIT;