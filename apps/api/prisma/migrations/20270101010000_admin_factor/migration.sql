BEGIN;
-- Only the offline owner can bind or replace a device. The identity service
-- may advance the last accepted time step, never replace its credential.
CREATE TABLE auth_admin_factor (
  user_id uuid PRIMARY KEY REFERENCES ba_user(id) ON DELETE RESTRICT,
  generation uuid NOT NULL UNIQUE,
  sealed text NOT NULL,
  last_step bigint NOT NULL CHECK(last_step >= 0),
  enrolled_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (user_id, generation)
);
CREATE TABLE auth_admin_challenge (
  digest text PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
  credential_tag text NOT NULL,
  generation uuid NOT NULL REFERENCES auth_admin_factor(generation) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX auth_admin_challenge_expiry ON auth_admin_challenge(expires_at);
CREATE INDEX auth_admin_challenge_factor ON auth_admin_challenge(generation);
ALTER TABLE ba_admin_session ADD COLUMN factor_generation uuid,
  ADD FOREIGN KEY (user_id, factor_generation)
  REFERENCES auth_admin_factor(user_id, generation) ON DELETE CASCADE;
ALTER TABLE auth_admin_event DROP CONSTRAINT auth_admin_event_kind_check;
ALTER TABLE auth_admin_event ADD CONSTRAINT auth_admin_event_kind_check CHECK(kind IN (
  'ADMIN_BOOTSTRAPPED','USER_CREATED','ROLES_ASSIGNED','USER_DEACTIVATED',
  'RECOVERY_ISSUED','PASSWORD_RESET','USER_SESSIONS_REVOKED','ADMIN_SESSIONS_REVOKED',
  'FACTOR_ENROLLED','FACTOR_REPLACED','FACTOR_REVOKED','ADMIN_MFA_LOGIN','PERSONAL_RECOVERY_ISSUED'
));
REVOKE ALL ON auth_admin_factor, auth_admin_challenge
  FROM PUBLIC,foundation_runtime,foundation_auth,foundation_identity;
GRANT SELECT,UPDATE(last_step) ON auth_admin_factor TO foundation_identity;
GRANT SELECT,INSERT,DELETE ON auth_admin_challenge TO foundation_identity;
COMMIT;
