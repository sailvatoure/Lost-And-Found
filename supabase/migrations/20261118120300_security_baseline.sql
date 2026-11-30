-- =============================================================================
-- Phase 8A — Lost & Found Perpustakaan Pusat UGM
-- Migration 4/4 — Security baseline
--
-- Target : Supabase PostgreSQL 15+
-- Safety : enables RLS and revokes direct table access. Drops nothing.
-- Apply after 20261118120200_functions.sql.
--
-- This migration is deliberately deny-by-default. Table and column policies
-- are added in Phase 8B together with the app integration. Until then:
--   * anon / authenticated cannot read or write the tables directly,
--   * the security-definer RPCs remain the only write path,
--   * service_role keeps access for server-side actions and seeding.
--
-- Why now: in Supabase every table in the public schema is reachable through
-- PostgREST. Enabling RLS without policies prevents private columns
-- (description_private, reporter_contact, ownership_evidence) from leaking
-- before the policy work lands.
-- =============================================================================

begin;

alter table public.profiles        enable row level security;
alter table public.reports         enable row level security;
alter table public.items           enable row level security;
alter table public.claims          enable row level security;
alter table public.activity_logs   enable row level security;
alter table public.storage_objects enable row level security;

revoke all on table public.profiles        from anon, authenticated;
revoke all on table public.reports         from anon, authenticated;
revoke all on table public.items           from anon, authenticated;
revoke all on table public.claims          from anon, authenticated;
revoke all on table public.activity_logs   from anon, authenticated;
revoke all on table public.storage_objects from anon, authenticated;

revoke all on schema private from anon, authenticated;
revoke all on table private.code_counters from anon, authenticated;

comment on table public.profiles is
  'Staff and (future) visitor profiles. RLS enabled; policies arrive in Phase 8B.';
comment on table public.reports is
  'Private visitor submissions. RLS enabled; only RPCs/service_role can write in Phase 8A.';
comment on table public.items is
  'Catalogue items. RLS enabled; public read policy arrives in Phase 8B.';
comment on table public.claims is
  'Private ownership claims. RLS enabled; no anonymous read path.';
comment on table public.activity_logs is
  'Admin audit trail. RLS enabled; staff read policy arrives in Phase 8B.';
comment on table public.storage_objects is
  'File metadata registry. RLS enabled; staff read policy arrives in Phase 8B.';

commit;
