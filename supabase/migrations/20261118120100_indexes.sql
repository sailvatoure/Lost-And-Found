-- =============================================================================
-- Phase 8A — Lost & Found Perpustakaan Pusat UGM
-- Migration 2/4 — Indexes and uniqueness guarantees
--
-- Target : Supabase PostgreSQL 15+
-- Safety : CREATE INDEX IF NOT EXISTS only. Does not touch existing data.
-- Apply after 20261118120000_initial_schema.sql.
-- =============================================================================

begin;

-- pg_trgm lives in the `extensions` schema on Supabase and in `public` on a
-- plain PostgreSQL install. Listing both locations means gin_trgm_ops always
-- resolves, whatever the project default is.
set local search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create index if not exists profiles_role_idx
  on public.profiles (role);

-- -----------------------------------------------------------------------------
-- reports
--
-- Admin queues filter by status and category, and always sort newest first.
-- The trigram index supports the free-text search used by the admin table.
-- -----------------------------------------------------------------------------
create index if not exists reports_status_created_idx
  on public.reports (status, created_at desc);

create index if not exists reports_category_created_idx
  on public.reports (category, created_at desc);

create index if not exists reports_created_idx
  on public.reports (created_at desc);

create index if not exists reports_search_trgm_idx
  on public.reports
  using gin (
    (item_name || ' ' || reporter_name || ' ' || tracking_code) gin_trgm_ops
  );

-- -----------------------------------------------------------------------------
-- items
--
-- Public catalogue: status IN (available, ready_for_pickup), optional category
-- and found-date range, sorted by found_date desc. Admin tables also filter by
-- status alone.
-- -----------------------------------------------------------------------------
create index if not exists items_status_found_date_idx
  on public.items (status, found_date desc);

create index if not exists items_category_found_date_idx
  on public.items (category, found_date desc);

create index if not exists items_found_date_idx
  on public.items (found_date desc);

create index if not exists items_created_idx
  on public.items (created_at desc);

create index if not exists items_search_trgm_idx
  on public.items
  using gin (
    (name || ' ' || description_public || ' ' || code) gin_trgm_ops
  );

-- -----------------------------------------------------------------------------
-- claims
--
-- Two partial unique indexes encode the core ownership rules:
--   * at most ONE pending claim per item
--   * at most ONE approved claim per item
--
-- "Prevent multiple pending claims for one item" is therefore a database
-- guarantee, not only an application check.
-- -----------------------------------------------------------------------------
create index if not exists claims_item_idx
  on public.claims (item_id);

create index if not exists claims_status_created_idx
  on public.claims (status, created_at desc);

create unique index if not exists claims_one_pending_per_item
  on public.claims (item_id)
  where status = 'pending';

create unique index if not exists claims_one_approved_per_item
  on public.claims (item_id)
  where status = 'approved';

-- -----------------------------------------------------------------------------
-- activity_logs
--
-- Newest-first feed, per-admin history, per-entity timeline, and JSONB detail
-- lookups.
-- -----------------------------------------------------------------------------
create index if not exists activity_logs_created_idx
  on public.activity_logs (created_at desc);

create index if not exists activity_logs_admin_idx
  on public.activity_logs (admin_id);

create index if not exists activity_logs_entity_idx
  on public.activity_logs (entity_type, entity_id);

create index if not exists activity_logs_details_gin
  on public.activity_logs using gin (details jsonb_path_ops);

-- -----------------------------------------------------------------------------
-- storage_objects
--
-- One row per file; bucket + key is already unique in the table constraint.
-- These indexes support resolving a file from its owner.
-- -----------------------------------------------------------------------------
create index if not exists storage_objects_report_idx
  on public.storage_objects (report_id);

create index if not exists storage_objects_item_idx
  on public.storage_objects (item_id);

create index if not exists storage_objects_claim_idx
  on public.storage_objects (claim_id);

create index if not exists storage_objects_purpose_idx
  on public.storage_objects (purpose);

commit;
