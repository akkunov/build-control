-- DEV-04.1: additive IAM data foundation. No runtime grants or seed accounts.
BEGIN;

CREATE TYPE "IamRole" AS ENUM ('DIR', 'ENG', 'BRG', 'WH');

CREATE TABLE "iam_organization" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "iam_organization_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "iam_organization_name_nonempty" CHECK (length(btrim("name")) > 0)
);

CREATE TABLE "iam_user" (
  "id" UUID NOT NULL,
  "display_name" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "iam_user_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "iam_user_display_name_nonempty" CHECK (length(btrim("display_name")) > 0)
);

CREATE TABLE "iam_external_identity" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "issuer" VARCHAR(512) NOT NULL,
  "subject" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "iam_external_identity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "iam_external_identity_issuer_nonempty" CHECK (length(btrim("issuer")) > 0),
  CONSTRAINT "iam_external_identity_subject_nonempty" CHECK (length(btrim("subject")) > 0),
  CONSTRAINT "iam_external_identity_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "iam_user" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX "iam_external_identity_issuer_subject_key"
  ON "iam_external_identity" ("issuer", "subject");
CREATE INDEX "iam_external_identity_user_id_idx" ON "iam_external_identity" ("user_id");

CREATE TABLE "iam_membership" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "iam_membership_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "iam_membership_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "iam_organization" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "iam_membership_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "iam_user" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX "iam_membership_tenant_id_id_key" ON "iam_membership" ("tenant_id", "id");
CREATE UNIQUE INDEX "iam_membership_tenant_id_user_id_key" ON "iam_membership" ("tenant_id", "user_id");
CREATE INDEX "iam_membership_user_id_idx" ON "iam_membership" ("user_id");

CREATE TABLE "iam_membership_role" (
  "tenant_id" UUID NOT NULL,
  "membership_id" UUID NOT NULL,
  "role" "IamRole" NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "iam_membership_role_pkey" PRIMARY KEY ("tenant_id", "membership_id", "role"),
  CONSTRAINT "iam_membership_role_tenant_id_membership_id_fkey"
    FOREIGN KEY ("tenant_id", "membership_id")
    REFERENCES "iam_membership" ("tenant_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

REVOKE ALL ON TABLE "iam_organization", "iam_user", "iam_external_identity",
  "iam_membership", "iam_membership_role" FROM PUBLIC, foundation_runtime;

COMMIT;
