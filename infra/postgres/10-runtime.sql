\getenv runtime_password POSTGRES_RUNTIME_PASSWORD

CREATE ROLE foundation_runtime LOGIN PASSWORD :'runtime_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO foundation_runtime', current_database()) \gexec
REVOKE ALL ON SCHEMA public FROM PUBLIC;
