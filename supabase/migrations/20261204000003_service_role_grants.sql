-- The server (route handlers) writes participant data with the service_role key.
-- Newer Supabase projects do not auto-grant privileges on tables created via SQL,
-- so grant them explicitly. service_role bypasses RLS; anon/authenticated are unchanged.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
