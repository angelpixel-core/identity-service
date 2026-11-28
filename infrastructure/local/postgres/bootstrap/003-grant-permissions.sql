-- Bootstrap 003: Grant database privileges to primary PostgreSQL user
SELECT format('GRANT ALL PRIVILEGES ON DATABASE %I TO %I', :'pg_db', :'pg_user')
\gexec

SELECT format('GRANT ALL PRIVILEGES ON DATABASE %I TO %I', :'pg_test_db', :'pg_user')
\gexec
