\getenv runtime_password POSTGRES_RUNTIME_PASSWORD

CREATE ROLE foundation_runtime LOGIN PASSWORD :'runtime_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO foundation_runtime', current_database()) \gexec
REVOKE ALL ON SCHEMA public FROM PUBLIC;

-- Auth is an independent DB identity. No login by default.
\getenv auth_password POSTGRES_AUTH_PASSWORD
CREATE ROLE foundation_auth NOLOGIN
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
SELECT :'auth_password' <> '' AS auth_password_set \gset
\if :auth_password_set
ALTER ROLE foundation_auth LOGIN PASSWORD :'auth_password';
\endif
SELECT format('GRANT CONNECT ON DATABASE %I TO foundation_auth', current_database()) \gexec

-- Isolated identity lifecycle role; NOLOGIN by default.
\getenv identity_password POSTGRES_IDENTITY_PASSWORD
CREATE ROLE foundation_identity NOLOGIN
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
SELECT :'identity_password' <> '' AS identity_password_set \gset
\if :identity_password_set
ALTER ROLE foundation_identity LOGIN PASSWORD :'identity_password';
\endif
SELECT format('GRANT CONNECT ON DATABASE %I TO foundation_identity', current_database()) \gexec
