-- REV-01: authentication profile references the existing IAM user.
BEGIN;
CREATE TABLE "ba_user" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "email_verified" BOOLEAN NOT NULL DEFAULT false,
  "image" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ba_user_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ba_user_id_fkey" FOREIGN KEY ("id") REFERENCES "iam_user" ("id")
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "ba_user_email_canonical" CHECK (
    "email" = lower(btrim("email")) AND length("email") BETWEEN 3 AND 254
  )
);
CREATE UNIQUE INDEX "ba_user_email_key" ON "ba_user" ("email");

CREATE TABLE "ba_account" (
  "id" TEXT NOT NULL,
  "user_id" UUID NOT NULL,
  "account_id" TEXT NOT NULL,
  "provider_id" TEXT NOT NULL,
  "access_token" TEXT,
  "refresh_token" TEXT,
  "id_token" TEXT,
  "access_token_expires_at" TIMESTAMPTZ(3),
  "refresh_token_expires_at" TIMESTAMPTZ(3),
  "scope" TEXT,
  "password" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ba_account_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ba_account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "ba_user" ("id")
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "ba_account_credential_only" CHECK (
    "provider_id" = 'credential' AND "account_id" = "user_id"::text
    AND "password" IS NOT NULL AND length("password") > 0
    AND "access_token" IS NULL AND "refresh_token" IS NULL AND "id_token" IS NULL
    AND "access_token_expires_at" IS NULL AND "refresh_token_expires_at" IS NULL
    AND "scope" IS NULL
  )
);
CREATE UNIQUE INDEX "ba_account_provider_id_account_id_key" ON "ba_account" ("provider_id", "account_id");
CREATE INDEX "ba_account_user_id_idx" ON "ba_account" ("user_id");

CREATE TABLE "ba_session" (
  "id" TEXT NOT NULL,
  "user_id" UUID NOT NULL,
  "token" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ba_session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ba_session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "ba_user" ("id")
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "ba_session_expiry_check" CHECK ("expires_at" > "created_at")
);
CREATE UNIQUE INDEX "ba_session_token_key" ON "ba_session" ("token");
CREATE INDEX "ba_session_user_id_idx" ON "ba_session" ("user_id");
CREATE INDEX "ba_session_expires_at_idx" ON "ba_session" ("expires_at");

CREATE TABLE "ba_verification" (
  "id" TEXT NOT NULL,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ba_verification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ba_verification_identifier_idx" ON "ba_verification" ("identifier");
CREATE INDEX "ba_verification_expires_at_idx" ON "ba_verification" ("expires_at");

REVOKE ALL ON TABLE "ba_user", "ba_account", "ba_session", "ba_verification"
  FROM PUBLIC, foundation_runtime;
COMMIT;
