BEGIN;
CREATE TABLE work_submission (
 tenant_id uuid NOT NULL, project_id uuid NOT NULL, assignment_id uuid NOT NULL,
 id uuid NOT NULL PRIMARY KEY, version integer NOT NULL,
 quantity numeric NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric),
 started date NOT NULL, finished date NOT NULL CHECK(finished>=started),
 comment text NOT NULL CHECK(length(comment)<=1000), attachment_id uuid,
 UNIQUE (tenant_id,project_id,assignment_id,version),
 UNIQUE (tenant_id,attachment_id),
 FOREIGN KEY (tenant_id,project_id,assignment_id,version)
 REFERENCES project_assignment_event(tenant_id,project_id,assignment_id,version),
 FOREIGN KEY (id) REFERENCES project_assignment_event(id)
);
REVOKE ALL ON work_submission FROM PUBLIC,foundation_auth,foundation_identity,foundation_runtime;
GRANT SELECT,INSERT ON work_submission TO foundation_auth;

CREATE FUNCTION register_submission_parent() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
 VALUES(NEW.tenant_id,'submission',NEW.id,'execute','read');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION register_submission_parent() FROM PUBLIC;
CREATE TRIGGER submission_parent AFTER INSERT ON project_assignment
 FOR EACH ROW EXECUTE FUNCTION register_submission_parent();
INSERT INTO attachment_parent(tenant_id,kind,id,upload_intent,download_intent)
 SELECT tenant_id,'submission',id,'execute','read' FROM project_assignment;
COMMIT;
