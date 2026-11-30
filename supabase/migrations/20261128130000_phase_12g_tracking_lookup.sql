-- -----------------------------------------------------------------------------
-- Phase 12G — visitor tracking lookup
--
-- Visitors must be able to track a report or claim with the tracking code and
-- the contact used at submission, without any SELECT grant on `reports` or
-- `claims`. `track_submission` is SECURITY DEFINER and returns only the fields
-- the /track page renders. A wrong code, a wrong contact, and an unknown record
-- all return no row, so the endpoint cannot be used to enumerate records.
--
-- This replaces the earlier draft in
-- `docs/proposed/20261119120000_phase_8b_access_control.sql` and adds:
--   * `review_note` — the staff note written for the applicant;
--   * `item_status` — pickup progress for an approved claim;
--   * `private.normalize_phone` — folds +62/62 and punctuation before matching.
--
-- The function is idempotent: it is dropped first because its OUT columns
-- changed, then recreated with the final shape.
-- -----------------------------------------------------------------------------

create or replace function private.normalize_phone(p_value text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select case
    when digits = '' then ''
    when digits like '62%' and length(digits) >= 10 then '0' || substr(digits, 3)
    when digits like '8%' and length(digits) >= 9 then '0' || digits
    else digits
  end
  from (
    select regexp_replace(coalesce(p_value, ''), '\D', '', 'g') as digits
  ) d;
$$;

comment on function private.normalize_phone(text) is
  'Canonical Indonesian phone digits: strips punctuation and folds the +62/62 country code to a leading 0.';

revoke all on function private.normalize_phone(text)
  from public, anon, authenticated;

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
      length(private.normalize_phone(p_stored)) >= 8
      and private.normalize_phone(p_stored)
          = private.normalize_phone(p_input)
  end;
$$;

comment on function private.contact_matches(text, text) is
  'Contact comparison for tracking. Emails match case-insensitively; phones match on canonical digits (punctuation and +62/62 folded) when the stored value has at least 8 digits.';

revoke all on function private.contact_matches(text, text)
  from public, anon, authenticated;

drop function if exists public.track_submission(text, text);

create function public.track_submission(p_code text, p_contact text)
returns table (
  tracking_code text,
  kind          text,
  status        text,
  item_name     text,
  item_code     text,
  submitted_at  timestamptz,
  can_collect   boolean,
  review_note   text,
  item_status   text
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
      false,
      case
        when r.status = 'pending' then null
        else nullif(btrim(r.review_notes), '')
      end,
      i.status::text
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
      (c.status = 'approved' and i.status = 'ready_for_pickup'),
      case
        when c.status = 'pending' then null
        else nullif(btrim(c.review_notes), '')
      end,
      i.status::text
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
