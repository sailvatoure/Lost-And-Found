-- =============================================================================
-- Phase 8B — Lost & Found Perpustakaan Pusat UGM
-- Proposed migration 5 — Access control, RLS policies, public view, storage
--
-- Target : Supabase PostgreSQL 15+
-- Apply after the four Phase 8A migrations.
-- Safety : additive and re-runnable. Drops no table and no existing policy
--          except the ones it recreates by name. No data is deleted.
--
-- NOTE: section 2 (`track_submission`) is superseded by the applied migration
-- `supabase/migrations/20261128130000_phase_12g_tracking_lookup.sql`, which adds
-- `review_note` and `item_status`. Apply that migration for the current
-- tracking shape; this file is kept as the original access-control design.
--
-- This migration implements the design in:
--   docs/phase-8b-security-audit.md
--   docs/phase-8b-access-matrix.md
--
-- Summary:
--   1. Public catalogue view (safe columns only, public statuses only)
--   2. Contact-match helper + anonymous-safe tracking RPC
--   3. Admin SELECT policies on the five operational tables + profiles
--   4. Explicit table grants for authenticated (RLS still filters rows)
--   5. Private-schema function privilege hardening
--   6. Signup trigger robustness + text length caps (anti-abuse)
--   7. Storage buckets and the admin-only evidence read policy
--
-- Nothing here grants visitors direct access to base tables or private files.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Public catalogue view
--
-- The base items table contains staff-only fields (storage_location,
-- report_id, verified_by, verified_at). This view is the only public read
-- path and deliberately lists every exposed column explicitly.
--
-- security_barrier = true keeps user-supplied predicates from being evaluated
-- before the public-status filter. The trade-off is that public search cannot
-- use the items trigram indexes; at catalogue scale this is acceptable (see
-- the audit's residual risk R-09).
--
-- The view is owned by the migration role and runs with owner privileges, so
-- it is not blocked by the deny-all RLS policies on public.items. It is also
-- why this view must never gain a private column.
-- -----------------------------------------------------------------------------
create or replace view public.public_items
with (security_barrier = true, security_invoker = false)
as
select
  i.id,
  i.code,
  i.name,
  i.category,
  i.description_public,
  i.found_date,
  i.found_location,
  i.photo_path,
  i.status,
  i.created_at,
  i.updated_at
from public.items i
where i.status in ('available', 'ready_for_pickup');

comment on view public.public_items is
  'Public catalogue contract: safe item columns only, only available/ready_for_pickup rows. Never add private columns.';
comment on column public.public_items.photo_path is
  'Bucket-relative object key. Resolve the bucket via public.storage_objects; do not treat this as a URL.';
comment on column public.public_items.status is
  'Only available and ready_for_pickup are reachable through this view.';

revoke all on public.public_items from public, anon, authenticated;
grant select on public.public_items to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Tracking helper and anonymous-safe tracking RPC
--
-- Visitors cannot read reports or claims directly. Tracking therefore needs a
-- narrowly scoped function that:
--   * requires the tracking code AND the contact used at submission,
--   * returns no row when either does not match (no "exists" oracle),
--   * returns only the fields the /track page already displays.
--
-- The application's contactsMatch() compares phone digits. The database helper
-- is deliberately stricter: emails only match exactly (case-insensitive) and
-- are never normalised into digits, so an email containing digits cannot be
-- matched by a phone number.
-- -----------------------------------------------------------------------------
create or replace function private.contact_matches(p_stored text, p_input text)
returns boolean
language sql
immutable
set search_path = pg_catalog, public, private
as $$
  select case
    when nullif(btrim(p_stored), '') is null then false
    when nullif(btrim(p_input), '') is null then false
    when lower(btrim(p_stored)) = lower(btrim(p_input)) then true
    when position('@' in p_stored) > 0 or position('@' in p_input) > 0 then false
    else
      length(regexp_replace(p_stored, '\D', '', 'g')) >= 8
      and regexp_replace(p_stored, '\D', '', 'g')
          = regexp_replace(p_input, '\D', '', 'g')
  end;
$$;

comment on function private.contact_matches(text, text) is
  'Contact comparison for tracking. Emails match exactly; phones match on digits when both sides are phone-like.';

revoke all on function private.contact_matches(text, text)
  from public, anon, authenticated;

create or replace function public.track_submission(p_code text, p_contact text)
returns table (
  tracking_code text,
  kind          text,
  status        text,
  item_name     text,
  item_code     text,
  submitted_at  timestamptz,
  can_collect   boolean
)
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_code    text := upper(btrim(coalesce(p_code, '')));
  v_contact text := btrim(coalesce(p_contact, ''));
begin
  if v_code ~ '^RPT-[0-9]{4}-[0-9]{4}$' then
    return query
    select
      r.tracking_code,
      'report'::text,
      r.status::text,
      r.item_name,
      i.code,
      r.created_at,
      false
    from public.reports r
    left join public.items i on i.report_id = r.id
    where r.tracking_code = v_code
      and private.contact_matches(r.reporter_contact, v_contact);

  elsif v_code ~ '^CLM-[0-9]{4}-[0-9]{4}$' then
    return query
    select
      c.tracking_code,
      'claim'::text,
      c.status::text,
      i.name,
      i.code,
      c.created_at,
      (c.status = 'approved' and i.status = 'ready_for_pickup')
    from public.claims c
    join public.items i on i.id = c.item_id
    where c.tracking_code = v_code
      and private.contact_matches(c.claimant_contact, v_contact);
  end if;

  return;
end;
$$;

comment on function public.track_submission(text, text) is
  'Anonymous-safe status lookup. Requires code + matching contact and returns only public status fields.';

revoke all on function public.track_submission(text, text)
  from public, anon, authenticated;
grant execute on function public.track_submission(text, text)
  to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Admin SELECT policies
--
-- Role is resolved from public.profiles by is_admin(auth.uid()), never from a
-- client-supplied value or from the JWT role claim ("authenticated" only says
-- the user has an account, not that they are staff).
--
-- All writes stay behind the Phase 8A SECURITY DEFINER RPCs; no INSERT,
-- UPDATE or DELETE grants are issued in this migration.
-- -----------------------------------------------------------------------------
drop policy if exists admin_read_reports on public.reports;
create policy admin_read_reports on public.reports
  for select to authenticated
  using (public.is_admin(auth.uid()));

drop policy if exists admin_read_items on public.items;
create policy admin_read_items on public.items
  for select to authenticated
  using (public.is_admin(auth.uid()));

drop policy if exists admin_read_claims on public.claims;
create policy admin_read_claims on public.claims
  for select to authenticated
  using (public.is_admin(auth.uid()));

drop policy if exists admin_read_activity_logs on public.activity_logs;
create policy admin_read_activity_logs on public.activity_logs
  for select to authenticated
  using (public.is_admin(auth.uid()));

drop policy if exists admin_read_storage_objects on public.storage_objects;
create policy admin_read_storage_objects on public.storage_objects
  for select to authenticated
  using (public.is_admin(auth.uid()));

-- Profiles: a signed-in user may read their own row; admins may read all rows
-- (needed to resolve reviewer/actor names). No UPDATE grant is issued, so
-- role and name changes remain service-role/owner operations.
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin(auth.uid()));

-- -----------------------------------------------------------------------------
-- 4. Table grants
--
-- SELECT only, and only where a policy exists. RLS filters the rows; the
-- grants merely allow PostgREST to reach the policy instead of failing at the
-- privilege check. anon receives nothing here.
-- -----------------------------------------------------------------------------
grant select on public.profiles        to authenticated;
grant select on public.reports         to authenticated;
grant select on public.items           to authenticated;
grant select on public.claims          to authenticated;
grant select on public.activity_logs   to authenticated;
grant select on public.storage_objects to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Private-schema privilege hardening
--
-- The Phase 8A baseline relies on revoked schema USAGE. These functions also
-- default to EXECUTE for PUBLIC, so an accidental USAGE grant would expose
-- them. Revoke EXECUTE explicitly. Trigger execution is not affected: the
-- trigger was validated when it was created, and the definer-owned RPCs run
-- as the function owner.
-- -----------------------------------------------------------------------------
revoke all on function private.set_updated_at()      from public, anon, authenticated;
revoke all on function private.assert_admin(uuid)    from public, anon, authenticated;
revoke all on function private.handle_new_user()     from public, anon, authenticated;
revoke all on function private.guard_profile_role()  from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. Signup trigger robustness and input caps
--
-- 6a. profiles.full_name requires 2..120 characters. A user whose metadata
--     name and email prefix are both shorter than 2 characters currently makes
--     the trigger raise, which aborts signup. Fall back to a safe default.
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_name text;
begin
  v_name := btrim(coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    ''
  ));

  if char_length(v_name) < 2 then
    v_name := 'Pengguna';
  end if;

  insert into public.profiles (id, full_name, role)
  values (new.id, left(v_name, 120), 'visitor')
  on conflict (id) do nothing;

  return new;
end;
$$;

-- The new function body must keep the same privilege posture as before.
revoke all on function private.handle_new_user() from public, anon, authenticated;

-- 6b. Anonymous submissions are only bounded from below (minimum lengths).
--     Add upper bounds so a single request cannot store a multi-megabyte
--     description. NOT VALID avoids rewriting/scanning existing rows; the
--     limit is enforced for every new insert and update.
-- -----------------------------------------------------------------------------
alter table public.reports
  drop constraint if exists reports_description_public_length,
  drop constraint if exists reports_description_private_length,
  drop constraint if exists reports_review_notes_length;

alter table public.reports
  add constraint reports_description_public_length
    check (char_length(description_public) <= 4000) not valid,
  add constraint reports_description_private_length
    check (char_length(description_private) <= 4000) not valid,
  add constraint reports_review_notes_length
    check (review_notes is null or char_length(review_notes) <= 2000) not valid;

alter table public.items
  drop constraint if exists items_description_public_length;

alter table public.items
  add constraint items_description_public_length
    check (char_length(description_public) <= 4000) not valid;

alter table public.claims
  drop constraint if exists claims_ownership_evidence_length,
  drop constraint if exists claims_review_notes_length;

alter table public.claims
  add constraint claims_ownership_evidence_length
    check (char_length(ownership_evidence) <= 4000) not valid,
  add constraint claims_review_notes_length
    check (review_notes is null or char_length(review_notes) <= 2000) not valid;

-- -----------------------------------------------------------------------------
-- 7. Storage buckets and policies
--
-- Three buckets keep the file classes separate:
--   item-photos     public   published catalogue photos (2 MiB, images)
--   report-photos   private  unapproved submission photos (2 MiB, images)
--   claim-evidence  private  ownership proof (5 MiB, images + PDF)
--
-- Report photos must stay private until staff approve the report. The server
-- copies/moves the object into item-photos during approval; the approval RPC
-- copies only the key string, so bucket resolution must use storage_objects.
--
-- Uploads are performed only by trusted server code holding the service_role
-- key. No INSERT policy exists for anon or authenticated. Reads:
--   * item-photos is public by design (public URL),
--   * report-photos and claim-evidence are readable by admins through signed
--     URLs, which is why the SELECT policy below exists.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'item-photos',
    'item-photos',
    true,
    2097152,
    array['image/jpeg', 'image/png', 'image/webp']::text[]
  ),
  (
    'report-photos',
    'report-photos',
    false,
    2097152,
    array['image/jpeg', 'image/png', 'image/webp']::text[]
  ),
  (
    'claim-evidence',
    'claim-evidence',
    false,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::text[]
  )
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists admin_read_report_photos on storage.objects;
create policy admin_read_report_photos on storage.objects
  for select to authenticated
  using (
    bucket_id = 'report-photos'
    and public.is_admin(auth.uid())
  );

drop policy if exists admin_read_claim_evidence on storage.objects;
create policy admin_read_claim_evidence on storage.objects
  for select to authenticated
  using (
    bucket_id = 'claim-evidence'
    and public.is_admin(auth.uid())
  );

commit;
