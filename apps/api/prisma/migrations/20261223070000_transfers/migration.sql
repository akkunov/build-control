BEGIN;
CREATE TABLE supply_external (
 tenant_id uuid NOT NULL, id uuid NOT NULL, supplier text NOT NULL, document text NOT NULL,
 reason text NOT NULL, fact_id uuid NOT NULL,
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,fact_id),
 FOREIGN KEY(tenant_id,fact_id) REFERENCES inventory_fact(tenant_id,id)
);
CREATE UNIQUE INDEX supply_external_document ON supply_external(tenant_id,lower(trim(supplier)),lower(trim(document)));
REVOKE ALL ON supply_external FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON supply_external TO foundation_auth;
CREATE TABLE supply_dispatch (
 tenant_id uuid NOT NULL,id uuid NOT NULL,document text NOT NULL CHECK(length(trim(document))>0),
 sender_id uuid NOT NULL,recipient_id uuid NOT NULL,carrier text,
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,document),
 FOREIGN KEY(tenant_id,id) REFERENCES supply_reservation_event(tenant_id,id),
 FOREIGN KEY(tenant_id,recipient_id) REFERENCES project_brigade(tenant_id,id)
);
CREATE TABLE supply_delivery (
 tenant_id uuid NOT NULL,id uuid NOT NULL,dispatch_id uuid NOT NULL,version integer NOT NULL CHECK(version>0),
 kind text NOT NULL CHECK(kind IN ('GOOD','DAMAGED','REFUSE','EXCESS','LOSS','CLOSE','REORDER')),
 quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 actor_id uuid NOT NULL,document text NOT NULL,reason text, fact_id uuid,refusal_id uuid, UNIQUE(tenant_id,refusal_id), FOREIGN KEY(tenant_id,refusal_id) REFERENCES supply_delivery(tenant_id,id), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,dispatch_id,version), UNIQUE(tenant_id,dispatch_id,document), UNIQUE(tenant_id,fact_id),
 FOREIGN KEY(tenant_id,dispatch_id) REFERENCES supply_dispatch(tenant_id,id),
 FOREIGN KEY(tenant_id,fact_id) REFERENCES inventory_fact(tenant_id,id),
 CHECK((kind IN ('GOOD','DAMAGED','LOSS'))=(fact_id IS NOT NULL))
);
CREATE VIEW supply_transfer AS
 SELECT d.*,e.line_id,m.material_id,m.unit_id,m.asset_id,m.to_id AS transit_id,m.quantity AS shipped,
 m.quantity-q.received-q.lost AS remaining,q.*
 FROM supply_dispatch d JOIN supply_reservation_event e ON e.tenant_id=d.tenant_id AND e.id=d.id AND e.kind='DISPATCH'
 JOIN inventory_fact m ON m.tenant_id=e.tenant_id AND m.id=e.move_id
 CROSS JOIN LATERAL (SELECT coalesce(max(version),0) AS version,
 coalesce(sum(quantity) FILTER(WHERE kind IN ('GOOD','DAMAGED')),0) AS received,
 coalesce(sum(quantity) FILTER(WHERE kind='DAMAGED'),0) AS damaged,
 coalesce(sum(quantity) FILTER(WHERE kind='LOSS'),0) AS lost,
 coalesce(sum(quantity) FILTER(WHERE kind IN ('CLOSE','REORDER')),0) AS decided,
 count(*) FILTER(WHERE kind IN ('EXCESS','REFUSE'))::int AS disputes
 FROM supply_delivery WHERE tenant_id=d.tenant_id AND dispatch_id=d.id) q;

-- Loss is settled transit, never receipt or a second reservation on the original line.
CREATE VIEW supply_losses AS SELECT tenant_id,line_id,sum(lost) AS lost,sum(lost-decided) AS pending,sum(damaged) AS damaged,sum(disputes)::int AS disputes FROM supply_transfer GROUP BY tenant_id,line_id;
CREATE OR REPLACE VIEW supply_balance AS SELECT l.*,r.project_id,r.assignment_id,n.line_id AS plan_line,n.quantity AS planned,
 c.state,coalesce(f.reserved,0) AS reserved,coalesce(f.transit,0) AS transit,coalesce(f.received,0) AS received,
 coalesce(f.usable,0) AS usable,coalesce(f.consumed,0) AS consumed,
 CASE WHEN c.state='APPROVED' THEN l.quantity-coalesce(f.transit+f.received,0)-coalesce(x.lost,0) ELSE 0 END AS outstanding
 FROM supply_line l JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.id=l.request_id
 JOIN material_need n ON n.tenant_id=l.tenant_id AND n.id=l.need_id
 JOIN supply_current c ON c.tenant_id=l.tenant_id AND c.request_id=l.request_id
 LEFT JOIN supply_losses x ON x.tenant_id=l.tenant_id AND x.line_id=l.id
 LEFT JOIN LATERAL(SELECT * FROM supply_progress WHERE tenant_id=l.tenant_id AND line_id=l.id ORDER BY version DESC LIMIT 1) f ON true;
CREATE OR REPLACE FUNCTION supply_progress_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supply_balance b LEFT JOIN supply_losses x ON x.tenant_id=b.tenant_id AND x.line_id=b.id
 WHERE b.tenant_id=NEW.tenant_id AND b.id=NEW.line_id AND (b.state='APPROVED' OR
 (b.state='CANCELED_REMAINDER' AND NEW.reserved=0 AND NEW.transit<b.transit AND NEW.received>=b.received))
 AND NEW.reserved+NEW.transit+NEW.received+coalesce(x.lost,0)<=b.quantity)
 THEN RAISE EXCEPTION 'invalid supply progress' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION supply_receive() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE s supply_transfer%ROWTYPE; b supply_reservable%ROWTYPE; f inventory_fact%ROWTYPE;
BEGIN
 PERFORM 1 FROM supply_dispatch WHERE tenant_id=NEW.tenant_id AND id=NEW.dispatch_id FOR UPDATE;
 SELECT * INTO STRICT s FROM supply_transfer WHERE tenant_id=NEW.tenant_id AND id=NEW.dispatch_id;
 IF NEW.version<>s.version+1 OR (CASE
 WHEN NEW.kind IN ('CLOSE','REORDER') THEN NEW.quantity<>s.lost-s.decided
 WHEN NEW.kind='EXCESS' THEN NEW.quantity<=s.remaining
 ELSE NEW.quantity>s.remaining END)
 THEN RAISE EXCEPTION 'invalid transfer balance' USING ERRCODE='23514'; END IF;
 IF NEW.fact_id IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO STRICT f FROM inventory_fact WHERE tenant_id=NEW.tenant_id AND id=NEW.fact_id;
 IF f.from_id IS DISTINCT FROM s.transit_id OR f.quantity<>NEW.quantity OR f.material_id<>s.material_id OR f.unit_id<>s.unit_id OR f.asset_id IS DISTINCT FROM s.asset_id
 OR (NEW.kind='LOSS' AND f.kind<>'DISPOSAL')
 OR (NEW.kind<>'LOSS' AND (f.kind<>'MOVE' OR NOT EXISTS(SELECT 1 FROM stock_location l JOIN stock_location src ON src.tenant_id=l.tenant_id AND src.id=s.transit_id WHERE l.tenant_id=s.tenant_id AND l.id=f.to_id AND l.active AND
 ((NEW.kind='GOOD' AND l.kind='BRIGADE' AND l.brigade_id=s.recipient_id) OR (NEW.kind='DAMAGED' AND l.kind='QUARANTINE' AND l.warehouse_id=src.warehouse_id)))))
 THEN RAISE EXCEPTION 'invalid transfer fact' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT b FROM supply_reservable WHERE tenant_id=s.tenant_id AND id=s.line_id;
 INSERT INTO supply_progress(tenant_id,line_id,version,reserved,transit,received,usable,consumed)
 VALUES(s.tenant_id,s.line_id,b.version+1,b.reserved,b.transit-NEW.quantity,b.received+CASE WHEN NEW.kind='LOSS' THEN 0 ELSE NEW.quantity END,b.usable+CASE WHEN NEW.kind='GOOD' THEN NEW.quantity ELSE 0 END,b.consumed);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION supply_receive() FROM PUBLIC;
CREATE TRIGGER supply_receive BEFORE INSERT ON supply_delivery FOR EACH ROW EXECUTE FUNCTION supply_receive();
REVOKE ALL ON supply_dispatch,supply_delivery,supply_transfer,supply_losses FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON supply_dispatch,supply_delivery TO foundation_auth;
GRANT SELECT ON supply_transfer,supply_losses TO foundation_auth;
COMMIT;
