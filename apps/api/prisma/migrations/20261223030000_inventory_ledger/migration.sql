BEGIN;
ALTER TABLE catalog_material ADD CONSTRAINT material_unit_key UNIQUE(tenant_id,id,unit_id);

CREATE TABLE inventory_document (
 tenant_id uuid NOT NULL REFERENCES iam_organization(id),
 id uuid NOT NULL, source_id uuid NOT NULL, reference text NOT NULL CHECK(btrim(reference)<>''),
 actor_id uuid NOT NULL REFERENCES iam_user(id), correlation_id text NOT NULL,
 effective_at timestamptz NOT NULL CHECK(isfinite(effective_at)),
 posted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,source_id)
);
CREATE TABLE inventory_fact (
 tenant_id uuid NOT NULL, id uuid NOT NULL, document_id uuid NOT NULL, line_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('OPENING','RECEIPT','MOVE','CONSUMPTION','DISPOSAL','HOLD','RELEASE','CORRECTION')),
 material_id uuid NOT NULL, unit_id uuid NOT NULL, asset_id uuid,
 from_id uuid, to_id uuid, quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 hold_id uuid, correction_of uuid, reason text,
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,document_id,line_id),
 FOREIGN KEY(tenant_id,document_id) REFERENCES inventory_document(tenant_id,id),
 FOREIGN KEY(tenant_id,material_id,unit_id) REFERENCES catalog_material(tenant_id,id,unit_id),
 FOREIGN KEY(tenant_id,from_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,to_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,hold_id) REFERENCES inventory_fact(tenant_id,id),
 FOREIGN KEY(tenant_id,correction_of) REFERENCES inventory_fact(tenant_id,id),
 CHECK(from_id IS DISTINCT FROM to_id),
 CHECK(CASE WHEN kind IN ('OPENING','RECEIPT') THEN from_id IS NULL
   WHEN kind='MOVE' THEN from_id IS NOT NULL AND to_id IS NOT NULL
   WHEN kind='CORRECTION' THEN reason IS NOT NULL AND btrim(reason)<>''
   ELSE to_id IS NULL END),
 CHECK((kind='CORRECTION')=(correction_of IS NOT NULL)),
 CHECK((kind='RELEASE')=(hold_id IS NOT NULL)),
 CHECK(asset_id IS NULL OR quantity=1)
);
CREATE UNIQUE INDEX one_opening ON inventory_fact(tenant_id,to_id,material_id,asset_id) NULLS NOT DISTINCT WHERE kind='OPENING';
CREATE UNIQUE INDEX one_asset_entry ON inventory_fact(tenant_id,asset_id) WHERE asset_id IS NOT NULL AND kind IN ('OPENING','RECEIPT');
CREATE INDEX inventory_from ON inventory_fact(tenant_id,material_id,from_id);
CREATE INDEX inventory_to ON inventory_fact(tenant_id,material_id,to_id);
CREATE INDEX inventory_hold ON inventory_fact(tenant_id,hold_id) WHERE hold_id IS NOT NULL;
CREATE INDEX inventory_correction ON inventory_fact(tenant_id,correction_of) WHERE correction_of IS NOT NULL;

CREATE TABLE inventory_balance (
 tenant_id uuid NOT NULL, location_id uuid NOT NULL, material_id uuid NOT NULL, asset_id uuid,
 physical numeric NOT NULL CHECK(physical>=0 AND physical<'Infinity'::numeric),
 held numeric NOT NULL CHECK(held>=0 AND held<=physical),
 version integer NOT NULL CHECK(version>0),
 UNIQUE NULLS NOT DISTINCT(tenant_id,location_id,material_id,asset_id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES stock_location(tenant_id,id),
 FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id),
 CHECK(asset_id IS NULL OR physical<=1)
);
CREATE UNIQUE INDEX one_asset_location ON inventory_balance(tenant_id,asset_id) WHERE physical>0 AND asset_id IS NOT NULL;

-- An internal movement contributes two opposite legs. Holds never change physical stock.
CREATE VIEW inventory_legs AS
 SELECT tenant_id,id,material_id,asset_id,from_id AS location_id,
 CASE WHEN kind IN ('HOLD','RELEASE') THEN 0 ELSE -quantity END AS physical,
 CASE WHEN kind='HOLD' THEN quantity WHEN kind='RELEASE' THEN -quantity ELSE 0 END AS held
 FROM inventory_fact WHERE from_id IS NOT NULL
 UNION ALL
 SELECT tenant_id,id,material_id,asset_id,to_id,quantity,0 FROM inventory_fact WHERE to_id IS NOT NULL;

-- Project only the affected slice, in the same transaction as the fact.
CREATE FUNCTION inventory_project(t uuid,l uuid,m uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 DELETE FROM inventory_balance WHERE tenant_id=t AND location_id=l AND material_id=m;
 INSERT INTO inventory_balance(tenant_id,location_id,material_id,asset_id,physical,held,version)
 SELECT t,l,m,asset_id,sum(physical),sum(held),count(*)::integer
 FROM inventory_legs WHERE tenant_id=t AND material_id=m AND location_id=l GROUP BY asset_id;

 DELETE FROM storage_blocker WHERE tenant_id=t AND location_id=l AND source_id=m AND kind IN ('STOCK','HOLD');
 DELETE FROM catalog_material_reference WHERE tenant_id=t AND material_id=m AND source_id=l AND kind IN ('BALANCE','HOLD');
 IF EXISTS(SELECT 1 FROM inventory_balance WHERE tenant_id=t AND location_id=l AND material_id=m AND physical>0) THEN
   INSERT INTO storage_blocker(tenant_id,location_id,kind,source_id) VALUES(t,l,'STOCK',m);
   INSERT INTO catalog_material_reference VALUES(t,m,'BALANCE',l);
 END IF;
 IF EXISTS(SELECT 1 FROM inventory_balance WHERE tenant_id=t AND location_id=l AND material_id=m AND held>0) THEN
   INSERT INTO storage_blocker(tenant_id,location_id,kind,source_id) VALUES(t,l,'HOLD',m);
   INSERT INTO catalog_material_reference VALUES(t,m,'HOLD',l);
 END IF;
END $$;
REVOKE ALL ON FUNCTION inventory_project(uuid,uuid,uuid) FROM PUBLIC;
CREATE FUNCTION inventory_after_fact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NEW.from_id IS NOT NULL THEN PERFORM inventory_project(NEW.tenant_id,NEW.from_id,NEW.material_id); END IF;
 IF NEW.to_id IS NOT NULL THEN PERFORM inventory_project(NEW.tenant_id,NEW.to_id,NEW.material_id); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION inventory_after_fact() FROM PUBLIC;
CREATE TRIGGER inventory_projection AFTER INSERT ON inventory_fact FOR EACH ROW EXECUTE FUNCTION inventory_after_fact();

-- Maintenance only. Posting takes the shared form of the same transaction lock.
CREATE FUNCTION inventory_rebuild(t uuid) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE p record;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(t::text,68300));
 DELETE FROM inventory_balance WHERE tenant_id=t;
 FOR p IN SELECT DISTINCT location_id,material_id FROM inventory_legs WHERE tenant_id=t ORDER BY 1,2 LOOP
   PERFORM inventory_project(t,p.location_id,p.material_id);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION inventory_rebuild(uuid) FROM PUBLIC;
REVOKE ALL ON inventory_document,inventory_fact,inventory_balance,inventory_legs FROM PUBLIC,foundation_auth,foundation_runtime,foundation_identity;
GRANT SELECT,INSERT ON inventory_document,inventory_fact TO foundation_auth;
GRANT SELECT ON inventory_balance,inventory_legs TO foundation_auth;
COMMIT;
