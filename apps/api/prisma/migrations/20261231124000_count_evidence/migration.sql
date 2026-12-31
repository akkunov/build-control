BEGIN;
-- Unknown historical reservations stay NULL. Never reconstruct them from today's balance.
ALTER TABLE count_line
  ADD COLUMN held numeric CHECK (held >= 0 AND held <= expected),
  ADD COLUMN finding_note text CHECK (finding_note IS NULL OR (actual IS NOT NULL AND actual > 0 AND length(btrim(finding_note)) BETWEEN 1 AND 500)),
  ADD COLUMN checked_number text CHECK (checked_number IS NULL OR (asset_id IS NOT NULL AND actual IS NOT NULL AND actual = 1 AND length(btrim(checked_number)) BETWEEN 1 AND 160));

ALTER TABLE stock_case
  ADD COLUMN measurement_id uuid,
  ADD CONSTRAINT stock_case_measurement_fk FOREIGN KEY (tenant_id, measurement_id)
    REFERENCES count_event(tenant_id,id),
  ADD CONSTRAINT stock_case_measurement_kind CHECK (measurement_id IS NULL OR category IN ('SHORTAGE','SURPLUS'));
CREATE UNIQUE INDEX stock_case_measurement_once
  ON stock_case(tenant_id, measurement_id, material_id, asset_id) NULLS NOT DISTINCT
  WHERE measurement_id IS NOT NULL;
COMMIT;
