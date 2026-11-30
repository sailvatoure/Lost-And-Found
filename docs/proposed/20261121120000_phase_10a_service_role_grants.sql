-- Phase 10A — service_role grants for the server-side storage adapter.
--
-- STATUS: NOT APPLIED. Do not run without approval.
--
-- Why this is needed:
--   Phase 8B revoked table privileges from PUBLIC/anon/authenticated. In this
--   project service_role also lacks them, so the server-only storage adapter
--   receives `42501 permission denied for table ...` when it:
--     - inserts/deletes public.storage_objects,
--     - reads profiles (admin re-check for private evidence),
--     - reads items (public status + photo_path for the catalogue route).
--
--   Storage object uploads themselves already work with the secret key
--   (`npm run check:storage`). Only the PostgREST metadata/authorization reads
--   and writes fail.
--
-- Scope: only the tables and privileges the storage adapter uses. Do not grant
-- writes to any other table.
--
-- After applying, verify from the server:
--   select has_table_privilege('service_role', 'public.storage_objects', 'INSERT');
--   select has_table_privilege('service_role', 'public.storage_objects', 'SELECT');
--   select has_table_privilege('service_role', 'public.storage_objects', 'DELETE');
--   select has_table_privilege('service_role', 'public.profiles', 'SELECT');
--   select has_table_privilege('service_role', 'public.items', 'SELECT');

grant select, insert, delete on table public.storage_objects to service_role;
grant select on table public.profiles to service_role;
grant select on table public.items to service_role;

-- No UPDATE grant is needed: metadata rows are replaced, never edited.
-- No grants to anon or authenticated are added by this file.
