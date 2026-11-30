-- Phase 11B — report photo and claim evidence metadata grants.
--
-- STATUS: NOT APPLIED to the live project. Apply through the Supabase SQL
-- Editor (or an authorized migration run); this repository has no database
-- credentials or management token.
--
-- Why this is needed:
--   The visitor report and claim flows upload files to the private
--   `report-images` / `claim-evidence` buckets with the server-only secret key,
--   store the report path in `public.reports.photo_path`, and then record the
--   file metadata in `public.storage_objects`. Phase 8B revoked table privileges
--   from PUBLIC and the live `service_role` also lacks them, so the metadata
--   insert currently returns `42501 permission denied for table storage_objects`.
--
-- Scope:
--   Only the metadata table used by the storage adapter. RLS remains enabled;
--   service_role is a server-only role and no grant is added to anon or
--   authenticated. No table, function, or policy is created or dropped.
--
-- Verify after applying:
--   select has_table_privilege('service_role', 'public.storage_objects', 'INSERT');
--   select has_table_privilege('service_role', 'public.storage_objects', 'SELECT');
--   select has_table_privilege('service_role', 'public.storage_objects', 'DELETE');

begin;

grant select, insert, delete on table public.storage_objects to service_role;

commit;
