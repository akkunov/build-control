BEGIN;
ALTER TABLE work_review
 ADD COLUMN due_on date,
 ADD COLUMN safety_action text CHECK(length(btrim(safety_action)) BETWEEN 1 AND 500),
 ADD COLUMN photo_id uuid UNIQUE;
ALTER TABLE work_review ADD CONSTRAINT defect_fields CHECK (
 (returned=0 AND due_on IS NULL AND safety_action IS NULL AND photo_id IS NULL)
 OR (returned>0 AND due_on IS NOT NULL)
) NOT VALID;
-- Existing returns keep an unknown deadline. Do not invent historical decisions.
CREATE FUNCTION register_defect_parent() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
 VALUES(NEW.tenant_id,'defect',NEW.id,'execute','read');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION register_defect_parent() FROM PUBLIC;
CREATE TRIGGER defect_parent AFTER INSERT ON work_submission FOR EACH ROW EXECUTE FUNCTION register_defect_parent();
INSERT INTO attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
 SELECT tenant_id,'defect',id,'execute','read' FROM work_submission;

CREATE VIEW defect_journal AS
 SELECT r.tenant_id,r.project_id,r.assignment_id,r.submission_id,r.reason,r.returned,r.due_on,r.safety_action,r.photo_id,
 CASE WHEN c.id IS NULL THEN 'OPEN' WHEN v.id IS NULL THEN 'CHECK'
 WHEN v.returned>0 THEN 'REPLACED' ELSE 'CLOSED' END AS status,
 c.id AS correction_id
 FROM work_review r
 LEFT JOIN work_submission c ON c.correction_of=r.submission_id
 LEFT JOIN work_review v ON v.submission_id=c.id
 WHERE r.returned>0;

CREATE TABLE extra_request (
 tenant_id uuid NOT NULL, project_id uuid NOT NULL, assignment_id uuid NOT NULL,
 id uuid PRIMARY KEY REFERENCES project_assignment_event(id),
 line_id uuid NOT NULL, revision integer NOT NULL,
 quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 UNIQUE(tenant_id,project_id,assignment_id,id,line_id),
 FOREIGN KEY(tenant_id,project_id,assignment_id) REFERENCES project_assignment(tenant_id,project_id,id),
 FOREIGN KEY(tenant_id,project_id,line_id,revision) REFERENCES project_plan_revision(tenant_id,project_id,line_id,revision)
);
CREATE TABLE extra_decision (
 tenant_id uuid NOT NULL, project_id uuid NOT NULL, assignment_id uuid NOT NULL,
 id uuid PRIMARY KEY REFERENCES project_assignment_event(id),
 request_id uuid NOT NULL UNIQUE, line_id uuid NOT NULL, revision integer,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 FOREIGN KEY(tenant_id,project_id,assignment_id,request_id,line_id)
 REFERENCES extra_request(tenant_id,project_id,assignment_id,id,line_id),
 FOREIGN KEY(tenant_id,project_id,line_id,revision)
 REFERENCES project_plan_revision(tenant_id,project_id,line_id,revision),
 UNIQUE(tenant_id,project_id,line_id,revision)
);
REVOKE ALL ON defect_journal,extra_request,extra_decision FROM PUBLIC,foundation_auth,foundation_identity,foundation_runtime;
GRANT SELECT ON defect_journal TO foundation_auth;
GRANT SELECT,INSERT ON extra_request,extra_decision TO foundation_auth;
COMMIT;
