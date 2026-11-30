-- =============================================================================
-- Phase 8A — Lost & Found Perpustakaan Pusat UGM
-- Migration 3/4 — Transaction-safe workflow functions, auth triggers, grants
--
-- Target : Supabase PostgreSQL 15+
-- Safety : CREATE OR REPLACE + DROP TRIGGER IF EXISTS. No table changes.
-- Apply after 20261118120100_indexes.sql.
--
-- Every approval workflow runs in a single transaction. The functions lock the
-- rows they depend on (SELECT ... FOR UPDATE) so concurrent reviews cannot
-- double-approve a report or approve two claims for the same item.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Authorization helper
-- -----------------------------------------------------------------------------
create or replace function public.is_admin(p_user_id uuid default auth.uid())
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
  'True when the given profile (default: auth.uid()) has role = admin.';

create or replace function private.assert_admin(p_admin_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if p_admin_id is null then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;

  -- When called with a user JWT, the acting admin must be the caller.
  if auth.uid() is not null and auth.uid() <> p_admin_id then
    raise exception 'ADMIN_MISMATCH' using errcode = '42501';
  end if;

  if not public.is_admin(p_admin_id) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
end;
$$;

comment on function private.assert_admin(uuid) is
  'Rejects calls from non-admin profiles. Service-role and SQL Editor calls pass an explicit admin id.';

-- -----------------------------------------------------------------------------
-- create_report
--
-- Visitor submission. Generates the RPT code, forces status = pending, and
-- relies on the table checks for field validation. Granted to anon because
-- visitors do not authenticate in the MVP.
-- -----------------------------------------------------------------------------
create or replace function public.create_report(
  p_reporter_name       text,
  p_reporter_contact    text,
  p_item_name           text,
  p_category            public.item_category,
  p_description_public  text,
  p_description_private text,
  p_found_date          date,
  p_found_location      public.found_location,
  p_photo_path          text default null,
  p_finder_type         public.finder_type default 'umum'
)
returns public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports;
begin
  insert into public.reports (
    reporter_name, reporter_contact, finder_type, item_name, category,
    description_public, description_private, found_date, found_location,
    photo_path, status
  )
  values (
    btrim(p_reporter_name), btrim(p_reporter_contact), p_finder_type,
    btrim(p_item_name), p_category,
    btrim(p_description_public), btrim(p_description_private), p_found_date,
    p_found_location, p_photo_path, 'pending'
  )
  returning * into v_report;

  return v_report;
end;
$$;

comment on function public.create_report(text, text, text, public.item_category, text, text, date, public.found_location, text, public.finder_type) is
  'Anonymous-safe report submission. Always creates a pending report.';

-- -----------------------------------------------------------------------------
-- approve_report
--
-- Atomically:
--   1. locks the report and verifies it is still pending,
--   2. creates exactly one item (items.report_id is UNIQUE),
--   3. marks the report approved,
--   4. writes an activity_logs entry.
-- Returns the created item id.
-- -----------------------------------------------------------------------------
create or replace function public.approve_report(
  p_report_id         uuid,
  p_admin_id          uuid,
  p_storage_location  text default null,
  p_review_notes      text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_report    public.reports;
  v_item_id   uuid;
  v_item_code text;
  v_storage   text;
  v_note      text;
begin
  perform private.assert_admin(p_admin_id);

  select * into v_report
  from public.reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_report.status <> 'pending' then
    raise exception 'REPORT_ALREADY_REVIEWED' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.items where report_id = v_report.id) then
    raise exception 'REPORT_ALREADY_HAS_ITEM' using errcode = 'P0001';
  end if;

  v_storage := coalesce(
    nullif(btrim(p_storage_location), ''),
    'Rak Barang - Meja Layanan Lantai 1'
  );

  v_note := coalesce(
    nullif(btrim(p_review_notes), ''),
    'Laporan diverifikasi dan barang diterbitkan di katalog.'
  );

  insert into public.items (
    report_id, name, category, description_public,
    found_date, found_location, photo_path, storage_location,
    status, verified_by, verified_at
  )
  values (
    v_report.id, v_report.item_name, v_report.category, v_report.description_public,
    v_report.found_date, v_report.found_location, v_report.photo_path, v_storage,
    'available', p_admin_id, now()
  )
  returning id, code into v_item_id, v_item_code;

  update public.reports
  set status = 'approved',
      reviewed_by = p_admin_id,
      reviewed_at = now(),
      review_notes = v_note
  where id = v_report.id;

  insert into public.activity_logs (admin_id, action, entity_type, entity_id, details)
  values (
    p_admin_id, 'approved', 'report', v_report.id,
    jsonb_build_object(
      'tracking_code', v_report.tracking_code,
      'item_id', v_item_id,
      'item_code', v_item_code,
      'item_name', v_report.item_name,
      'note', v_note
    )
  );

  return v_item_id;
end;
$$;

comment on function public.approve_report(uuid, uuid, text, text) is
  'Approves a pending report, creates its single catalogue item, and logs the decision.';

-- -----------------------------------------------------------------------------
-- reject_report
--
-- Locks the report, verifies it is pending, marks it rejected and logs the
-- decision. Never creates an item.
-- -----------------------------------------------------------------------------
create or replace function public.reject_report(
  p_report_id    uuid,
  p_admin_id     uuid,
  p_review_notes text default null
)
returns public.reports
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_report public.reports;
  v_note   text;
begin
  perform private.assert_admin(p_admin_id);

  select * into v_report
  from public.reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_report.status <> 'pending' then
    raise exception 'REPORT_ALREADY_REVIEWED' using errcode = 'P0001';
  end if;

  v_note := coalesce(
    nullif(btrim(p_review_notes), ''),
    'Laporan belum dapat diverifikasi. Silakan periksa kembali detail laporan.'
  );

  update public.reports
  set status = 'rejected',
      reviewed_by = p_admin_id,
      reviewed_at = now(),
      review_notes = v_note
  where id = p_report_id
  returning * into v_report;

  insert into public.activity_logs (admin_id, action, entity_type, entity_id, details)
  values (
    p_admin_id, 'rejected', 'report', p_report_id,
    jsonb_build_object(
      'tracking_code', v_report.tracking_code,
      'item_name', v_report.item_name,
      'note', v_note
    )
  );

  return v_report;
end;
$$;

comment on function public.reject_report(uuid, uuid, text) is
  'Rejects a pending report without creating an item.';

-- -----------------------------------------------------------------------------
-- create_claim
--
-- Locks the item, requires status = available, inserts a pending claim and
-- returns it. The partial unique index claims_one_pending_per_item turns a
-- second pending claim into a friendly error.
-- -----------------------------------------------------------------------------
create or replace function public.create_claim(
  p_item_id            uuid,
  p_claimant_name      text,
  p_claimant_contact   text,
  p_ownership_evidence text
)
returns public.claims
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_item  public.items;
  v_claim public.claims;
begin
  select * into v_item
  from public.items
  where id = p_item_id
  for update;

  if not found then
    raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_item.status <> 'available' then
    raise exception 'ITEM_NOT_CLAIMABLE' using errcode = 'P0001';
  end if;

  begin
    insert into public.claims (
      item_id, claimant_name, claimant_contact, ownership_evidence, status
    )
    values (
      p_item_id, btrim(p_claimant_name), btrim(p_claimant_contact),
      btrim(p_ownership_evidence), 'pending'
    )
    returning * into v_claim;
  exception
    when unique_violation then
      raise exception 'CLAIM_ALREADY_PENDING' using errcode = 'P0001';
  end;

  return v_claim;
end;
$$;

comment on function public.create_claim(uuid, text, text, text) is
  'Creates a pending claim for an available item; one pending claim per item.';

-- -----------------------------------------------------------------------------
-- review_claim
--
-- Approving locks the claim and its item, re-checks availability, moves the
-- item to ready_for_pickup, and writes two activity rows (claim decision +
-- item transition). Rejecting only updates the claim.
-- -----------------------------------------------------------------------------
create or replace function public.review_claim(
  p_claim_id     uuid,
  p_decision     public.claim_status,
  p_admin_id     uuid,
  p_review_notes text default null
)
returns public.claims
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_claim      public.claims;
  v_item       public.items;
  v_note       text;
  v_previous   public.item_status;
begin
  perform private.assert_admin(p_admin_id);

  if p_decision not in ('approved', 'rejected') then
    raise exception 'INVALID_CLAIM_DECISION' using errcode = 'P0001';
  end if;

  select * into v_claim
  from public.claims
  where id = p_claim_id
  for update;

  if not found then
    raise exception 'CLAIM_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_claim.status <> 'pending' then
    raise exception 'CLAIM_ALREADY_REVIEWED' using errcode = 'P0001';
  end if;

  v_note := coalesce(
    nullif(btrim(p_review_notes), ''),
    case p_decision
      when 'approved' then
        'Kepemilikan terverifikasi. Barang dapat diambil di meja layanan dengan membawa identitas asli.'
      else
        'Bukti kepemilikan belum memadai. Silakan hubungi meja layanan untuk informasi lebih lanjut.'
    end
  );

  if p_decision = 'approved' then
    select * into v_item
    from public.items
    where id = v_claim.item_id
    for update;

    if not found then
      raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
    end if;

    if v_item.status <> 'available' then
      raise exception 'ITEM_NOT_AVAILABLE' using errcode = 'P0001';
    end if;

    if exists (
      select 1
      from public.claims c
      where c.item_id = v_claim.item_id
        and c.status = 'approved'
        and c.id <> v_claim.id
    ) then
      raise exception 'CLAIM_ALREADY_APPROVED_FOR_ITEM' using errcode = 'P0001';
    end if;

    v_previous := v_item.status;

    update public.items
    set status = 'ready_for_pickup'
    where id = v_item.id;

    update public.claims
    set status = 'approved',
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        review_notes = v_note
    where id = p_claim_id
    returning * into v_claim;

    insert into public.activity_logs (admin_id, action, entity_type, entity_id, details)
    values (
      p_admin_id, 'approved', 'claim', p_claim_id,
      jsonb_build_object(
        'tracking_code', v_claim.tracking_code,
        'item_id', v_item.id,
        'item_code', v_item.code,
        'item_name', v_item.name,
        'note', v_note
      )
    );

    insert into public.activity_logs (admin_id, action, entity_type, entity_id, details)
    values (
      p_admin_id, 'status_changed', 'item', v_item.id,
      jsonb_build_object(
        'item_code', v_item.code,
        'item_name', v_item.name,
        'from_status', v_previous,
        'to_status', 'ready_for_pickup',
        'claim_id', p_claim_id,
        'note', format('Klaim %s disetujui; barang siap diambil.', v_claim.tracking_code)
      )
    );

    return v_claim;
  end if;

  update public.claims
  set status = 'rejected',
      reviewed_by = p_admin_id,
      reviewed_at = now(),
      review_notes = v_note
  where id = p_claim_id
  returning * into v_claim;

  insert into public.activity_logs (admin_id, action, entity_type, entity_id, details)
  values (
    p_admin_id, 'rejected', 'claim', p_claim_id,
    jsonb_build_object(
      'tracking_code', v_claim.tracking_code,
      'item_id', v_claim.item_id,
      'note', v_note
    )
  );

  return v_claim;
end;
$$;

comment on function public.review_claim(uuid, public.claim_status, uuid, text) is
  'Approves or rejects a pending claim atomically, moving the item to ready_for_pickup on approval.';

-- -----------------------------------------------------------------------------
-- update_item_status
--
-- Locks the item, blocks returning to available while an approved claim exists,
-- records the transition and logs it.
-- -----------------------------------------------------------------------------
create or replace function public.update_item_status(
  p_item_id  uuid,
  p_status   public.item_status,
  p_admin_id uuid,
  p_note     text default null
)
returns public.items
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_item     public.items;
  v_previous public.item_status;
begin
  perform private.assert_admin(p_admin_id);

  select * into v_item
  from public.items
  where id = p_item_id
  for update;

  if not found then
    raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_item.status = p_status then
    return v_item;
  end if;

  if p_status = 'available' and exists (
    select 1
    from public.claims c
    where c.item_id = v_item.id
      and c.status = 'approved'
  ) then
    raise exception 'ITEM_HAS_APPROVED_CLAIM' using errcode = 'P0001';
  end if;

  v_previous := v_item.status;

  update public.items
  set status = p_status
  where id = v_item.id
  returning * into v_item;

  insert into public.activity_logs (admin_id, action, entity_type, entity_id, details)
  values (
    p_admin_id, 'status_changed', 'item', v_item.id,
    jsonb_build_object(
      'item_code', v_item.code,
      'item_name', v_item.name,
      'from_status', v_previous,
      'to_status', p_status,
      'note', nullif(btrim(p_note), '')
    )
  );

  return v_item;
end;
$$;

comment on function public.update_item_status(uuid, public.item_status, uuid, text) is
  'Admin item lifecycle transition with the approved-claim guard and audit log.';

-- -----------------------------------------------------------------------------
-- Auth triggers
--
-- 1. Every new auth user gets a visitor profile (admins are promoted explicitly).
-- 2. A non-service caller cannot promote their own profile to admin.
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
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Pengguna'
  );

  insert into public.profiles (id, full_name, role)
  values (new.id, left(v_name, 120), 'visitor')
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if new.role is distinct from old.role
     and coalesce(auth.role(), 'postgres')
         not in ('service_role', 'postgres', 'supabase_admin')
     and not public.is_admin(auth.uid())
  then
    raise exception 'PROFILE_ROLE_ESCALATION' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function private.guard_profile_role();

-- -----------------------------------------------------------------------------
-- Function privileges
--
-- Admin RPCs: authenticated staff and service role only.
-- Visitor RPCs: anon is allowed because visitors have no account. Abuse
-- protection (captcha + rate limit) must be added before production; that is
-- a Phase 8B application concern, not a schema concern.
-- -----------------------------------------------------------------------------
revoke all on function public.generate_tracking_code(text) from public, anon, authenticated;
grant execute on function public.generate_tracking_code(text) to service_role;

revoke all on function public.is_admin(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;

revoke all on function public.create_report(
  text, text, text, public.item_category, text, text, date, public.found_location, text, public.finder_type
) from public;
grant execute on function public.create_report(
  text, text, text, public.item_category, text, text, date, public.found_location, text, public.finder_type
) to anon, authenticated, service_role;

revoke all on function public.create_claim(uuid, text, text, text) from public;
grant execute on function public.create_claim(uuid, text, text, text)
  to anon, authenticated, service_role;

revoke all on function public.approve_report(uuid, uuid, text, text) from public, anon;
grant execute on function public.approve_report(uuid, uuid, text, text)
  to authenticated, service_role;

revoke all on function public.reject_report(uuid, uuid, text) from public, anon;
grant execute on function public.reject_report(uuid, uuid, text)
  to authenticated, service_role;

revoke all on function public.review_claim(uuid, public.claim_status, uuid, text) from public, anon;
grant execute on function public.review_claim(uuid, public.claim_status, uuid, text)
  to authenticated, service_role;

revoke all on function public.update_item_status(uuid, public.item_status, uuid, text) from public, anon;
grant execute on function public.update_item_status(uuid, public.item_status, uuid, text)
  to authenticated, service_role;

commit;
