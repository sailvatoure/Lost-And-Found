-- =============================================================================
-- Phase 12F — item photo publication path
--
-- STATUS: NOT APPLIED to the live project. Apply through the Supabase SQL
-- Editor (or an authorized migration run); this repository has no database
-- credentials or management token.
--
-- Why this is needed:
--   `approve_report` copies `reports.photo_path` (a private `report-images`
--   key) into `items.photo_path`. The application then copies the approved
--   photo into the public `item-images` bucket under a deterministic
--   `items/<itemId>.<ext>` key. This function records that public key on the
--   item row after the copy succeeds.
--
--   The public media route can already resolve the deterministic key without
--   this function, so the catalogue keeps working while the migration is
--   pending. Applying it makes `items.photo_path` the authoritative public
--   path as well.
--
-- Safety:
--   - SECURITY DEFINER with the existing `private.assert_admin` check.
--   - Only accepts a managed `items/<uuid>.(jpg|png|webp)` key.
--   - Updates `items.photo_path` only; no bucket visibility changes and no
--     report photo is deleted.
-- =============================================================================

begin;

create or replace function public.set_item_photo_path(
  p_item_id    uuid,
  p_photo_path text,
  p_admin_id   uuid
)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
begin
  perform private.assert_admin(p_admin_id);

  if p_item_id is null then
    raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_photo_path is null
     or p_photo_path !~ '^items/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  then
    raise exception 'INVALID_PHOTO_PATH' using errcode = '22023';
  end if;

  update public.items
  set photo_path = p_photo_path
  where id = p_item_id;

  if not found then
    raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.set_item_photo_path(uuid, text, uuid) is
  'Records the published public item photo key after an approved report photo is copied into item-images.';

revoke all on function public.set_item_photo_path(uuid, text, uuid)
  from public, anon;
grant execute on function public.set_item_photo_path(uuid, text, uuid)
  to authenticated, service_role;

commit;
