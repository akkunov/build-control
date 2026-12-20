-- Immutable unit definitions. Scale is metadata, not a rounding policy.
CREATE TABLE catalog_measurement_unit (
  tenant_id uuid NOT NULL REFERENCES iam_organization(id),
  id uuid NOT NULL,
  symbol text NOT NULL CHECK (btrim(symbol) <> ''),
  scale smallint NOT NULL CHECK (scale BETWEEN 0 AND 16383),
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id,symbol),
  UNIQUE (tenant_id,id,scale)
);

CREATE TABLE project_work_type (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  label text NOT NULL CHECK (btrim(label) <> ''),
  unit_id uuid NOT NULL,
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id,id,unit_id),
  FOREIGN KEY (tenant_id,unit_id) REFERENCES catalog_measurement_unit(tenant_id,id)
);

-- A line never moves between zones or work types. Historical labels and
-- unit definitions are insert-only for the application role.
CREATE TABLE project_plan_line (
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  id uuid NOT NULL,
  zone_id uuid NOT NULL,
  work_type_id uuid NOT NULL,
  unit_id uuid NOT NULL,
  unit_scale smallint NOT NULL,
  PRIMARY KEY (tenant_id,project_id,id),
  UNIQUE (tenant_id,project_id,id,unit_scale),
  FOREIGN KEY (tenant_id,project_id,zone_id) REFERENCES project_zone(tenant_id,project_id,id),
  FOREIGN KEY (tenant_id,work_type_id,unit_id) REFERENCES project_work_type(tenant_id,id,unit_id),
  FOREIGN KEY (tenant_id,unit_id,unit_scale) REFERENCES catalog_measurement_unit(tenant_id,id,scale)
);
CREATE INDEX project_plan_zone ON project_plan_line(tenant_id,project_id,zone_id);

-- Only approved revisions. The predecessor FK and primary key prevent
-- gaps and competing successors, including concurrent inserts.
CREATE TABLE project_plan_revision (
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  line_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  predecessor integer GENERATED ALWAYS AS (CASE WHEN revision > 1 THEN revision - 1 END) STORED,
  unit_scale smallint NOT NULL,
  quantity numeric NOT NULL CHECK (quantity >= 0 AND quantity < 'Infinity'::numeric AND scale(quantity) <= unit_scale),
  deadline date NOT NULL CHECK (isfinite(deadline)),
  constraints_note text,
  approved_by uuid NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
  PRIMARY KEY (tenant_id,project_id,line_id,revision),
  FOREIGN KEY (tenant_id,project_id,line_id,predecessor)
    REFERENCES project_plan_revision(tenant_id,project_id,line_id,revision),
  FOREIGN KEY (tenant_id,project_id,line_id,unit_scale)
    REFERENCES project_plan_line(tenant_id,project_id,id,unit_scale),
  FOREIGN KEY (tenant_id,approved_by) REFERENCES iam_membership(tenant_id,user_id)
);

REVOKE ALL ON catalog_measurement_unit,project_work_type,project_plan_line,project_plan_revision
  FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT,INSERT ON catalog_measurement_unit,project_work_type,project_plan_line,project_plan_revision
  TO foundation_auth;
