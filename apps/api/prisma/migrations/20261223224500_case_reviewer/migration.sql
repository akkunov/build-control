BEGIN;
ALTER TABLE stock_case_event
 ADD COLUMN reviewer_id uuid,
 ADD FOREIGN KEY (tenant_id, reviewer_id) REFERENCES iam_membership(tenant_id,id),
 ADD CHECK ((action='ASSIGN_REVIEWER')=(reviewer_id IS NOT NULL)),
 DROP CONSTRAINT stock_case_event_action_check,
 ADD CONSTRAINT stock_case_event_action_check CHECK(action IN ('ASSIGN_REVIEWER','INVESTIGATE','APPROVE','RETURN','POST_CASE','CLOSE_CASE'));
CREATE OR REPLACE VIEW stock_case_state AS
 SELECT c.*,coalesce(e.version,1) AS version,p.actor_id AS investigator,p.stock_version,p.resolution,p.target_id,p.original_id,
 CASE e.action WHEN 'INVESTIGATE' THEN CASE WHEN p.resolution IN ('WRITE_OFF','ADJUST','REVERSE') THEN 'ESCALATED' ELSE 'INVESTIGATING' END
 WHEN 'APPROVE' THEN 'RESOLUTION_APPROVED' WHEN 'POST_CASE' THEN 'RESOLVED' WHEN 'CLOSE_CASE' THEN 'CLOSED' ELSE 'OPEN' END AS stage,e.reviewer_id
 FROM stock_case c
 LEFT JOIN LATERAL (SELECT version,action,reviewer_id FROM stock_case_event WHERE tenant_id=c.tenant_id AND case_id=c.id ORDER BY version DESC LIMIT 1)e ON true
 LEFT JOIN LATERAL (SELECT actor_id,stock_version,resolution,target_id,original_id FROM stock_case_event WHERE tenant_id=c.tenant_id AND case_id=c.id AND action='INVESTIGATE' ORDER BY version DESC LIMIT 1)p ON e.action NOT IN ('RETURN','ASSIGN_REVIEWER');
CREATE OR REPLACE FUNCTION stock_case_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE s stock_case_state%ROWTYPE;
BEGIN
 IF TG_TABLE_NAME='stock_case' THEN
  IF NEW.hold_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact f WHERE f.tenant_id=NEW.tenant_id AND f.id=NEW.hold_id AND f.kind='HOLD' AND f.from_id=NEW.location_id AND f.material_id=NEW.material_id AND f.asset_id IS NOT DISTINCT FROM NEW.asset_id AND f.quantity=NEW.quantity) THEN RAISE check_violation; END IF;
  INSERT INTO storage_blocker(tenant_id,location_id,kind,source_id) VALUES(NEW.tenant_id,NEW.location_id,'CUSTODY',NEW.id);
 ELSE
  SELECT * INTO STRICT s FROM stock_case_state WHERE tenant_id=NEW.tenant_id AND id=NEW.case_id;
  IF NEW.version<>s.version+1 OR NOT (CASE NEW.action
   WHEN 'ASSIGN_REVIEWER' THEN s.stage='OPEN' AND EXISTS(
     SELECT 1 FROM iam_membership m JOIN stock_location a ON a.tenant_id=m.tenant_id AND a.id=s.location_id
     JOIN iam_membership h ON h.tenant_id=a.tenant_id AND h.id=a.holder_id
     WHERE m.tenant_id=s.tenant_id AND m.id=NEW.reviewer_id AND m.is_active
       AND m.user_id NOT IN (NEW.actor_id,s.holder_id,s.reporter_id,h.user_id))
   WHEN 'INVESTIGATE' THEN s.stage='OPEN' AND (s.reviewer_id IS NULL OR EXISTS(
     SELECT 1 FROM iam_membership m WHERE m.tenant_id=s.tenant_id AND m.id=s.reviewer_id AND m.user_id=NEW.actor_id))
   WHEN 'APPROVE' THEN s.stage IN ('ESCALATED','INVESTIGATING') AND NEW.actor_id NOT IN(s.holder_id,s.reporter_id,s.investigator)
   WHEN 'RETURN' THEN s.stage IN ('ESCALATED','INVESTIGATING','RESOLUTION_APPROVED')
   WHEN 'POST_CASE' THEN s.stage='RESOLUTION_APPROVED'
   WHEN 'CLOSE_CASE' THEN s.stage='RESOLVED' END) THEN RAISE check_violation; END IF;
  IF NEW.action='POST_CASE' THEN
   IF (s.hold_id IS NULL)<>(NEW.release_id IS NULL) OR (s.resolution IN ('FOUND','DISMISS'))<>(NEW.fact_id IS NULL)
   OR (s.hold_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact f WHERE f.tenant_id=s.tenant_id AND f.id=NEW.release_id AND f.hold_id=s.hold_id AND f.quantity=s.quantity))
   OR (NEW.fact_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_fact f WHERE f.tenant_id=s.tenant_id AND f.id=NEW.fact_id AND f.material_id=s.material_id AND f.quantity=s.quantity AND f.asset_id IS NOT DISTINCT FROM s.asset_id AND
    CASE s.resolution WHEN 'WRITE_OFF' THEN f.kind='DISPOSAL' AND f.from_id=s.location_id
     WHEN 'ADJUST' THEN f.kind='RECEIPT' AND f.to_id=s.location_id
     WHEN 'REVERSE' THEN f.kind='CORRECTION' AND f.correction_of=s.original_id AND f.from_id=s.location_id
     ELSE f.kind='MOVE' AND f.from_id=s.location_id AND f.to_id=s.target_id END)) THEN RAISE check_violation; END IF;
  END IF;
  IF NEW.action='CLOSE_CASE' THEN DELETE FROM storage_blocker WHERE tenant_id=s.tenant_id AND source_id=s.id AND kind='CUSTODY'; END IF;
 END IF;
 RETURN NEW;
END $$;
COMMIT;
