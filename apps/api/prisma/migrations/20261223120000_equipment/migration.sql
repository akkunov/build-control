BEGIN;
CREATE TABLE equipment_asset (
 tenant_id uuid NOT NULL,asset_id uuid NOT NULL,material_id uuid NOT NULL,
 inventory_number text NOT NULL CHECK(length(btrim(inventory_number)) BETWEEN 1 AND 160),
 kit text NOT NULL CHECK(length(btrim(kit)) BETWEEN 1 AND 500),
 document text NOT NULL,reason text NOT NULL,actor_id uuid NOT NULL REFERENCES iam_user(id),
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,asset_id),
 FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id)
);
CREATE UNIQUE INDEX equipment_number ON equipment_asset(tenant_id,lower(btrim(inventory_number)));
CREATE FUNCTION equipment_registration_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM inventory_balance b JOIN catalog_material c ON c.tenant_id=b.tenant_id AND c.id=b.material_id
 WHERE b.tenant_id=NEW.tenant_id AND b.material_id=NEW.material_id AND b.asset_id=NEW.asset_id AND b.physical=1
 AND c.usage_type='RETURNABLE' AND c.tracking_mode='INDIVIDUAL') THEN RAISE check_violation; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER equipment_register BEFORE INSERT ON equipment_asset FOR EACH ROW EXECUTE FUNCTION equipment_registration_guard();
-- Dispatch sets the term. Each partial receipt starts a distinct loan for the accepted quantity.
CREATE TABLE equipment_term (
 tenant_id uuid NOT NULL,dispatch_id uuid,move_id uuid,due date NOT NULL CHECK(isfinite(due)),
 CHECK(num_nonnulls(dispatch_id,move_id)=1),
 UNIQUE(tenant_id,dispatch_id),UNIQUE(tenant_id,move_id),
 FOREIGN KEY(tenant_id,dispatch_id) REFERENCES supply_dispatch(tenant_id,id),
 FOREIGN KEY(tenant_id,move_id) REFERENCES custody_move(tenant_id,id)
);
CREATE TABLE equipment_return (
 tenant_id uuid NOT NULL,move_id uuid NOT NULL,loan_id uuid NOT NULL,
 PRIMARY KEY(tenant_id,move_id),
 FOREIGN KEY(tenant_id,move_id) REFERENCES custody_move(tenant_id,id),
 FOREIGN KEY(tenant_id,loan_id) REFERENCES inventory_fact(tenant_id,id)
);
CREATE INDEX equipment_by_loan ON equipment_return(tenant_id,loan_id);
CREATE VIEW equipment_issue AS
 SELECT f.tenant_id,f.id,f.material_id,f.asset_id,f.to_id AS location_id,f.quantity,d.document,t.due
 FROM equipment_term t JOIN supply_delivery d ON d.tenant_id=t.tenant_id AND d.dispatch_id=t.dispatch_id AND d.kind='GOOD'
 JOIN inventory_fact f ON f.tenant_id=t.tenant_id AND f.id=d.fact_id
 UNION ALL
 SELECT f.tenant_id,f.id,f.material_id,f.asset_id,f.to_id,f.quantity,e.document,t.due
 FROM equipment_term t JOIN custody_step e ON e.tenant_id=t.tenant_id AND e.move_id=t.move_id AND e.kind='ACCEPT'
 JOIN inventory_fact f ON f.tenant_id=t.tenant_id AND f.id=e.fact_id;
-- Voids release capacity. A shipment alone never discharges the borrower.
CREATE TABLE equipment_extension (
 tenant_id uuid NOT NULL,loan_id uuid NOT NULL,id uuid NOT NULL,version integer NOT NULL CHECK(version>1),
 due date NOT NULL CHECK(isfinite(due)),document text NOT NULL,reason text NOT NULL,
 actor_id uuid NOT NULL REFERENCES iam_user(id),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,loan_id,version),UNIQUE(tenant_id,id),
 FOREIGN KEY(tenant_id,loan_id) REFERENCES inventory_fact(tenant_id,id)
);
CREATE VIEW equipment_loan AS
 SELECT i.tenant_id,i.id,i.material_id,i.asset_id,i.location_id,i.quantity,i.document,
 coalesce(v.due,i.due) AS due,i.due AS original_due,coalesce(v.version,1) AS version,
 i.quantity-r.returned AS remaining,r.returning
 FROM equipment_issue i LEFT JOIN LATERAL (
 SELECT due,version FROM equipment_extension WHERE tenant_id=i.tenant_id AND loan_id=i.id ORDER BY version DESC LIMIT 1)v ON true
 CROSS JOIN LATERAL (
 SELECT coalesce(sum(s.received+s.damaged),0) AS returned,coalesce(sum(s.remaining),0) AS returning
 FROM equipment_return x JOIN custody_state s ON s.tenant_id=x.tenant_id AND s.id=x.move_id AND NOT s.canceled
 WHERE x.tenant_id=i.tenant_id AND x.loan_id=i.id)r;
CREATE FUNCTION equipment_return_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM equipment_loan l JOIN custody_state s ON s.tenant_id=l.tenant_id AND s.id=NEW.move_id
 WHERE l.tenant_id=NEW.tenant_id AND l.id=NEW.loan_id AND l.location_id=s.from_id AND l.material_id=s.material_id
 AND l.asset_id IS NOT DISTINCT FROM s.asset_id AND l.remaining-l.returning>=s.quantity AND s.version=1)
 THEN RAISE check_violation; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_equipment_return BEFORE INSERT ON equipment_return FOR EACH ROW EXECUTE FUNCTION equipment_return_guard();
REVOKE ALL ON FUNCTION equipment_registration_guard(),equipment_return_guard() FROM PUBLIC;
REVOKE ALL ON equipment_extension,equipment_asset,equipment_term,equipment_return,equipment_issue,equipment_loan FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON equipment_extension,equipment_asset,equipment_term,equipment_return TO foundation_auth;
GRANT SELECT ON equipment_issue,equipment_loan TO foundation_auth;
COMMIT;
