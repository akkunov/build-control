BEGIN;
-- The last revision is the project's only draft. An empty revision withdraws it.
-- No supply_request, fulfillment rights, holds or stock movements are created here.
CREATE TABLE replenishment_revision (
 tenant_id uuid NOT NULL,
 project_id uuid NOT NULL,
 id uuid NOT NULL,
 revision integer NOT NULL CHECK (revision>0),
 source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
 actor_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (tenant_id,id),
 UNIQUE (tenant_id,project_id,revision),
 FOREIGN KEY (tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id),
 FOREIGN KEY (tenant_id,project_id) REFERENCES project(tenant_id,id)
);
CREATE TABLE replenishment_item (
 tenant_id uuid NOT NULL,
 revision_id uuid NOT NULL,
 material_id uuid NOT NULL,
 unit_id uuid NOT NULL,
 quantity numeric NOT NULL CHECK (quantity>0 AND quantity<'Infinity'::numeric),
 PRIMARY KEY (tenant_id,revision_id,material_id),
 FOREIGN KEY (tenant_id,revision_id) REFERENCES replenishment_revision(tenant_id,id),
 FOREIGN KEY (tenant_id,material_id,unit_id) REFERENCES catalog_material(tenant_id,id,unit_id)
);
REVOKE ALL ON replenishment_revision,replenishment_item FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON replenishment_revision,replenishment_item TO foundation_auth;
COMMIT;
