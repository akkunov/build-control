BEGIN;
CREATE TABLE "ba_login_limit" (
  "key" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ba_login_limit_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "ba_login_limit_attempts_check" CHECK ("attempts" > 0)
);
CREATE INDEX "ba_login_limit_expires_at_idx" ON "ba_login_limit" ("expires_at");
REVOKE ALL ON TABLE "ba_login_limit" FROM PUBLIC, foundation_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "ba_login_limit" TO foundation_auth;
COMMIT;
