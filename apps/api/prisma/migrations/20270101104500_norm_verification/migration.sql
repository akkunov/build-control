BEGIN;
-- Earlier signed revisions remain historical facts. Do not infer a review for them.
ALTER TABLE material_norm ADD COLUMN verification_basis text,
  ADD COLUMN material_version integer, ADD COLUMN work_version integer,
  ADD CONSTRAINT norm_verification_details CHECK (
    (verification_basis IS NULL AND material_version IS NULL AND work_version IS NULL)
    OR (verification_basis IS NOT NULL AND length(btrim(verification_basis)) BETWEEN 1 AND 500
      AND material_version IS NOT NULL AND material_version > 0
      AND work_version IS NOT NULL AND work_version > 0)
  );
-- One calculation receipt can cover multiple immutable plan lines.
ALTER TABLE material_need ADD COLUMN calculation_id uuid;
CREATE UNIQUE INDEX material_need_calculation_line
  ON material_need(tenant_id,calculation_id,project_id,line_id,material_id)
  WHERE calculation_id IS NOT NULL;
CREATE INDEX material_need_plan_history
  ON material_need(tenant_id,project_id,line_id,plan_revision,material_id,created_at DESC,id DESC);
COMMIT;
