# Phase 8B — Applied Security Summary

Lost & Found — Perpustakaan Pusat UGM

Status: **the access-control fixes are applied manually to the Supabase project;
`supabase/migrations/20261120120000_phase_8b_security_fixes.sql` reconstructs
them for a clean database. No SQL was executed by this task.**

Date: 2026-11-20

Companion documents:

- `docs/phase-8b-security-audit.md` — full audit and target design
- `docs/phase-8b-access-matrix.md` — role/resource/RPC matrix (target design)
- `docs/proposed/20261119120000_phase_8b_access_control.sql` — earlier,
  never-applied proposal (public view, tracking RPC, storage buckets)

---

## 1. What is applied

| # | Change | Current state |
| --- | --- | --- |
| 1 | `is_admin` overloads fixed | `public.is_admin()` and `public.is_admin(uuid)` exist as two explicit functions |
| 2 | Default argument removed | `public.is_admin(uuid)` has **no** `DEFAULT auth.uid()`; callers must pass an id |
| 3 | Session-based helper preserved | `public.is_admin()` checks `auth.uid()` and is the function used by RLS |
| 4 | Eight RLS policies created | Six on public tables, two on `storage.objects` (details in §3) |
| 5 | Table privileges granted | `SELECT` only, only to `authenticated` (details in §4) |

No public catalogue access was enabled. No anonymous table privileges were
created. No direct write privileges were created.

---

## 2. `is_admin` contract

```sql
-- Explicit id: used by RPCs and triggers. No default.
public.is_admin(p_user_id uuid) returns boolean
  security definer, stable, search_path = public

-- Session-based: used by RLS policies.
public.is_admin() returns boolean
  security definer, stable, search_path = public
  -- body: select public.is_admin(auth.uid())
```

Why the default was removed:

- `is_admin(uuid DEFAULT auth.uid())` plus a separate `is_admin()` makes the
  zero-argument call ambiguous (`function is_admin() is not unique`).
- PostgreSQL will not remove a parameter default through
  `CREATE OR REPLACE FUNCTION`; the old overload must be dropped first.
- With the default gone, `is_admin()` unambiguously means “the current
  session’s profile” and `is_admin(uuid)` means “this explicit profile”.

Privileges:

- `EXECUTE` granted to `authenticated` and `service_role`.
- `EXECUTE` revoked from `PUBLIC` and `anon`.
- The functions are `SECURITY DEFINER` so they can read `profiles` without
  triggering recursive RLS. They pin `search_path` and reference
  `public.profiles` explicitly.

The only source of truth for admin status remains `public.profiles.role`.
A JWT that merely says `role: authenticated` is not admin.

---

## 3. Policy inventory (eight)

All policies are `FOR SELECT TO authenticated`. No policy targets `anon`, and
no policy grants `INSERT`, `UPDATE`, or `DELETE`.

| # | Table | Policy | USING expression |
| --- | --- | --- | --- |
| 1 | `public.profiles` | `profiles_select_own_or_admin` | `id = auth.uid() OR public.is_admin()` |
| 2 | `public.reports` | `admin_read_reports` | `public.is_admin()` |
| 3 | `public.items` | `admin_read_items` | `public.is_admin()` |
| 4 | `public.claims` | `admin_read_claims` | `public.is_admin()` |
| 5 | `public.activity_logs` | `admin_read_activity_logs` | `public.is_admin()` |
| 6 | `public.storage_objects` | `admin_read_storage_objects` | `public.is_admin()` |
| 7 | `storage.objects` | `admin_read_report_photos` | `bucket_id = 'report-photos' AND public.is_admin()` |
| 8 | `storage.objects` | `admin_read_claim_evidence` | `bucket_id = 'claim-evidence' AND public.is_admin()` |

> **Bucket-name mismatch (2026-11-20).** The live item-image bucket is
> `found-item-images`, not `report-photos`. Policy 7 is therefore inert. The
> storage adapter uses the server-side service role, so it is unaffected. An
> optional, unapplied alignment policy is preserved at
> `docs/proposed/20261120130000_storage_bucket_policy_alignment.sql`. Do not
> edit this applied migration without approval.

Effect:

- A signed-in non-admin can read only their own `profiles` row. Every other
  policy returns zero rows for them.
- An admin can read every report, item, claim, activity entry, file-metadata
  row, and profile row, plus the two private storage buckets.
- `anon` has no policy on any table, so it reads nothing from the base tables.
- Policies 7–8 only allow **reading** existing private objects. The buckets
  themselves and the upload path are not created by this migration.

The earlier proposal used `is_admin(auth.uid())` in the policy expressions.
This applied state uses the session helper `is_admin()`, which is equivalent
but keeps the zero-argument signature meaningful.

These eight names and expressions are the set reconstructed by the migration.
If the manual SQL used different policy names, compare the live set with §8.2
before applying the migration to an existing project; the `CASCADE` step in §7
removes any policy that references the old `is_admin` overloads.

---

## 4. Grant inventory

Expected result of:

```sql
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in (
    'profiles', 'reports', 'items', 'claims',
    'activity_logs', 'storage_objects'
  )
  and grantee in ('anon', 'authenticated')
order by grantee, table_name, privilege_type;
```

| Grantee | Table | Privilege |
| --- | --- | --- |
| `authenticated` | `profiles` | `SELECT` |
| `authenticated` | `reports` | `SELECT` |
| `authenticated` | `items` | `SELECT` |
| `authenticated` | `claims` | `SELECT` |
| `authenticated` | `activity_logs` | `SELECT` |
| `authenticated` | `storage_objects` | `SELECT` |

`anon` has **no** rows in that result. `service_role` is untouched and keeps
its Supabase default privileges.

There are no `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, or
`TRIGGER` grants for `anon` or `authenticated` on these tables. All writes
continue to go through the Phase 8A `SECURITY DEFINER` RPCs.

---

## 5. Public catalogue: not enabled

This is deliberate and is the main difference from the earlier proposal.

- There is no `public.public_items` view.
- There is no `SELECT` grant to `anon` on `public.items`.
- There is no `anon` RLS policy on `items` or any other table.
- `anon` cannot read `reports`, `claims`, `profiles`, `activity_logs`, or
  `storage_objects`.
- Visitors keep using the Phase 8A definer RPCs
  (`create_report`, `create_claim`) for submissions. Those RPCs do not need
  table grants.

Verify:

```sql
select has_table_privilege('anon', 'public.items', 'SELECT') as anon_can_select_items;
-- expected: false

select to_regclass('public.public_items') as public_items_view;
-- expected: null (the applied state has no public view)

select count(*) as anon_policies
from pg_policies
where schemaname in ('public', 'storage')
  and 'anon'::name = any(roles);
-- expected: 0
```

A public catalogue read path (safe view or RPC) belongs to a later phase and
must expose only catalogue-safe columns. Do not solve it by granting `anon`
`SELECT` on the base `items` table: that would expose `storage_location`,
`report_id`, `verified_by`, and `verified_at`.

---

## 6. Private data protection

| Data | Who can read it | How |
| --- | --- | --- |
| Reporter name, contact, private description, review notes | Admins only | `admin_read_reports` |
| Claimant name, contact, ownership evidence, review notes | Admins only | `admin_read_claims` |
| Item shelf location, verifier fields, source report id | Admins only | `admin_read_items` (and the base table is not granted to `anon`) |
| Activity history | Admins only | `admin_read_activity_logs` |
| File metadata | Admins only | `admin_read_storage_objects` |
| Private report photos and claim evidence | Admins only | `storage.objects` policies 7–8 |
| Own profile row | The signed-in user | `profiles_select_own_or_admin` |

No policy uses `USING (true)`. No anon policy exists. No report or claim data
is exposed to visitors, and no table write is granted to `anon` or
`authenticated`.

Non-admin check (run with a real visitor account):

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<VISITOR_UUID>","role":"authenticated"}';

select count(*) from public.profiles;        -- 1 (own row)
select count(*) from public.reports;         -- 0
select count(*) from public.claims;          -- 0
select count(*) from public.items;           -- 0
select count(*) from public.activity_logs;   -- 0
select count(*) from public.storage_objects; -- 0

rollback;
```

---

## 7. Clean-setup and idempotency

`20261120120000_phase_8b_security_fixes.sql` is additive and re-runnable:

1. It drops `public.is_admin()` and `public.is_admin(uuid)` with `CASCADE`.
   `CASCADE` removes any policy or view that depends on the old overloads,
   including policies created by an earlier manual run. It does not touch
   unrelated objects.
2. It recreates both functions with the correct signatures and re-applies
   their grants.
3. It drops each of the eight policies by name before creating it, so a
   partial manual application does not produce duplicate policy names.
4. It revokes all table privileges from `PUBLIC`, `anon`, and `authenticated`,
   then grants only `SELECT` to `authenticated`.
5. It enables RLS on the six public tables again (no-op if already on).

The four Phase 8A migrations are unchanged. The earlier Phase 8B proposal
(`20261119120000_phase_8b_access_control.sql`) was never applied and has been
moved to `docs/proposed/`. It is **not** part of the migration chain because it
creates the public view, anon catalogue grant, tracking RPC, storage buckets,
and hardening that are not present in the current database.

### If the live policy names differ

The `CASCADE` drop of the two `is_admin` overloads removes any policy or view
that references them, regardless of the policy name. The migration then creates
the eight names listed in §3. Verify with the queries below; if your live
project has a policy that does **not** reference `is_admin`, it is left
untouched and must be reviewed separately.

---

## 8. Verification queries

Run these in the SQL Editor after applying the migration. They are read-only.

### 8.1 Function signatures

```sql
select p.proname,
       pg_get_function_arguments(p.oid) as arguments,
       p.prosecdef as security_definer,
       p.proconfig as settings
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'is_admin'
order by arguments;
```

Expected two rows:

- `is_admin()` — empty arguments, `security_definer = true`,
  settings contains `search_path=public`.
- `is_admin(p_user_id uuid)` — **no** `DEFAULT`, `security_definer = true`.

Any additional row is an unexpected overload and should be reviewed and removed
before relying on PostgREST resolution.

### 8.2 Policies

```sql
select schemaname, tablename, policyname, roles, cmd, qual
from pg_policies
where (schemaname = 'public'
       and tablename in (
         'profiles', 'reports', 'items', 'claims',
         'activity_logs', 'storage_objects'
       ))
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;
```

Expected: the eight policies from §3 (plus any unrelated Supabase-managed
storage policies that already existed).

### 8.3 Grants

Use the query in §4. Expected: six `authenticated` / `SELECT` rows and zero
`anon` rows.

### 8.4 RLS enabled

```sql
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in (
    'profiles', 'reports', 'items', 'claims',
    'activity_logs', 'storage_objects'
  )
order by relname;
```

Expected: `relrowsecurity = true` for all six.

### 8.5 Function privileges

```sql
select p.proname,
       pg_get_function_arguments(p.oid) as arguments,
       coalesce(array_to_string(p.proacl, ', '), '(default)') as acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'is_admin'
order by arguments;
```

Expected: `anon` has no `EXECUTE`; `authenticated` and `service_role` do.

---

## 9. Not included in this applied state

These items exist in the audit/target design but are **not** in the current
database and are not added by this migration:

- `public.public_items` view and any `anon` catalogue read path.
- `public.track_submission(code, contact)` and `private.contact_matches`.
- Storage bucket creation. The live buckets are now `item-images` (public),
  `report-images` (private), and `claim-evidence` (private); the server-side
  upload, metadata and signed-URL flow is documented in `docs/storage.md`. This
  migration creates only the two admin read policies above, one of which still
  targets the obsolete `report-photos` name. Alignment is proposed unapplied in
  `docs/proposed/20261121120100_phase_10a_storage_policy_alignment.sql`.
- The signup-trigger `full_name` fallback.
- The 4,000/2,000-character anti-abuse constraints.
- Explicit `EXECUTE` revokes on the other `private` helper functions. The
  Phase 8A schema-USAGE revoke remains the control for those.

The earlier proposal in `docs/proposed/` contains that work if it is needed
later; it must not be applied as-is because it would enable public catalogue
access before the application is ready.

---

## 10. Remaining risks and next steps

| Risk | Action |
| --- | --- |
| The app still uses mock services, but the admin login is now real Supabase Auth (`profiles.role = 'admin'`), so RLS protects every database read made through the user session. | Remaining: migrate the mock service adapters to Supabase; see `docs/admin-auth.md`. |
| No public catalogue read path yet. | Add a safe view or RPC with anon `SELECT` on catalogue-safe columns only. Never grant `anon` on base `items`. |
| Storage is implemented server-side, but the mock forms cannot upload yet because `storage_objects` has foreign keys to real report/item/claim rows. Live metadata writes also need the unapplied `service_role` grants. | Wire uploads after the Supabase service adapters create the owner rows; see `docs/storage.md` §5. |
| Claim-evidence viewing is implemented and now uses a real admin session. It still needs a real claim row and stored object before it can return a signed URL. | Verify against a real claim once the Supabase claim adapter exists. |
| Anonymous report/claim RPCs have no rate limit or CAPTCHA. | Add edge/server-action throttling and a CAPTCHA before production. |
| `is_admin(uuid)` is callable by authenticated users (UUID probing). | Accepted as low risk: UUIDs are unguessable and admin identity is not confidential. Revoke the grant if client code never needs it. |
| Tracking codes are sequential and tracking is not implemented in the DB yet. | Add the code + contact RPC later and rate-limit it. |
| Admin promotion is manual. | Keep it a service-role/owner operation; `guard_profile_role` remains the backstop. |

---

## 11. Invariants

1. Never grant `anon` any table privilege on `reports`, `items`, `claims`,
   `profiles`, `activity_logs`, or `storage_objects`.
2. Never grant `anon` `INSERT`/`UPDATE`/`DELETE`. Visitor writes stay behind
   definer RPCs.
3. Never grant `authenticated` `INSERT`/`UPDATE`/`DELETE` on these tables.
   Review and status changes stay behind the locked, audited RPCs.
4. Never add a policy with `USING (true)` to a table that holds contacts,
   private descriptions, evidence, or notes.
5. Never expose `reports` or `claims` to `anon`.
6. Never accept `role`, `admin_id`, `reviewed_by`, `reviewed_at`,
   `verified_by`, `verified_at`, `status`, or `review_notes` from a visitor
   request body.
7. Keep `public.is_admin()` as the session-based check and
   `public.is_admin(uuid)` as the explicit-id check. Never restore the default
   argument on the uuid version.
8. Re-run the §4 and §8.5 checks after any migration that touches `public`.
