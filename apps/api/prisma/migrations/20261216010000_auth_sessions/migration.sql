-- DEV-04.2A: private pre-auth transaction and session records.
BEGIN;
CREATE TABLE "auth_login_attempt" (
  "state_hash" CHAR(64) NOT NULL,
  "binding_hash" CHAR(64) NOT NULL,
  "nonce" VARCHAR(43) NOT NULL,
  "verifier" VARCHAR(43) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "auth_login_attempt_pkey" PRIMARY KEY ("state_hash"),
  CONSTRAINT "auth_login_attempt_hash_check" CHECK (
    "state_hash" ~ '^[a-f0-9]{64}$' AND "binding_hash" ~ '^[a-f0-9]{64}$'
  ),
  CONSTRAINT "auth_login_attempt_secret_check" CHECK (
    "nonce" ~ '^[A-Za-z0-9_-]{43}$' AND "verifier" ~ '^[A-Za-z0-9_-]{43}$'
  )
);
CREATE INDEX "auth_login_attempt_expires_at_idx" ON "auth_login_attempt" ("expires_at");
CREATE TABLE "auth_session" (
  "token_hash" CHAR(64) NOT NULL,
  "identity_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "idle_expires_at" TIMESTAMPTZ(3) NOT NULL,
  "revoked_at" TIMESTAMPTZ(3),
  CONSTRAINT "auth_session_pkey" PRIMARY KEY ("token_hash"),
  CONSTRAINT "auth_session_token_hash_check" CHECK ("token_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "auth_session_expiry_check" CHECK (
    "created_at" < "idle_expires_at" AND "idle_expires_at" <= "expires_at"
  ),
  CONSTRAINT "auth_session_identity_id_fkey" FOREIGN KEY ("identity_id")
    REFERENCES "iam_external_identity" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "auth_session_identity_id_idx" ON "auth_session" ("identity_id");
CREATE INDEX "auth_session_expires_at_idx" ON "auth_session" ("expires_at");
REVOKE ALL ON TABLE "auth_login_attempt", "auth_session" FROM PUBLIC, foundation_runtime;
COMMIT;
