BEGIN;
ALTER TABLE work_submission ADD UNIQUE (tenant_id,project_id,assignment_id,id);
CREATE TABLE work_review (
 tenant_id uuid NOT NULL, project_id uuid NOT NULL, assignment_id uuid NOT NULL,
 id uuid PRIMARY KEY REFERENCES project_assignment_event(id),
 submission_id uuid NOT NULL UNIQUE,
 accepted numeric NOT NULL CHECK(accepted>=0 AND accepted<'Infinity'::numeric),
 returned numeric NOT NULL CHECK(returned>=0 AND returned<'Infinity'::numeric),
 segment text NOT NULL, reason text NOT NULL,
 CHECK ((accepted=0 AND segment='') OR (accepted>0 AND length(btrim(segment)) BETWEEN 1 AND 180)),
 CHECK (returned=0 OR length(btrim(reason)) BETWEEN 1 AND 1000),
 UNIQUE(tenant_id,project_id,assignment_id,submission_id),
 FOREIGN KEY(tenant_id,project_id,assignment_id,submission_id)
 REFERENCES work_submission(tenant_id,project_id,assignment_id,id)
);
CREATE UNIQUE INDEX reviewed_segment ON work_review(tenant_id,project_id,assignment_id,work_key(segment)) WHERE accepted>0;
ALTER TABLE work_submission ADD COLUMN correction_of uuid UNIQUE,
 ADD FOREIGN KEY(tenant_id,project_id,assignment_id,correction_of)
 REFERENCES work_review(tenant_id,project_id,assignment_id,submission_id);

CREATE FUNCTION apply_work_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid;
BEGIN
 IF NOT EXISTS(
 SELECT 1 FROM public.work_submission w
 JOIN public.project_assignment_event src ON src.id=w.id
 JOIN public.project_assignment_event e ON e.id=NEW.id AND e.tenant_id=w.tenant_id AND e.project_id=w.project_id AND e.assignment_id=w.assignment_id
 JOIN public.project_foreman f ON f.tenant_id=e.tenant_id AND f.project_id=e.project_id
 JOIN public.iam_membership m ON m.tenant_id=f.tenant_id AND m.id=f.membership_id AND m.user_id=e.actor_id
 WHERE w.id=NEW.submission_id AND e.actor_id<>src.actor_id AND e.version>w.version AND w.quantity=NEW.accepted+NEW.returned
 ) THEN RAISE EXCEPTION 'invalid review' USING ERRCODE='23514'; END IF;
 UPDATE public.project_assignment x SET accepted=x.accepted+NEW.accepted
 WHERE x.tenant_id=NEW.tenant_id AND x.project_id=NEW.project_id AND x.id=NEW.assignment_id
 AND x.accepted+NEW.accepted<=(SELECT retained FROM public.project_assignment_balance WHERE id=x.id AND tenant_id=x.tenant_id AND project_id=x.project_id)
 RETURNING line_id INTO STRICT target;
 UPDATE public.project_plan_acceptance SET accepted=accepted+NEW.accepted
 WHERE tenant_id=NEW.tenant_id AND project_id=NEW.project_id AND line_id=target;
 IF NOT FOUND THEN RAISE EXCEPTION 'missing plan balance'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION apply_work_review() FROM PUBLIC;
CREATE TRIGGER advance_acceptance AFTER INSERT ON work_review FOR EACH ROW EXECUTE FUNCTION apply_work_review();
CREATE VIEW work_review_queue AS
 SELECT w.*,r.accepted,r.returned,r.segment,r.reason,r.id AS review_id,c.id AS correction_id
 FROM work_submission w LEFT JOIN work_review r ON r.submission_id=w.id
 LEFT JOIN work_submission c ON c.correction_of=w.id;
REVOKE ALL ON work_review,work_review_queue FROM PUBLIC,foundation_auth,foundation_runtime,foundation_identity;
GRANT SELECT,INSERT ON work_review TO foundation_auth;
GRANT SELECT ON work_review_queue TO foundation_auth;
COMMIT;
