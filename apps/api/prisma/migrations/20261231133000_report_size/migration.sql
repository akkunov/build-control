BEGIN;
ALTER TABLE report_job ADD COLUMN too_large boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT report_job_size_terminal CHECK (NOT too_large OR (snapshot IS NULL AND content IS NULL));
GRANT UPDATE(too_large) ON report_job TO foundation_auth;
COMMIT;
