BEGIN;
ALTER TABLE project DROP CONSTRAINT project_status_check,
 ADD CONSTRAINT project_status_check CHECK(status IN ('DRAFT','ACTIVE','CLOSED'));
ALTER TABLE project_event DROP CONSTRAINT project_event_shape,
 ADD CONSTRAINT project_event_shape CHECK (
   (kind IN ('CREATE','ACTIVATE','ASSIGN_FOREMAN') AND node_change IS NULL)
   OR (kind IN ('ADD_NODE','RENAME_NODE','REMOVE_NODE') AND node_change IS NOT NULL)
   OR (kind IN ('RENUMBER','EDIT_PROJECT','COPY_BLOCK','ADD_BATCH','CLOSE_PROJECT') AND node_change IS NULL AND detail IS NOT NULL)
 );

-- Readiness is computed from the current facts. Never trust a cached READY flag.
CREATE FUNCTION project_blockers(t uuid,p uuid)
RETURNS TABLE(category text,source uuid,label text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 WITH warehouses AS (
   SELECT w.id,w.name FROM storage_warehouse w WHERE w.tenant_id=t AND w.project_id=p
 ), places AS (
   SELECT a.* FROM stock_location a WHERE a.tenant_id=t AND (a.project_id=p OR a.warehouse_id IN (SELECT id FROM warehouses))
 ), requests AS (
   SELECT r.* FROM supply_request r WHERE r.tenant_id=t AND (r.project_id=p OR r.warehouse_id IN (SELECT id FROM warehouses))
 ), lines AS (
   SELECT b.* FROM supply_balance b JOIN requests r ON b.request_id=r.id WHERE b.tenant_id=t
 ), stock AS (
   SELECT l.location_id,l.material_id,l.asset_id,sum(l.physical) physical,sum(l.held) held,count(*) version
   FROM inventory_legs l JOIN places a ON a.id=l.location_id WHERE l.tenant_id=t
   GROUP BY l.location_id,l.material_id,l.asset_id
 ), final AS (
   SELECT w.*,last.session_id,started.mode,last.kind,last.document
   FROM warehouses w LEFT JOIN LATERAL (
     SELECT * FROM count_event e WHERE e.tenant_id=t AND e.warehouse_id=w.id AND e.kind IN ('START_COUNT','CONFIRM_COUNT','ABORT_COUNT')
     ORDER BY e.version DESC LIMIT 1
   ) last ON true LEFT JOIN count_event started ON started.tenant_id=t AND started.id=last.session_id
 ), zones AS (
   SELECT f.id warehouse,a.id location,checked.id event
   FROM final f JOIN places a ON a.warehouse_id=f.id AND a.active
   LEFT JOIN LATERAL (
     SELECT id FROM count_event e WHERE e.tenant_id=t AND e.session_id=f.session_id AND e.location_id=a.id AND e.kind='COUNT_ZONE'
     ORDER BY version DESC LIMIT 1
   ) checked ON true
 )
 SELECT 'WORK',l.id,w.label FROM project_plan_line l
 JOIN project_work_type w ON w.tenant_id=t AND w.id=l.work_type_id
 LEFT JOIN LATERAL (SELECT quantity FROM project_plan_revision r WHERE r.tenant_id=t AND r.project_id=p AND r.line_id=l.id ORDER BY revision DESC LIMIT 1) r ON true
 LEFT JOIN project_plan_acceptance a ON a.tenant_id=t AND a.project_id=p AND a.line_id=l.id
 WHERE l.tenant_id=t AND l.project_id=p AND coalesce(a.accepted,0) IS DISTINCT FROM r.quantity
 UNION SELECT 'WORK',a.id,a.segment FROM project_assignment_balance a WHERE a.tenant_id=t AND a.project_id=p AND a.accepted<a.retained
 UNION SELECT 'WORK',q.id,a.segment FROM work_review_queue q JOIN project_assignment a ON a.tenant_id=t AND a.project_id=p AND a.id=q.assignment_id
 WHERE q.tenant_id=t AND q.project_id=p AND q.review_id IS NULL
 UNION SELECT 'WORK',d.submission_id,a.segment FROM defect_journal d JOIN project_assignment a ON a.tenant_id=t AND a.project_id=p AND a.id=d.assignment_id
 WHERE d.tenant_id=t AND d.project_id=p AND d.status IN ('OPEN','CHECK')
 UNION SELECT 'WORK',x.id,a.segment FROM extra_request x JOIN project_assignment a ON a.tenant_id=t AND a.project_id=p AND a.id=x.assignment_id
 WHERE x.tenant_id=t AND x.project_id=p AND NOT EXISTS(SELECT 1 FROM extra_decision d WHERE d.tenant_id=t AND d.request_id=x.id)
 UNION SELECT 'REQUEST',r.id,m.name FROM requests r JOIN lines b ON b.request_id=r.id JOIN catalog_material m ON m.tenant_id=t AND m.id=b.material_id
 WHERE b.state IN ('SUBMITTED','REVIEW','NEEDS_REVISION') OR b.outstanding>0
 UNION SELECT 'HOLD',h.hold_id,m.name FROM supply_hold h JOIN lines b ON b.id=h.line_id JOIN catalog_material m ON m.tenant_id=t AND m.id=b.material_id WHERE h.tenant_id=t AND h.remaining>0
 UNION SELECT 'HOLD',a.id,a.name FROM places a WHERE a.successor_id IS NOT NULL OR EXISTS(SELECT 1 FROM stock s WHERE s.location_id=a.id AND s.held<>0)
 UNION SELECT 'HOLD',r.id,m.name FROM consumption_balance r JOIN catalog_material m ON m.tenant_id=t AND m.id=r.material_id WHERE r.tenant_id=t AND r.project_id=p AND r.remaining>0
 UNION SELECT 'HOLD',a.id,m.name FROM brigade_allocation a JOIN catalog_material m ON m.tenant_id=t AND m.id=a.material_id
 WHERE a.tenant_id=t AND a.project_id=p AND a.kind='REQUEST' AND NOT EXISTS(SELECT 1 FROM brigade_allocation d WHERE d.tenant_id=t AND d.request_id=a.id)
 UNION SELECT 'TRANSIT',s.id,s.document FROM supply_transfer s JOIN lines b ON b.id=s.line_id WHERE s.tenant_id=t AND s.remaining>0
 UNION SELECT 'TRANSIT',s.id,s.document FROM custody_state s WHERE s.tenant_id=t AND NOT s.canceled AND s.remaining>0
 AND (EXISTS(SELECT 1 FROM places a WHERE a.id IN (s.from_id,s.target_id,s.transit_id)) OR s.line_id IN (SELECT id FROM lines))
 UNION SELECT CASE WHEN m.usage_type='RETURNABLE' THEN 'ASSET' ELSE 'STOCK' END,a.id,concat_ws(' · ',a.name,m.name)
 FROM stock s JOIN places a ON a.id=s.location_id JOIN catalog_material m ON m.tenant_id=t AND m.id=s.material_id WHERE s.physical<>0
 UNION SELECT 'ASSET',l.id,l.document FROM equipment_loan l JOIN places a ON a.id=l.location_id WHERE l.tenant_id=t AND l.remaining>0
 UNION SELECT 'EXCEPTION',s.id,s.document FROM stock_case_state s JOIN places a ON a.id=s.location_id WHERE s.tenant_id=t AND s.stage<>'CLOSED'
 UNION SELECT 'EXCEPTION',r.id,m.name FROM consumption_balance r JOIN catalog_material m ON m.tenant_id=t AND m.id=r.material_id
 WHERE r.tenant_id=t AND r.project_id=p AND r.excess>0 AND NOT r.resolved
 UNION SELECT 'EXCEPTION',s.id,s.document FROM supply_transfer s JOIN lines b ON b.id=s.line_id WHERE s.tenant_id=t AND s.lost>s.decided
 UNION SELECT 'EXCEPTION',a.id,a.name FROM places a WHERE a.kind IN ('QUARANTINE','SERVICE') AND EXISTS(SELECT 1 FROM stock s WHERE s.location_id=a.id AND s.physical>0)
 UNION SELECT 'TRANSIT',a.id,a.name FROM places a WHERE a.kind='TRANSIT' AND EXISTS(SELECT 1 FROM stock s WHERE s.location_id=a.id AND s.physical>0)
 UNION SELECT 'COUNT',p,'' WHERE NOT EXISTS(SELECT 1 FROM warehouses)
 UNION SELECT 'COUNT',f.id,f.name FROM final f
 WHERE f.kind IS DISTINCT FROM 'CONFIRM_COUNT' OR f.mode IS DISTINCT FROM 'CLOSURE'
 OR NOT EXISTS(SELECT 1 FROM zones z WHERE z.warehouse=f.id)
 OR EXISTS (
    SELECT 1 FROM zones z WHERE z.warehouse=f.id AND (z.event IS NULL OR EXISTS(
      SELECT 1 FROM stock s WHERE s.location_id=z.location AND NOT EXISTS(
        SELECT 1 FROM count_line x WHERE x.tenant_id=t AND x.event_id=z.event AND x.material_id=s.material_id
        AND x.asset_id IS NOT DISTINCT FROM s.asset_id AND x.stock_version=s.version AND x.expected=s.physical AND x.actual=s.physical
      )
    ))
 )
$$;
REVOKE ALL ON FUNCTION project_blockers(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION project_blockers(uuid,uuid) TO foundation_auth;

-- Commands take a shared tenant lock before acquiring domain locks. Closure
-- takes it exclusively, then reads all eight groups in a fresh statement.
-- Guard indirect writes as well, including a transfer targeting another site.
CREATE FUNCTION guard_closed_project() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE
 t uuid := NEW.tenant_id;
 row_data jsonb := to_jsonb(NEW);
 site uuid := (row_data->>'project_id')::uuid;
 wh uuid := (row_data->>'warehouse_id')::uuid;
 loc uuid[] := ARRAY[(row_data->>'location_id')::uuid];
 req uuid;
BEGIN
 IF TG_TABLE_NAME='inventory_fact' THEN loc:=ARRAY[NEW.from_id,NEW.to_id];
 ELSIF TG_TABLE_NAME='custody_move' THEN loc:=ARRAY[NEW.target_id,NEW.transit_id];
 ELSIF TG_TABLE_NAME='supply_event' THEN req:=NEW.request_id;
 ELSIF TG_TABLE_NAME IN ('supply_progress','supply_reservation_event') THEN
   SELECT request_id INTO req FROM supply_line WHERE tenant_id=t AND id=NEW.line_id;
 END IF;
 IF req IS NOT NULL THEN
   SELECT project_id,warehouse_id INTO site,wh FROM supply_request WHERE tenant_id=t AND id=req;
 END IF;
 IF EXISTS(SELECT 1 FROM project p WHERE p.tenant_id=t AND p.status='CLOSED' AND (
   p.id=site OR EXISTS(SELECT 1 FROM storage_warehouse w WHERE w.tenant_id=t AND w.id=wh AND w.project_id=p.id)
   OR EXISTS(SELECT 1 FROM stock_location l WHERE l.tenant_id=t AND l.id=ANY(loc) AND l.project_id=p.id)
 )) THEN RAISE EXCEPTION 'PROJECT_CLOSED' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION guard_closed_project() FROM PUBLIC;
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['storage_warehouse','stock_location','inventory_fact','supply_request','supply_event','supply_progress','supply_reservation_event','custody_move','stock_case','equipment_service_event','count_event','project_assignment_event','project_assignment','project_plan_revision','project_plan_line','work_submission','work_review','material_need','material_norm','brigade_allocation','consumption_report']
 LOOP
   EXECUTE format('CREATE TRIGGER guard_closed BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION guard_closed_project()',rel);
 END LOOP;
END $$;
COMMIT;
