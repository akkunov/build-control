-- Provision foundation_auth separately before deployment; never use migration credentials in auth.
BEGIN;
GRANT USAGE ON SCHEMA public TO foundation_auth;
GRANT SELECT ON TABLE "ba_user", "ba_account" TO foundation_auth;
GRANT SELECT, INSERT, DELETE ON TABLE "ba_session" TO foundation_auth;
GRANT SELECT ON TABLE "iam_user", "iam_organization", "iam_membership",
  "iam_membership_role" TO foundation_auth;
COMMIT;
