BEGIN;
-- Written only by trusted reconciliation, never by the command client.
CREATE TABLE assignment_reconciliation (
  tenant_id uuid NOT NULL, project_id uuid NOT NULL, assignment_id uuid NOT NULL,
  version integer NOT NULL, pending numeric NOT NULL CHECK(pending>=0 AND pending<'Infinity'::numeric),
  materials_clear boolean NOT NULL,
  PRIMARY KEY(tenant_id,project_id,assignment_id,version),
  FOREIGN KEY(tenant_id,project_id,assignment_id,version)
    REFERENCES project_assignment_event(tenant_id,project_id,assignment_id,version)
);
CREATE TABLE assignment_handover (
  tenant_id uuid NOT NULL, project_id uuid NOT NULL, source_id uuid NOT NULL, target_id uuid NOT NULL,
  source_version integer NOT NULL, reason text NOT NULL CHECK(btrim(reason)<>''),
  PRIMARY KEY(tenant_id,project_id,target_id),
  UNIQUE(tenant_id,project_id,source_id,source_version),
  CHECK(source_id<>target_id),
  FOREIGN KEY(tenant_id,project_id,source_id,source_version)
    REFERENCES assignment_reconciliation(tenant_id,project_id,assignment_id,version),
  FOREIGN KEY(tenant_id,project_id,target_id) REFERENCES project_assignment(tenant_id,project_id,id)
);
CREATE VIEW project_assignment_balance AS
SELECT x.*, x.quantity-coalesce((
 SELECT sum(y.quantity) FROM assignment_handover h
 JOIN project_assignment y ON y.tenant_id=h.tenant_id AND y.project_id=h.project_id AND y.id=h.target_id
 WHERE h.tenant_id=x.tenant_id AND h.project_id=x.project_id AND h.source_id=x.id
),0) AS retained FROM project_assignment x;
REVOKE ALL ON assignment_reconciliation,assignment_handover,project_assignment_balance
 FROM PUBLIC,foundation_runtime,foundation_identity,foundation_auth;
GRANT SELECT ON assignment_reconciliation,assignment_handover,project_assignment_balance TO foundation_auth;
GRANT INSERT ON assignment_handover TO foundation_auth;
COMMIT;
