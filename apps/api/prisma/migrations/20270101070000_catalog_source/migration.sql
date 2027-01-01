BEGIN;
-- Local cards keep their identity, name and history across library editions.
ALTER TABLE catalog_material ADD COLUMN source_code text
  CHECK (source_code IS NULL OR length(source_code) BETWEEN 1 AND 100);
CREATE UNIQUE INDEX catalog_material_source
  ON catalog_material(tenant_id,source_code) WHERE source_code IS NOT NULL;
COMMIT;
