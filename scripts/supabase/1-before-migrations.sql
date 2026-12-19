-- Run once in the Supabase SQL editor, BEFORE the migrations.
-- Replace CHANGE_ME with a long random password; it goes into DATABASE_URL.
-- The application role owns nothing and cannot bypass row-level security.
CREATE ROLE salondesk_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD 'CHANGE_ME';
