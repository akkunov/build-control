-- Existing databases: DBA must provision foundation_identity before migration.
BEGIN;
CREATE TABLE "ba_admin_session" (
  "id" TEXT PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "ba_user" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "token" TEXT NOT NULL UNIQUE,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CHECK ("expires_at" > "created_at")
);
CREATE INDEX "ba_admin_session_user_id_idx" ON "ba_admin_session" ("user_id");
CREATE INDEX "ba_admin_session_expires_at_idx" ON "ba_admin_session" ("expires_at");
CREATE TABLE "auth_recovery_code" (
  "user_id" UUID PRIMARY KEY REFERENCES "iam_user" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "digest" VARCHAR(64) NOT NULL UNIQUE CHECK ("digest" ~ '^[0-9a-f]{64}$'),
  "expires_at" TIMESTAMPTZ(3) NOT NULL
);
CREATE TABLE "auth_admin_event" (
  "id" UUID PRIMARY KEY,
  "actor_id" UUID NOT NULL REFERENCES "iam_user" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "target_id" UUID NOT NULL REFERENCES "iam_user" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "tenant_id" UUID REFERENCES "iam_organization" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "kind" TEXT NOT NULL CHECK ("kind" IN (
    'ADMIN_BOOTSTRAPPED', 'USER_CREATED', 'ROLES_ASSIGNED', 'USER_DEACTIVATED',
    'RECOVERY_ISSUED', 'PASSWORD_RESET', 'USER_SESSIONS_REVOKED', 'ADMIN_SESSIONS_REVOKED'
  )),
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "auth_admin_event_actor_id_occurred_at_idx" ON "auth_admin_event" ("actor_id", "occurred_at");
CREATE INDEX "auth_admin_event_target_id_occurred_at_idx" ON "auth_admin_event" ("target_id", "occurred_at");
REVOKE ALL ON TABLE "ba_admin_session", "auth_recovery_code", "auth_admin_event"
  FROM PUBLIC, foundation_runtime, foundation_auth, foundation_identity;
GRANT USAGE ON SCHEMA public TO foundation_identity;
GRANT SELECT ON TABLE "iam_system_admin", "iam_organization" TO foundation_identity;
GRANT SELECT, INSERT ON TABLE "iam_user", "ba_user", "ba_account", "iam_membership", "iam_membership_role"
  TO foundation_identity;
GRANT UPDATE ("is_active", "updated_at") ON "iam_user", "iam_membership" TO foundation_identity;
GRANT UPDATE ("password", "updated_at") ON "ba_account" TO foundation_identity;
GRANT DELETE ON "iam_membership_role" TO foundation_identity;
GRANT SELECT, DELETE ON "ba_session" TO foundation_identity;
GRANT SELECT, INSERT, DELETE ON "ba_admin_session", "auth_recovery_code" TO foundation_identity;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ba_login_limit" TO foundation_identity;
GRANT INSERT ON "auth_admin_event" TO foundation_identity;
COMMIT;
