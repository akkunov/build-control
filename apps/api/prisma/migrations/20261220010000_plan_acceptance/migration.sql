-- Only newly created lines have a known initial accepted quantity.
-- Works will advance the projection under the same project lock.
CREATE TABLE project_plan_acceptance (
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  line_id uuid NOT NULL,
  unit_scale smallint NOT NULL,
  accepted numeric NOT NULL DEFAULT 0 CHECK (
    accepted >= 0 AND accepted < 'Infinity'::numeric AND scale(accepted) <= unit_scale
  ),
  PRIMARY KEY (tenant_id,project_id,line_id),
  FOREIGN KEY (tenant_id,project_id,line_id,unit_scale)
    REFERENCES project_plan_line(tenant_id,project_id,id,unit_scale)
);
REVOKE ALL ON project_plan_acceptance FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT ON project_plan_acceptance TO foundation_auth;
GRANT INSERT (tenant_id,project_id,line_id,unit_scale) ON project_plan_acceptance TO foundation_auth;
