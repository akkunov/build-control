BEGIN;
CREATE TABLE count_event (
 tenant_id uuid NOT NULL, warehouse_id uuid NOT NULL, id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
 session_id uuid, location_id uuid, actor_id uuid NOT NULL REFERENCES iam_user(id),
 kind text NOT NULL CHECK(kind IN ('PLAN_COUNT','START_COUNT','LOCK_ZONE','COUNT_ZONE','INTERRUPT_ZONE','ABORT_COUNT','CONFIRM_COUNT')),
 mode text CHECK(mode IN ('OPENING','PERIODIC','HANDOVER','CLOSURE','DISPUTE')),
 document text NOT NULL, reason text NOT NULL, first_due date, interval_days int CHECK(interval_days>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,warehouse_id,version), UNIQUE(tenant_id,id), UNIQUE(tenant_id,warehouse_id,id),
 FOREIGN KEY(tenant_id,warehouse_id) REFERENCES storage_warehouse(tenant_id,id),
 FOREIGN KEY(tenant_id,warehouse_id,session_id) REFERENCES count_event(tenant_id,warehouse_id,id),
 FOREIGN KEY(tenant_id,location_id) REFERENCES stock_location(tenant_id,id),
 CHECK((kind='PLAN_COUNT')=(session_id IS NULL)),
 CHECK((kind='PLAN_COUNT')=(first_due IS NOT NULL AND interval_days IS NOT NULL)),
 CHECK((kind='START_COUNT')=(mode IS NOT NULL)),
 CHECK((kind IN ('LOCK_ZONE','COUNT_ZONE','INTERRUPT_ZONE'))=(location_id IS NOT NULL))
);
CREATE INDEX count_by_zone ON count_event(tenant_id,session_id,location_id,version DESC);
CREATE TABLE count_line (
 tenant_id uuid NOT NULL, event_id uuid NOT NULL, material_id uuid NOT NULL, asset_id uuid,
 stock_version integer NOT NULL CHECK(stock_version>=0),
 expected numeric NOT NULL CHECK(expected>=0), pending numeric NOT NULL CHECK(pending>=0),
 actual numeric CHECK(actual>=0),
 UNIQUE NULLS NOT DISTINCT(tenant_id,event_id,material_id,asset_id),
 FOREIGN KEY(tenant_id,event_id) REFERENCES count_event(tenant_id,id),
 FOREIGN KEY(tenant_id,material_id) REFERENCES catalog_material(tenant_id,id)
);
CREATE UNIQUE INDEX count_one_asset ON count_line(tenant_id,event_id,asset_id) WHERE asset_id IS NOT NULL;
CREATE VIEW count_state AS
 SELECT w.tenant_id,w.id AS warehouse_id,coalesce(last_event.version,0) AS version,
 s.id AS session_id,s.mode,s.actor_id,s.document,plan.interval_days,
 CASE WHEN closed.created_at IS NULL THEN plan.first_due ELSE (closed.created_at AT TIME ZONE 'Asia/Bishkek')::date+plan.interval_days END AS due
 FROM storage_warehouse w
 LEFT JOIN LATERAL (SELECT version FROM count_event WHERE tenant_id=w.tenant_id AND warehouse_id=w.id ORDER BY version DESC LIMIT 1) last_event ON true
 LEFT JOIN LATERAL (SELECT * FROM count_event WHERE tenant_id=w.tenant_id AND warehouse_id=w.id AND kind IN ('START_COUNT','ABORT_COUNT','CONFIRM_COUNT') ORDER BY version DESC LIMIT 1)s ON s.kind='START_COUNT'
 LEFT JOIN LATERAL (SELECT * FROM count_event WHERE tenant_id=w.tenant_id AND warehouse_id=w.id AND kind='PLAN_COUNT' ORDER BY version DESC LIMIT 1)plan ON true
 LEFT JOIN LATERAL (SELECT e.created_at FROM count_event e JOIN count_event start ON start.tenant_id=e.tenant_id AND start.id=e.session_id WHERE e.tenant_id=w.tenant_id AND e.warehouse_id=w.id AND e.kind='CONFIRM_COUNT' AND e.version>plan.version AND start.mode='PERIODIC' ORDER BY e.version DESC LIMIT 1)closed ON true;
CREATE VIEW count_zone AS
 SELECT s.tenant_id,s.warehouse_id,s.session_id,l.id AS location_id,l.name,l.kind,e.id AS event_id,e.kind AS step,e.version,
 CASE WHEN e.kind='LOCK_ZONE' THEN 'COUNTING' WHEN e.kind='INTERRUPT_ZONE' THEN 'ABORTED'
 WHEN e.kind='COUNT_ZONE' THEN CASE
 WHEN EXISTS(SELECT 1 FROM inventory_balance b WHERE b.tenant_id=s.tenant_id AND b.location_id=l.id AND NOT EXISTS(
 SELECT 1 FROM count_line x WHERE x.tenant_id=s.tenant_id AND x.event_id=e.id AND x.material_id=b.material_id AND x.asset_id IS NOT DISTINCT FROM b.asset_id AND x.stock_version=b.version)) THEN 'RECOUNT'
 WHEN s.mode<>'OPENING' AND EXISTS(SELECT 1 FROM count_line x WHERE x.tenant_id=s.tenant_id AND x.event_id=e.id AND x.actual<>x.expected) THEN 'RECONCILING'
 ELSE 'COUNTED' END ELSE 'PLANNED' END AS stage
 FROM count_state s JOIN stock_location l ON l.tenant_id=s.tenant_id AND l.warehouse_id=s.warehouse_id AND l.active
 LEFT JOIN LATERAL (SELECT id,kind,version FROM count_event WHERE tenant_id=s.tenant_id AND session_id=s.session_id AND location_id=l.id ORDER BY version DESC LIMIT 1)e ON true
 WHERE s.session_id IS NOT NULL;
REVOKE ALL ON count_event,count_line,count_state,count_zone FROM PUBLIC,foundation_auth,foundation_identity,foundation_runtime;
GRANT SELECT,INSERT ON count_event,count_line TO foundation_auth;
GRANT SELECT ON count_state,count_zone TO foundation_auth;
COMMIT;
