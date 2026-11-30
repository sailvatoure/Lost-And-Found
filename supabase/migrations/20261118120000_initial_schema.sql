-- =============================================================================
-- Phase 8A — Lost & Found Perpustakaan Pusat UGM
-- Migration 1/4 — Initial schema
--
-- Target : Supabase PostgreSQL 15+
-- Scope  : extensions, enums, tables, constraints, timestamps, triggers
-- Safety : does NOT drop or recreate anything. Every object is created with
--          IF NOT EXISTS or a guarded DO block, so the file can be re-run.
--
-- Apply with: Supabase Dashboard -> SQL Editor -> paste this file -> Run.
-- Apply in order: 1) this file, 2) indexes, 3) functions, 4) security baseline.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Extensions
-- -----------------------------------------------------------------------------
create extension if not exists pgcrypto;  -- gen_random_uuid()
create extension if not exists pg_trgm;   -- trigram search on catalogue text

-- -----------------------------------------------------------------------------
-- Private schema
--
-- Holds infrastructure that must not be exposed through PostgREST
-- (reference-code counters, trigger helpers). Not part of the public API.
-- -----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Reference-code counters
--
-- Public references are human readable:
--   items    LF-2026-0143
--   reports  RPT-2026-0092
--   claims   CLM-2026-0035
--
-- A counter row per (prefix, year) makes generation atomic and avoids the
-- "scan the table for the highest number" race and the 100-row page limit.
-- -----------------------------------------------------------------------------
create table if not exists private.code_counters (
  kind        text    not null check (kind in ('LF', 'RPT', 'CLM')),
  year        integer not null check (year between 2000 and 2100),
  last_value  integer not null check (last_value >= 0),
  primary key (kind, year)
);

comment on table private.code_counters is
  'Atomic per-year counters for LF/RPT/CLM reference codes. Never exposed via the API.';

create or replace function public.generate_tracking_code(p_prefix text)
returns text
language plpgsql
volatile
security definer
set search_path = public, private
as $$
declare
  v_year integer := extract(year from (now() at time zone 'Asia/Jakarta'))::integer;
  v_next integer;
begin
  if p_prefix not in ('LF', 'RPT', 'CLM') then
    raise exception 'UNKNOWN_CODE_PREFIX: %', p_prefix using errcode = 'P0001';
  end if;

  insert into private.code_counters as c (kind, year, last_value)
  values (p_prefix, v_year, 1)
  on conflict (kind, year)
    do update set last_value = c.last_value + 1
  returning c.last_value into v_next;

  return format('%s-%s-%s', p_prefix, v_year, lpad(v_next::text, 4, '0'));
end;
$$;

comment on function public.generate_tracking_code(text) is
  'Returns a collision-free LF/RPT/CLM code for the current Jakarta year.';

-- -----------------------------------------------------------------------------
-- updated_at trigger helper
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Enumerations
--
-- Values mirror the application domain exactly (src/types/*.ts). Labels shown
-- in the UI stay in the front end; only stable slugs are stored here.
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('admin', 'visitor');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.finder_type as enum (
    'mahasiswa', 'dosen', 'tenaga-kependidikan', 'umum'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.item_category as enum (
    'elektronik', 'dokumen', 'tas', 'buku', 'pakaian', 'aksesori', 'kunci', 'lainnya'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.found_location as enum (
    'Lobby Utama',
    'Ruang Baca Lantai 1',
    'Ruang Baca Lantai 2',
    'Ruang Referensi & Koleksi Khusus',
    'Ruang Diskusi',
    'Area Kantin',
    'Area Parkir',
    'Toilet',
    'Lainnya'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.item_status as enum (
    'available', 'ready_for_pickup', 'picked_up', 'archived'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.claim_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.activity_action as enum (
    'submitted', 'approved', 'rejected', 'status_changed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.activity_entity as enum ('report', 'item', 'claim');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.storage_purpose as enum (
    'report_photo', 'item_photo', 'claim_evidence'
  );
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- profiles
--
-- One row per auth user. Visitors never authenticate in the MVP, but the role
-- column and the default row created by the auth trigger keep the model ready
-- for optional accounts and make administrator management explicit.
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null
              check (char_length(btrim(full_name)) between 2 and 120),
  role        public.user_role not null default 'visitor',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is
  'Staff and (future) visitor profiles. Authorization is driven by role = admin.';
comment on column public.profiles.role is
  'Only admin may reach the admin panel. Promoted manually or by a supervisor.';

-- -----------------------------------------------------------------------------
-- reports
--
-- A visitor submission. Private by default: description_private and the
-- reporter contact must never be exposed to anonymous clients.
-- -----------------------------------------------------------------------------
create table if not exists public.reports (
  id                    uuid primary key default gen_random_uuid(),
  tracking_code         text not null default public.generate_tracking_code('RPT'),
  reporter_name         text not null
                        check (char_length(btrim(reporter_name)) between 2 and 120),
  reporter_contact      text not null
                        check (
                          reporter_contact ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'
                          or reporter_contact ~ '^[0-9+()\-\s]{8,20}$'
                        ),
  finder_type           public.finder_type not null default 'umum',
  item_name             text not null
                        check (char_length(btrim(item_name)) between 3 and 160),
  category              public.item_category not null,
  description_public    text not null
                        check (char_length(btrim(description_public)) >= 10),
  description_private   text not null
                        check (char_length(btrim(description_private)) >= 10),
  found_date            date not null
                        check (found_date <= (now() at time zone 'Asia/Jakarta')::date),
  found_location        public.found_location not null,
  photo_path            text
                        check (
                          photo_path is null
                          or (
                            char_length(btrim(photo_path)) between 1 and 512
                            and photo_path not like '/%'
                            and position('..' in photo_path) = 0
                          )
                        ),
  status                public.report_status not null default 'pending',
  reviewed_by           uuid references public.profiles (id) on delete restrict,
  review_notes          text,
  reviewed_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  constraint reports_tracking_code_key unique (tracking_code),
  constraint reports_tracking_code_format
    check (tracking_code ~ '^RPT-[0-9]{4}-[0-9]{4}$'),
  constraint reports_review_consistency check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  )
);

comment on table public.reports is
  'Visitor found-item submissions awaiting staff verification.';
comment on column public.reports.description_private is
  'Staff-only distinguishing marks. Never rendered on public pages.';
comment on column public.reports.reporter_contact is
  'Email or phone used for tracking. Staff-only.';
comment on column public.reports.finder_type is
  'Self-declared role of the finder (mahasiswa/dosen/tenaga-kependidikan/umum).';

-- -----------------------------------------------------------------------------
-- items
--
-- Published catalogue entries. Created only when a report is approved, but
-- report_id stays nullable so staff can register items found without a report.
-- items.report_id is UNIQUE: one report can never produce two catalogue items.
-- -----------------------------------------------------------------------------
create table if not exists public.items (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null default public.generate_tracking_code('LF'),
  report_id          uuid references public.reports (id) on delete set null,
  name               text not null
                     check (char_length(btrim(name)) between 3 and 160),
  category           public.item_category not null,
  description_public text not null
                     check (char_length(btrim(description_public)) >= 10),
  found_date         date not null
                     check (found_date <= (now() at time zone 'Asia/Jakarta')::date),
  found_location     public.found_location not null,
  photo_path         text
                     check (
                       photo_path is null
                       or (
                         char_length(btrim(photo_path)) between 1 and 512
                         and photo_path not like '/%'
                         and position('..' in photo_path) = 0
                       )
                     ),
  storage_location   text not null default 'Rak Barang - Meja Layanan Lantai 1'
                     check (char_length(btrim(storage_location)) between 1 and 200),
  status             public.item_status not null default 'available',
  verified_by        uuid references public.profiles (id) on delete restrict,
  verified_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint items_code_key unique (code),
  constraint items_code_format check (code ~ '^LF-[0-9]{4}-[0-9]{4}$'),
  constraint items_one_per_report unique (report_id),
  constraint items_verification_consistency
    check ((verified_by is null) = (verified_at is null))
);

comment on table public.items is
  'Verified found items. Only available and ready_for_pickup are public.';
comment on column public.items.report_id is
  'Source report. UNIQUE prevents duplicate catalogue items from one approval.';
comment on column public.items.storage_location is
  'Staff-only physical shelf. Never rendered publicly.';

-- -----------------------------------------------------------------------------
-- claims
--
-- Ownership claims against an item. The evidence is private and is only read
-- by staff. A partial unique index (see migration 2/4) guarantees at most one
-- pending claim and at most one approved claim per item.
-- -----------------------------------------------------------------------------
create table if not exists public.claims (
  id                  uuid primary key default gen_random_uuid(),
  tracking_code       text not null default public.generate_tracking_code('CLM'),
  item_id             uuid not null references public.items (id) on delete restrict,
  claimant_name       text not null
                      check (char_length(btrim(claimant_name)) between 2 and 120),
  claimant_contact    text not null
                      check (
                        claimant_contact ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'
                        or claimant_contact ~ '^[0-9+()\-\s]{8,20}$'
                      ),
  ownership_evidence  text not null
                      check (char_length(btrim(ownership_evidence)) >= 20),
  status              public.claim_status not null default 'pending',
  reviewed_by         uuid references public.profiles (id) on delete restrict,
  review_notes        text,
  reviewed_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint claims_tracking_code_key unique (tracking_code),
  constraint claims_tracking_code_format
    check (tracking_code ~ '^CLM-[0-9]{4}-[0-9]{4}$'),
  constraint claims_review_consistency check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  )
);

comment on table public.claims is
  'Ownership claims. Evidence and claimant identity are never public.';
comment on column public.claims.claimant_contact is
  'Single tracking contact (email or phone) chosen by the claimant.';

-- -----------------------------------------------------------------------------
-- activity_logs
--
-- Immutable audit trail. entity_id is polymorphic on purpose (report/item/
-- claim), so it cannot carry a foreign key. details carries a JSON snapshot so
-- the feed survives later renames.
-- -----------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id           uuid primary key default gen_random_uuid(),
  admin_id     uuid references public.profiles (id) on delete set null,
  action       public.activity_action not null,
  entity_type  public.activity_entity not null,
  entity_id    uuid not null,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),

  constraint activity_logs_details_object
    check (jsonb_typeof(details) = 'object')
);

comment on table public.activity_logs is
  'Append-only administrative audit trail written by the approval RPCs.';
comment on column public.activity_logs.entity_id is
  'Polymorphic id of the report/item/claim referenced by entity_type.';
comment on column public.activity_logs.details is
  'Snapshot such as { item_code, item_name, note, from_status, to_status }.';

-- -----------------------------------------------------------------------------
-- storage_objects
--
-- Application-level registry of files. This is NOT Supabase's internal
-- storage.objects table; it records ownership, bucket, path and integrity
-- metadata for report photos, published item photos and private claim
-- evidence.
-- -----------------------------------------------------------------------------
create table if not exists public.storage_objects (
  id            uuid primary key default gen_random_uuid(),
  report_id     uuid references public.reports (id) on delete cascade,
  item_id       uuid references public.items (id) on delete cascade,
  claim_id      uuid references public.claims (id) on delete cascade,
  purpose       public.storage_purpose not null,
  provider      text not null default 'supabase'
                check (char_length(btrim(provider)) between 1 and 32),
  bucket_name   text not null
                check (char_length(btrim(bucket_name)) between 1 and 63),
  object_key    text not null
                check (
                  char_length(btrim(object_key)) between 1 and 512
                  and object_key not like '/%'
                  and position('..' in object_key) = 0
                ),
  file_size     bigint not null check (file_size > 0 and file_size <= 5242880),
  content_type  text not null
                check (content_type in (
                  'image/jpeg', 'image/png', 'image/webp', 'application/pdf'
                )),
  checksum      text
                check (checksum is null or checksum ~* '^[a-f0-9]{64}$'),
  created_at    timestamptz not null default now(),

  constraint storage_objects_bucket_key_key unique (bucket_name, object_key),
  constraint storage_objects_owner_present
    check (num_nonnulls(report_id, item_id, claim_id) >= 1),
  constraint storage_objects_purpose_owner check (
    (purpose = 'report_photo'   and report_id is not null)
    or (purpose = 'item_photo'  and item_id   is not null)
    or (purpose = 'claim_evidence' and claim_id is not null)
  ),
  constraint storage_objects_photo_is_image check (
    purpose = 'claim_evidence' or content_type like 'image/%'
  )
);

comment on table public.storage_objects is
  'Metadata registry for report photos, item photos and private claim evidence.';
comment on column public.storage_objects.file_size is
  'Bytes. Hard ceiling 5 MiB; the 2 MiB photo rule is enforced by the app/bucket.';
comment on column public.storage_objects.checksum is
  'Optional lowercase SHA-256 hex digest.';

-- -----------------------------------------------------------------------------
-- Timestamp triggers
-- -----------------------------------------------------------------------------
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

drop trigger if exists reports_set_updated_at on public.reports;
create trigger reports_set_updated_at
  before update on public.reports
  for each row execute function private.set_updated_at();

drop trigger if exists items_set_updated_at on public.items;
create trigger items_set_updated_at
  before update on public.items
  for each row execute function private.set_updated_at();

drop trigger if exists claims_set_updated_at on public.claims;
create trigger claims_set_updated_at
  before update on public.claims
  for each row execute function private.set_updated_at();

commit;
