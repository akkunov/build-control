BEGIN;
-- Only the authenticated application can read private export contents.
CREATE TABLE report_job (
 tenant_id uuid NOT NULL, id uuid NOT NULL, actor_id uuid NOT NULL, query jsonb NOT NULL,
 locale text NOT NULL CHECK(locale IN ('ru','ky')), format text NOT NULL CHECK(format IN ('PDF','XLSX')),
 digest text NOT NULL, snapshot jsonb, content bytea, failures int NOT NULL DEFAULT 0 CHECK(failures BETWEEN 0 AND 3),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '1 hour',
 PRIMARY KEY(tenant_id,id), FOREIGN KEY(tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id),
 CHECK(snapshot IS NULL OR content IS NULL)
);
CREATE INDEX report_expiry ON report_job(expires_at) WHERE content IS NOT NULL OR snapshot IS NOT NULL;
CREATE TABLE notice_signal (
 tenant_id uuid NOT NULL REFERENCES iam_organization(id), case_id uuid NOT NULL, kind text NOT NULL, version int NOT NULL CHECK(version>0),
 event_id uuid NOT NULL REFERENCES command_audit(id),PRIMARY KEY(tenant_id,case_id,kind),UNIQUE(event_id)
);
CREATE TABLE notice_read (
 tenant_id uuid NOT NULL, actor_id uuid NOT NULL,case_id uuid NOT NULL,kind text NOT NULL, version int NOT NULL CHECK(version>0),
 overdue boolean NOT NULL,id uuid NOT NULL UNIQUE,read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,actor_id,case_id,kind,version,overdue),
 FOREIGN KEY(tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id)
);
REVOKE ALL ON report_job,notice_signal,notice_read FROM PUBLIC,foundation_runtime,foundation_auth,foundation_identity;
GRANT SELECT,INSERT ON report_job,notice_signal,notice_read TO foundation_auth;
GRANT UPDATE(snapshot,content,failures) ON report_job TO foundation_auth;
GRANT UPDATE(version,event_id) ON notice_signal TO foundation_auth;
COMMIT;
