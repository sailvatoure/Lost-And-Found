-- =============================================================================
-- Phase 8B — Lost & Found Perpustakaan Pusat UGM
-- Security fixes applied manually to the Supabase project
--
-- Target : Supabase PostgreSQL 15+
-- Apply  : after 20261118120300_security_baseline.sql
-- Safety : idempotent. Drops and recreates the is_admin overloads and the
--          eight RLS policies by name. No table data is changed.
--
-- This migration reconstructs the state that was applied directly to the
-- database:
--   1. is_admin() is the session-based admin check used by RLS.
--   2. is_admin(uuid) has no default argument.
--   3. Eight RLS policies: six on public tables, two on storage.objects.
--   4. SELECT grants to authenticated only.
--
-- Public catalogue access is deliberately NOT enabled:
--   * no public_items view,
--   * no anon SELECT grants or policies,
--   * no anon INSERT/UPDATE/DELETE grants,
--   * visitor report/claim writes remain behind the Phase 8A definer RPCs.
--
-- The earlier Phase 8B proposal (public view, tracking RPC, storage buckets,
-- length caps) was never applied and is preserved in docs/proposed/. It is not
-- part of this migration chain.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Reset the is_admin overloads
--
-- Phase 8A defined is_admin(uuid default auth.uid()). That default makes a
-- zero-argument call ambiguous once is_admin() also exists, and PostgreSQL
-- will not remove a default through CREATE OR REPLACE. Drop both overloads
-- first; CASCADE removes any policy or view that depends on them (the policies
-- are recreated below).
-- -----------------------------------------------------------------------------
drop function if exists public.is_admin() cascade;
drop function if exists public.is_admin(uuid) cascade;

create or replace function public.is_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and p.role = 'admin'
  );
$$;

comment on function public.is_admin(uuid) is
  'True when the given profile has role = admin. Explicit id only; no default argument.';

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin(auth.uid());
$$;

comment on function public.is_admin() is
  'Session-based admin check: true when auth.uid() has role = admin. Used by RLS policies.';

-- Only signed-in users and the server may evaluate the helpers. Policies run
-- as authenticated; anon has no admin path.
revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.is_admin(uuid) from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_admin(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Row Level Security on the six public tables
--
-- Phase 8A already enabled RLS; repeating it keeps this migration correct on a
-- clean database and is a no-op elsewhere.
-- -----------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.reports         enable row level security;
alter table public.items           enable row level security;
alter table public.claims          enable row level security;
alter table public.activity_logs   enable row level security;
alter table public.storage_objects enable row level security;

-- -----------------------------------------------------------------------------
-- 3. Read policies (eight total)
--
-- Every policy is dropped by name first, so re-running the migration or
-- applying it to a database that already has these names does not duplicate
-- them. All policies are SELECT-only and authenticated-only; no policy grants
-- anon access and no policy grants a write.
-- -----------------------------------------------------------------------------
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists admin_read_reports on public.reports;
create policy admin_read_reports on public.reports
  for select to authenticated
  using (public.is_admin());

drop policy if exists admin_read_items on public.items;
create policy admin_read_items on public.items
  for select to authenticated
  using (public.is_admin());

drop policy if exists admin_read_claims on public.claims;
create policy admin_read_claims on public.claims
  for select to authenticated
  using (public.is_admin());

drop policy if exists admin_read_activity_logs on public.activity_logs;
create policy admin_read_activity_logs on public.activity_logs
  for select to authenticated
  using (public.is_admin());

drop policy if exists admin_read_storage_objects on public.storage_objects;
create policy admin_read_storage_objects on public.storage_objects
  for select to authenticated
  using (public.is_admin());

-- Private file buckets. Bucket creation and upload policies are intentionally
-- not part of this migration; these two policies only let staff read existing
-- private objects through the Storage API (for example, signed URLs).
drop policy if exists admin_read_report_photos on storage.objects;
create policy admin_read_report_photos on storage.objects
  for select to authenticated
  using (bucket_id = 'report-photos' and public.is_admin());

drop policy if exists admin_read_claim_evidence on storage.objects;
create policy admin_read_claim_evidence on storage.objects
  for select to authenticated
  using (bucket_id = 'claim-evidence' and public.is_admin());

-- -----------------------------------------------------------------------------
-- 4. Table privileges
--
-- Read-only for authenticated. RLS decides which rows are visible:
--   * profiles: own row, or all rows for admins
--   * reports/items/claims/activity_logs/storage_objects: admins only
--
-- No anon grants. No INSERT/UPDATE/DELETE grants. Visitor submissions and all
-- status/review changes continue to run through the Phase 8A SECURITY DEFINER
-- RPCs, which do not depend on the caller's table privileges.
-- -----------------------------------------------------------------------------
revoke all on public.profiles, public.reports, public.items, public.claims,
              public.activity_logs, public.storage_objects
  from public, anon, authenticated;

grant select on public.profiles, public.reports, public.items, public.claims,
                public.activity_logs, public.storage_objects
  to authenticated;

commit;
