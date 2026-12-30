BEGIN;
-- Requests and decisions are facts. Only equipment_extension changes the loan term.
CREATE TABLE equipment_extension_request (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  loan_id uuid NOT NULL,
  loan_version integer NOT NULL CHECK (loan_version > 0),
  current_due date NOT NULL CHECK (isfinite(current_due)),
  requested_due date NOT NULL CHECK (isfinite(requested_due) AND requested_due > current_due),
  document text NOT NULL CHECK (length(btrim(document)) BETWEEN 1 AND 160),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  actor_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, loan_id, id),
  FOREIGN KEY (tenant_id, loan_id) REFERENCES inventory_fact(tenant_id, id),
  FOREIGN KEY (tenant_id, actor_id) REFERENCES iam_membership(tenant_id, user_id)
);
CREATE TABLE equipment_extension_decision (
  tenant_id uuid NOT NULL,
  request_id uuid NOT NULL,
  loan_id uuid NOT NULL,
  id uuid NOT NULL,
  approved boolean NOT NULL,
  extension_version integer,
  document text NOT NULL CHECK (length(btrim(document)) BETWEEN 1 AND 160),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  actor_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id, request_id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, loan_id, extension_version),
  CHECK (approved = (extension_version IS NOT NULL)),
  FOREIGN KEY (tenant_id, loan_id, request_id) REFERENCES equipment_extension_request(tenant_id, loan_id, id),
  FOREIGN KEY (tenant_id, loan_id, extension_version) REFERENCES equipment_extension(tenant_id, loan_id, version),
  FOREIGN KEY (tenant_id, actor_id) REFERENCES iam_membership(tenant_id, user_id)
);

-- A return closes the review of the old balance, even if its draft is later voided.
CREATE VIEW equipment_extension_review AS
SELECT r.*, d.actor_id AS reviewer_id, d.reason AS decision_reason, d.recorded_at AS decided_at,
  CASE WHEN d.approved THEN 'APPROVED'
       WHEN NOT d.approved THEN 'REJECTED'
       WHEN r.requested_due < (statement_timestamp() AT TIME ZONE 'Asia/Bishkek')::date
         OR EXISTS (SELECT 1 FROM equipment_return b
                    JOIN custody_move m ON m.tenant_id=b.tenant_id AND m.id=b.move_id
                    WHERE b.tenant_id=r.tenant_id AND b.loan_id=r.loan_id AND m.created_at>=r.recorded_at)
         OR EXISTS (SELECT 1 FROM equipment_extension e WHERE e.tenant_id=r.tenant_id
                    AND e.loan_id=r.loan_id AND e.version>r.loan_version)
         THEN 'SUPERSEDED'
       ELSE 'PENDING' END AS status
FROM equipment_extension_request r LEFT JOIN equipment_extension_decision d
ON d.tenant_id=r.tenant_id AND d.request_id=r.id;

REVOKE ALL ON equipment_extension_request, equipment_extension_decision, equipment_extension_review
  FROM PUBLIC, foundation_auth, foundation_runtime, foundation_identity;
GRANT SELECT, INSERT ON equipment_extension_request, equipment_extension_decision TO foundation_auth;
GRANT SELECT ON equipment_extension_review TO foundation_auth;
COMMIT;
