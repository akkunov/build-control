-- C4: isolated system-administrator assignment and append-only security event.
BEGIN;
CREATE TABLE "iam_system_admin" (
  "user_id" UUID NOT NULL PRIMARY KEY,
  "is_active" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "iam_system_admin_user_id_fkey" FOREIGN KEY ("user_id")
    REFERENCES "iam_user" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE TABLE "auth_security_event" (
  "id" UUID NOT NULL PRIMARY KEY,
  "actor_id" UUID NOT NULL,
  "kind" TEXT NOT NULL,
  "session_count" INTEGER NOT NULL,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "auth_security_event_actor_id_fkey" FOREIGN KEY ("actor_id")
    REFERENCES "iam_user" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "auth_security_event_kind_check" CHECK ("kind" = 'SESSIONS_REVOKED'),
  CONSTRAINT "auth_security_event_count_check" CHECK ("session_count" > 0)
);
CREATE INDEX "auth_security_event_actor_id_occurred_at_idx"
  ON "auth_security_event" ("actor_id", "occurred_at");
REVOKE ALL ON TABLE "iam_system_admin", "auth_security_event"
  FROM PUBLIC, foundation_runtime, foundation_auth;
GRANT INSERT ON TABLE "auth_security_event" TO foundation_auth;
COMMIT;
