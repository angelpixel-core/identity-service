-- Bootstrap 001: Ensure primary PostgreSQL application role exists
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'pg_user', :'pg_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'pg_user')
\gexec
