BEGIN;
-- These messages never set a term or move a balance. Only the recipient's normal return can do that.
CREATE TABLE equipment_return_request (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  loan_id uuid NOT NULL,
  loan_version integer NOT NULL CHECK (loan_version > 0),
  planned date NOT NULL CHECK (isfinite(planned)),
  requested date NOT NULL CHECK (isfinite(requested) AND requested < planned),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  actor_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id,id),

  FOREIGN KEY (tenant_id,loan_id) REFERENCES inventory_fact(tenant_id,id),
  FOREIGN KEY (tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id)
);
CREATE INDEX equipment_return_loan_time ON equipment_return_request(tenant_id,loan_id,recorded_at DESC);
CREATE VIEW equipment_return_message AS
  SELECT r.*, (l.remaining>0 AND l.returning=0 AND l.version=r.loan_version
    AND r.requested >= (statement_timestamp() AT TIME ZONE 'Asia/Bishkek')::date
    AND NOT EXISTS (SELECT 1 FROM equipment_return t JOIN custody_move m ON m.tenant_id=t.tenant_id AND m.id=t.move_id
      WHERE t.tenant_id=r.tenant_id AND t.loan_id=r.loan_id AND m.created_at>=r.recorded_at)) AS current_request
  FROM equipment_return_request r JOIN equipment_loan l ON l.tenant_id=r.tenant_id AND l.id=r.loan_id;
REVOKE ALL ON equipment_return_message FROM PUBLIC, foundation_auth, foundation_runtime, foundation_identity;
GRANT SELECT ON equipment_return_message TO foundation_auth;
-- A discrepancy is not a receipt. The next check must acknowledge the last inspection revision.
CREATE TABLE equipment_return_check (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  move_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  outcome text NOT NULL CHECK (outcome IN ('NUMBER','KIT','ACCEPT','ISOLATE')),
  observed text NOT NULL CHECK (length(btrim(observed)) BETWEEN 1 AND 160),
  document text NOT NULL CHECK (length(btrim(document)) BETWEEN 1 AND 160),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  actor_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id,move_id,revision),
  FOREIGN KEY (tenant_id,move_id) REFERENCES equipment_return(tenant_id,move_id),
  FOREIGN KEY (tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id)
);
REVOKE ALL ON equipment_return_request, equipment_return_check FROM PUBLIC, foundation_auth, foundation_runtime, foundation_identity;
GRANT SELECT, INSERT ON equipment_return_request, equipment_return_check TO foundation_auth;
COMMIT;
