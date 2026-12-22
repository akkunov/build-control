BEGIN;
CREATE TABLE catalog_category (
 tenant_id uuid NOT NULL REFERENCES iam_organization(id),
 id uuid NOT NULL,
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
 PRIMARY KEY(tenant_id,id)
);
CREATE UNIQUE INDEX catalog_category_name ON catalog_category(tenant_id,lower(btrim(name)));

CREATE TABLE catalog_material (
 tenant_id uuid NOT NULL,
 id uuid NOT NULL,
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
 category_id uuid NOT NULL,
 unit_id uuid NOT NULL,
 usage_type text NOT NULL CHECK (usage_type IN ('CONSUMABLE','RETURNABLE')),
 tracking_mode text NOT NULL CHECK (tracking_mode IN ('QUANTITY','INDIVIDUAL')),
 active boolean NOT NULL DEFAULT true,
 version integer NOT NULL DEFAULT 1 CHECK (version > 0),
 PRIMARY KEY(tenant_id,id),
 FOREIGN KEY(tenant_id,category_id) REFERENCES catalog_category(tenant_id,id),
 FOREIGN KEY(tenant_id,unit_id) REFERENCES catalog_measurement_unit(tenant_id,id)
);

-- Inventory and Supply register live references under the same material lock.
-- This is a guard, never a source of quantities or a movement ledger.
CREATE TABLE catalog_material_reference (
 tenant_id uuid NOT NULL, material_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('BALANCE','REQUEST','HOLD','TRANSIT','ASSIGNMENT')),
 source_id uuid NOT NULL,
 PRIMARY KEY(tenant_id,material_id,kind,source_id),
 FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id)
);

CREATE TABLE catalog_event (
 tenant_id uuid NOT NULL REFERENCES iam_organization(id),
 id uuid PRIMARY KEY,
 target_id uuid NOT NULL,
 version integer NOT NULL CHECK(version>0),
 kind text NOT NULL CHECK(kind IN ('CATEGORY','UNIT','CREATE','EDIT','SET_ACTIVE')),
 payload jsonb NOT NULL,
 UNIQUE(tenant_id,target_id,version)
);
REVOKE ALL ON catalog_category,catalog_material,catalog_event,catalog_material_reference
 FROM PUBLIC,foundation_auth,foundation_runtime,foundation_identity;
GRANT SELECT,INSERT ON catalog_category,catalog_material,catalog_event TO foundation_auth;
GRANT UPDATE(name,category_id,active,version) ON catalog_material TO foundation_auth;
GRANT SELECT ON catalog_material_reference TO foundation_auth;
COMMIT;
