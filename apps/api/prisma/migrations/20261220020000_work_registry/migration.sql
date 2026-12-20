BEGIN;
ALTER TABLE project_work_type
  ADD COLUMN code text,
  ADD COLUMN label_ky text,
  ADD COLUMN category text,
  ADD COLUMN active boolean NOT NULL DEFAULT true,
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  ADD CONSTRAINT complete_work_type CHECK (
    (code IS NULL AND label_ky IS NULL AND category IS NULL) OR
    (code IS NOT NULL AND label_ky IS NOT NULL AND category IS NOT NULL AND
     btrim(code) <> '' AND btrim(label_ky) <> '' AND btrim(category) <> '')
  );

-- Preserve legacy rows, including any pre-existing homonyms.
CREATE FUNCTION work_key(value text) RETURNS text LANGUAGE sql IMMUTABLE STRICT
  RETURN lower(translate(normalize(btrim(value), NFC),
    'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯҢӨҮ','абвгдеёжзийклмнопрстуфхцчшщъыьэюяңөү'));
CREATE UNIQUE INDEX work_code_key ON project_work_type(tenant_id,work_key(code));
CREATE UNIQUE INDEX work_ru_key ON project_work_type(tenant_id,work_key(label)) WHERE code IS NOT NULL;
CREATE UNIQUE INDEX work_ky_key ON project_work_type(tenant_id,work_key(label_ky));

CREATE TABLE project_work_event (
  tenant_id uuid NOT NULL, work_id uuid NOT NULL, version integer NOT NULL,
  id uuid NOT NULL UNIQUE, actor_id uuid NOT NULL, reason text,
  occurred_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
  snapshot jsonb NOT NULL,
  PRIMARY KEY(tenant_id,work_id,version),
  FOREIGN KEY(tenant_id,work_id) REFERENCES project_work_type(tenant_id,id),
  FOREIGN KEY(tenant_id,actor_id) REFERENCES iam_membership(tenant_id,user_id),
  CHECK(version=1 OR (reason IS NOT NULL AND btrim(reason)<>''))
);
REVOKE ALL ON project_work_event FROM PUBLIC, foundation_auth, foundation_runtime, foundation_identity;
GRANT SELECT,INSERT ON project_work_event TO foundation_auth;
GRANT UPDATE(label,label_ky,category,code,active,version) ON project_work_type TO foundation_auth;
COMMIT;
