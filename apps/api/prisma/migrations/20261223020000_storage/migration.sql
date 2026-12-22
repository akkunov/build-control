BEGIN;
CREATE TABLE storage_warehouse (
 tenant_id uuid NOT NULL REFERENCES iam_organization(id),
 id uuid NOT NULL,
 kind text NOT NULL DEFAULT 'warehouse' CHECK(kind='warehouse'),
 name text NOT NULL CHECK(btrim(name)<>''),
 project_id uuid,
 manager_id uuid NOT NULL,
 PRIMARY KEY(tenant_id,id),
 FOREIGN KEY(tenant_id,project_id) REFERENCES project(tenant_id,id),
 FOREIGN KEY(tenant_id,manager_id) REFERENCES iam_membership(tenant_id,id),
 FOREIGN KEY(tenant_id,kind,id) REFERENCES access_resource(tenant_id,kind,id)
);
CREATE UNIQUE INDEX warehouse_name ON storage_warehouse(tenant_id,project_id,lower(btrim(name))) NULLS NOT DISTINCT;
CREATE FUNCTION register_warehouse_scope() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.access_resource(tenant_id,kind,id,label) VALUES(NEW.tenant_id,'warehouse',NEW.id,NEW.name);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION register_warehouse_scope() FROM PUBLIC;
CREATE TRIGGER warehouse_scope BEFORE INSERT ON storage_warehouse FOR EACH ROW EXECUTE FUNCTION register_warehouse_scope();

-- Only a location can hold stock. A warehouse has no quantity column.
CREATE TABLE stock_location (
 tenant_id uuid NOT NULL, id uuid NOT NULL, warehouse_id uuid NOT NULL,
 project_id uuid, brigade_id uuid, name text NOT NULL CHECK(btrim(name)<>''),
 kind text NOT NULL CHECK(kind IN ('ZONE','TEMP','BRIGADE','TRANSIT','QUARANTINE','SERVICE')),
 holder_id uuid NOT NULL, successor_id uuid, document text, reason text,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), active boolean NOT NULL DEFAULT true,
 PRIMARY KEY(tenant_id,id),
 UNIQUE(tenant_id,id,active),
 FOREIGN KEY(tenant_id,warehouse_id) REFERENCES storage_warehouse(tenant_id,id),
 FOREIGN KEY(tenant_id,project_id) REFERENCES project(tenant_id,id),
 FOREIGN KEY(tenant_id,brigade_id) REFERENCES project_brigade(tenant_id,id),
 FOREIGN KEY(tenant_id,holder_id) REFERENCES iam_membership(tenant_id,id),
 FOREIGN KEY(tenant_id,successor_id) REFERENCES iam_membership(tenant_id,id),
 CHECK((kind='BRIGADE')=(brigade_id IS NOT NULL)),
 CHECK(brigade_id IS NULL OR project_id IS NOT NULL),
 CHECK((successor_id IS NULL)=(document IS NULL)), CHECK((successor_id IS NULL)=(reason IS NULL)),
 CHECK(successor_id IS NULL OR (active AND successor_id<>holder_id AND btrim(document)<>''))
);
CREATE UNIQUE INDEX custody_pair ON stock_location(tenant_id,project_id,brigade_id) WHERE brigade_id IS NOT NULL;
CREATE UNIQUE INDEX location_name ON stock_location(tenant_id,warehouse_id,lower(btrim(name)));
CREATE FUNCTION enforce_location_project() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM storage_warehouse w WHERE w.tenant_id=NEW.tenant_id AND w.id=NEW.warehouse_id AND w.project_id IS NOT DISTINCT FROM NEW.project_id) THEN
 RAISE foreign_key_violation USING MESSAGE='warehouse project mismatch';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER location_project BEFORE INSERT ON stock_location FOR EACH ROW EXECUTE FUNCTION enforce_location_project();
CREATE TABLE storage_blocker (
 tenant_id uuid NOT NULL, location_id uuid NOT NULL, source_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('STOCK','HOLD','TRANSFER','CUSTODY')),
 -- The FK also serializes late registrations with a concurrent close.
 location_active boolean NOT NULL DEFAULT true CHECK(location_active),
 PRIMARY KEY(tenant_id,location_id,kind,source_id),
 FOREIGN KEY(tenant_id,location_id,location_active) REFERENCES stock_location(tenant_id,id,active)
);
CREATE TABLE storage_event (
 tenant_id uuid NOT NULL, id uuid PRIMARY KEY, target_id uuid NOT NULL, version integer NOT NULL,
 kind text NOT NULL, actor_id uuid NOT NULL, holder_id uuid NOT NULL, successor_id uuid,
 document text, reason text, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(tenant_id,target_id,version),
 FOREIGN KEY(tenant_id,holder_id) REFERENCES iam_membership(tenant_id,id),
 FOREIGN KEY(tenant_id,successor_id) REFERENCES iam_membership(tenant_id,id)
);
REVOKE ALL ON storage_warehouse,stock_location,storage_blocker,storage_event FROM PUBLIC,foundation_auth,foundation_runtime,foundation_identity;
GRANT SELECT,INSERT ON storage_warehouse,stock_location,storage_event TO foundation_auth;
GRANT SELECT ON storage_blocker TO foundation_auth;
GRANT UPDATE(holder_id,successor_id,document,reason,active,version) ON stock_location TO foundation_auth;
COMMIT;
