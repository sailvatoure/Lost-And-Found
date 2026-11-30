-- =============================================================================
-- PROPOSED — NOT APPLIED
-- Phase 8B storage policy alignment
--
-- The applied migration creates admin_read_report_photos for a bucket named
-- 'report-photos'. The project's real private bucket is 'found-item-images'.
-- The policy therefore protects nothing. This file aligns the read policy with
-- the actual bucket.
--
-- The application uploads and signs with the service role, so this change is
-- defense-in-depth for a future user-scoped admin client, not a functional
-- requirement for the current storage adapter.
--
-- Do not run without approval. It only changes storage.objects policies; it
-- does not create, delete or rename a bucket, and does not touch public tables.
-- =============================================================================

begin;

drop policy if exists admin_read_report_photos on storage.objects;
drop policy if exists admin_read_item_images on storage.objects;

create policy admin_read_item_images on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'found-item-images'
    and public.is_admin()
  );

-- claim-evidence already has the correctly named policy:
--   admin_read_claim_evidence using (bucket_id = 'claim-evidence' and public.is_admin())
-- No upload policy is added: server-side uploads use the service role, which
-- bypasses RLS. A future browser upload requires a separately reviewed policy.

commit;
