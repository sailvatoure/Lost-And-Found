-- Phase 10A — align storage.objects policies with the real buckets.
--
-- STATUS: NOT APPLIED. Do not run without approval.
--
-- The applied Phase 8B migration created `admin_read_report_photos` for a
-- bucket named `report-photos`, but the live private bucket is `report-images`.
-- The current server-side adapter signs with the secret key after its own admin
-- check, so this policy is defense in depth, not a functional dependency.
--
-- This file:
--   1. adds an admin SELECT policy for the real `report-images` bucket;
--   2. ensures an admin SELECT policy for `claim-evidence` (same definition as
--      the applied one, so re-running is safe);
--   3. does not add any anon or write policy.
--
-- `public.is_admin()` is the session-based helper from Phase 8B. It reads
-- profiles.role = 'admin'.

drop policy if exists admin_read_report_images on storage.objects;
create policy admin_read_report_images
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'report-images'
    and public.is_admin()
  );

drop policy if exists admin_read_claim_evidence on storage.objects;
create policy admin_read_claim_evidence
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'claim-evidence'
    and public.is_admin()
  );

-- `item-images` is a public bucket on purpose. Public reads use
-- /storage/v1/object/public/item-images/... and do not need a policy.
-- Do not add an INSERT/UPDATE/DELETE policy: uploads stay server-side with the
-- secret key and an application-level authorization check.
