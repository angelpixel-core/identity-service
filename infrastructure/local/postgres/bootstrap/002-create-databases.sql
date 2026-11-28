-- Bootstrap 002: Ensure main and test databases exist
SELECT format('CREATE DATABASE %I', :'pg_db')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'pg_db')
\gexec

SELECT format('CREATE DATABASE %I', :'pg_test_db')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'pg_test_db')
\gexec
