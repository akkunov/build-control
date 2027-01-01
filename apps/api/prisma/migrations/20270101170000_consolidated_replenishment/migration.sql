BEGIN;
-- A null project denotes the organization's single consolidated draft stream.
-- Project versions and their composite foreign key remain unchanged.
ALTER TABLE replenishment_revision ALTER COLUMN project_id DROP NOT NULL;
CREATE UNIQUE INDEX replenishment_organization_version
  ON replenishment_revision(tenant_id,revision) WHERE project_id IS NULL;
COMMIT;
