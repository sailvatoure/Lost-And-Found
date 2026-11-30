# Phase 8B — Database Security Audit

Lost & Found — Perpustakaan Pusat UGM

Status: **audit complete; target design. The access-control subset that is
actually applied is recorded in `docs/phase-8b-security-summary.md`. SQL was
not executed.**
Date: 2026-11-20
Companion documents:

- `docs/phase-8b-access-matrix.md` — role/resource/column/RPC matrix
- `docs/phase-8b-security-summary.md` — applied state (is_admin + 8 policies + grants)
- `docs/proposed/20261119120000_phase_8b_access_control.sql` — earlier, never-applied proposal

The four Phase 8A migrations are treated as applied and immutable. This audit
was performed against the files in `supabase/migrations/` and the application
contracts in `src/`, not against a live database connection.

---

## 1. Scope and method

Reviewed:

| Area | Source |
| --- | --- |
| Tables, columns, enums, FKs, checks | `20261118120000_initial_schema.sql` |
| Indexes and partial unique indexes | `20261118120100_indexes.sql` |
| Functions, triggers, grants | `20261118120200_functions.sql` |
| RLS enablement and revokes | `20261118120300_security_baseline.sql` |
| Required read/write shapes | `src/services/contracts/*.ts`, `src/types/*.ts`, `src/actions/track.ts` |

No existing migration was modified. No frontend file was modified. No SQL was
executed. The proposed migration is additive and re-runnable.

## 2. Confirmed inventory

### 2.1 Tables

Six tables in `public`: `profiles`, `reports`, `items`, `claims`,
`activity_logs`, `storage_objects`.

| Table | Private/sensitive columns | Notes |
| --- | --- | --- |
| `profiles` | `role` | 1:1 with `auth.users`; role drives admin access |
| `reports` | `reporter_name`, `reporter_contact`, `description_private`, `review_notes`, `reviewed_by`, `reviewed_at` | Public columns are copied into `items` on approval |
| `items` | `storage_location`, `report_id`, `verified_by`, `verified_at` | `description_public` is intentionally public |
| `claims` | `claimant_name`, `claimant_contact`, `ownership_evidence`, `review_notes`, `reviewed_by`, `reviewed_at` | No public read path |
| `activity_logs` | everything | Admin audit trail; `entity_id` is polymorphic |
| `storage_objects` | everything | File metadata registry, not Supabase `storage.objects` |

Important: `items` does **not** contain a private description. Private
description stays on `reports` and is never copied to `items`. The public view
must still avoid `storage_location`, the source `report_id`, and the verifier
fields.

### 2.2 Enums

Ten enum types exist: `user_role`, `finder_type`, `item_category`,
`found_location`, `report_status`, `item_status`, `claim_status`,
`activity_action`, `activity_entity`, `storage_purpose`.

### 2.3 Foreign keys

| Child | Column | Parent | On delete |
| --- | --- | --- | --- |
| `profiles` | `id` | `auth.users(id)` | CASCADE |
| `reports` | `reviewed_by` | `profiles(id)` | RESTRICT |
| `items` | `report_id` | `reports(id)` | SET NULL |
| `items` | `verified_by` | `profiles(id)` | RESTRICT |
| `claims` | `item_id` | `items(id)` | RESTRICT |
| `claims` | `reviewed_by` | `profiles(id)` | RESTRICT |
| `activity_logs` | `admin_id` | `profiles(id)` | SET NULL |
| `storage_objects` | `report_id` | `reports(id)` | CASCADE |
| `storage_objects` | `item_id` | `items(id)` | CASCADE |
| `storage_objects` | `claim_id` | `claims(id)` | CASCADE |

### 2.4 Uniqueness and indexes

- `items.report_id` is `UNIQUE` → one catalogue item per report.
- `claims_one_pending_per_item` (partial unique) → one pending claim per item.
- `claims_one_approved_per_item` (partial unique) → one approved claim per item.
- `(bucket_name, object_key)` is `UNIQUE` on `storage_objects`.
- Trigram GIN indexes exist for report and item search; B-tree indexes cover
  status/date/category queues, claims per item, activity feed, and storage
  owner lookups.

### 2.5 Functions as applied

| Function | Signature (input types) | Returns | Volatility | Security | search_path | EXECUTE |
| --- | --- | --- | --- | --- | --- | --- |
| `public.generate_tracking_code` | `(text)` | `text` | volatile | DEFINER | `public, private` | `service_role` |
| `public.is_admin` | `(uuid default auth.uid())` | `boolean` | stable | DEFINER | `public` | `authenticated`, `service_role` |
| `public.create_report` | `(text, text, text, item_category, text, text, date, found_location, text default null, finder_type default 'umum')` | `reports` | volatile | DEFINER | `public` | `anon`, `authenticated`, `service_role` |
| `public.approve_report` | `(uuid, uuid, text default null, text default null)` | `uuid` | volatile | DEFINER | `public, private` | `authenticated`, `service_role` |
| `public.reject_report` | `(uuid, uuid, text default null)` | `reports` | volatile | DEFINER | `public, private` | `authenticated`, `service_role` |
| `public.create_claim` | `(uuid, text, text, text)` | `claims` | volatile | DEFINER | `public, private` | `anon`, `authenticated`, `service_role` |
| `public.review_claim` | `(uuid, claim_status, uuid, text default null)` | `claims` | volatile | DEFINER | `public, private` | `authenticated`, `service_role` |
| `public.update_item_status` | `(uuid, item_status, uuid, text default null)` | `items` | volatile | DEFINER | `public, private` | `authenticated`, `service_role` |
| `private.set_updated_at` | `()` | `trigger` | volatile | INVOKER | `public, private` | none (schema revoked) |
| `private.assert_admin` | `(uuid)` | `void` | volatile | DEFINER | `public, private` | none (schema revoked) |
| `private.handle_new_user` | `()` | `trigger` | volatile | DEFINER | `public, private` | none (schema revoked) |
| `private.guard_profile_role` | `()` | `trigger` | volatile | DEFINER | `public, private` | none (schema revoked) |

`private.code_counters(kind, year, last_value)` is the only table in the
`private` schema. `private` USAGE is revoked from `PUBLIC`, `anon`, and
`authenticated`.

### 2.6 Existing policies

**None.** The baseline enables RLS on all six tables and revokes table
privileges from `anon` and `authenticated`; it does not create policies. The
current posture is deny-all for both API roles, which is safe but unusable.

---

## 3. Trust boundaries

```
Browser (untrusted)
  │  anon key / user JWT
  ▼
Next.js server (trusted)  ──────────────►  Supabase REST/RPC (PostgREST)
  │  service_role key (server only)             │
  │                                             ├─ anon            (no identity)
  │                                             ├─ authenticated   (has account)
  │                                             └─ admin           (profiles.role)
  ▼
Supabase Storage (public item photos, private report photos, private evidence)
```

Rules applied by this phase:

1. The browser never receives the `service_role` key.
2. The browser never determines `role`, `admin_id`, `reviewed_by`,
   `reviewed_at`, `verified_by`, `verified_at`, or any `status` column.
3. Admin identity is resolved in SQL from `auth.uid()` → `profiles.role`.
4. Visitors read the catalogue only through a column-limited view and track
   submissions only through a code + contact RPC.
5. Private files live in private buckets; uploads are server-side.

---

## 4. Findings

Severity: Critical / High / Medium / Low / Info.
Status: Fixed in the proposed migration, Accepted (documented), or Open
(requires Phase 8C application work).

| ID | Sev. | Finding | Status |
| --- | --- | --- | --- |
| F-01 | High | No public read path. Granting `SELECT` on `items` to fix this would expose `storage_location`, `report_id`, `verified_by`, `verified_at`. | **Fixed** — `public.public_items` view with 11 explicit columns and two public statuses. |
| F-02 | High | Visitors cannot track submissions because `reports`/`claims` are deny-all. The tempting fix (table `SELECT`) would expose contacts and evidence. | **Fixed** — `public.track_submission(code, contact)` returns only safe status fields. |
| F-03 | High | No admin read policies: the admin UI cannot read reports, claims, items, activity, or profiles. A naive `USING (true)` would leak every private row. | **Fixed** — six SELECT policies gated by `is_admin(auth.uid())`; no write grants. |
| F-04 | Medium | `private` functions inherit the default `EXECUTE` to `PUBLIC`. Protection currently depends only on the schema `USAGE` revoke; one accidental grant would expose `assert_admin`, `handle_new_user`, `guard_profile_role`, `set_updated_at`. | **Fixed** — explicit `REVOKE ALL` on every private function. |
| F-05 | Medium | Anonymous submissions have minimum lengths but no upper bounds on `description_public`, `description_private`, `ownership_evidence`. A single request can store very large text. | **Fixed** — 4,000-char caps, plus 2,000-char review-note caps, added `NOT VALID`. |
| F-06 | Medium | `profiles.full_name` requires 2–120 characters, but `handle_new_user` can derive a 1-character name from metadata/email, aborting signup. | **Fixed** — fallback to `Pengguna` when the derived name is shorter than 2. |
| F-07 | High | No storage buckets or storage policies exist. Evidence or unapproved report photos could end up in a public bucket. | **Fixed** — three buckets with fixed visibility/limits; admin-only SELECT on private buckets; no visitor upload policy. |
| F-08 | Medium | `create_report` / `create_claim` are callable by `anon` with no rate limit or CAPTCHA. | **Accepted** — abuse control belongs at the Next.js edge; documented as R-02. |
| F-09 | Low | `is_admin(uuid)` is executable by `authenticated`, so a signed-in user can test whether a known UUID is an admin. | **Accepted** — UUIDs are unguessable, no enumeration path, and admin identity is not confidential. |
| F-10 | Low | `create_report` / `create_claim` return the full inserted row, including private columns the caller supplied. | **Accepted** — no third-party data is exposed; the server must map to the small public shape (R-07). |
| F-11 | High | The application still uses the demo login (`adminDemoAccount`); no Supabase session exists, so database RLS cannot protect the admin UI yet. | **Fixed in Phase 9B** — demo login deleted; Supabase Auth session verified server-side against `profiles.role`, `/admin/*` guarded by Proxy + layout + page checks, Server Actions re-authorize. See `docs/admin-auth.md`. |
| F-12 | Low | Tracking codes are sequential (`RPT-2026-0001`), so codes alone are guessable. | **Accepted** — tracking requires code + matching contact; rate limiting still recommended. |
| F-13 | Low | `create_report` accepts `photo_path` from the visitor. A client could reference another public object key. | **Accepted** — integrity, not confidentiality; server-generated paths required (R-11). |
| F-14 | Info | `activity_logs` is append-only for API roles: no `INSERT`/`UPDATE`/`DELETE` grants exist; only definer RPCs write it. | Verified. |
| F-15 | Info | `ON DELETE RESTRICT` on reviewer FKs means deleting an Auth user who reviewed records fails. | Accepted — preserves review history; delete/deactivate policy needed in 8C. |
| F-16 | Info | `update_item_status` allows any transition except reverting to `available` while an approved claim exists. | Accepted — functional rule matches the mock; not a security issue. |
| F-17 | Info | Deleting a `storage_objects` row does not delete the file from Storage. | Accepted — cleanup job in 8C (R-08). |
| F-18 | Info | `security_barrier = true` on the public view prevents predicate pushdown, so public search cannot use the items trigram indexes. | Accepted at MVP scale (R-09). |
| F-19 | Low | `generate_tracking_code` pads the counter to 4 digits, but the `RPT`/`CLM`/`LF` code checks require exactly 4 digits. The 10,000th code of a year would violate the check and abort the insert. | Accepted for MVP; widen the format to `[0-9]{4,6}` before annual volume approaches 10,000 (R-14). |

---

## 5. Function security audit

### 5.1 Public workflow functions

| Function | Verdict | Notes |
| --- | --- | --- |
| `generate_tracking_code(text)` | **Pass** | Definer is required to write `private.code_counters`; `search_path` pinned; EXECUTE is `service_role` only. Called by column defaults inside definer RPCs. Prefix allow-list rejects arbitrary input. `FOR UPDATE`-free atomic upsert avoids the “read max then insert” race. |
| `is_admin(uuid)` | **Pass with note** | Definer avoids recursive RLS on `profiles`; `STABLE`; reads only `profiles.role`. Any authenticated user can probe a known UUID (F-09), accepted. |
| `create_report(...)` | **Pass** | Anonymous-safe; forces `status = 'pending'`, generates the code, trims text; all field limits are table checks. It cannot set reviewer/approval fields. No transaction race (single insert). Upper bounds added in F-05. |
| `approve_report(...)` | **Pass** | `assert_admin` before any work; locks the report `FOR UPDATE`; re-checks `pending` and “no item yet”; `items.report_id UNIQUE` is a second guard; item creation + report update + audit log commit together. Return value is the item id. |
| `reject_report(...)` | **Pass** | Same lock/state checks; never creates an item; logs the decision. |
| `create_claim(...)` | **Pass** | Locks the item `FOR UPDATE`; requires `available`; inserts a pending claim; partial unique index turns a concurrent second claim into `CLAIM_ALREADY_PENDING`. Cannot set reviewer/decision fields. |
| `review_claim(...)` | **Pass** | `assert_admin`; locks claim then item; re-checks availability and “no other approved claim”; approval moves the item to `ready_for_pickup` and writes both audit rows atomically. Rejection touches only the claim. Lock order is claim → item (no cycle with `update_item_status`, which locks only the item). |
| `update_item_status(...)` | **Pass** | `assert_admin`; locks the item; refuses `available` when an approved claim exists; logs the transition. It allows other transitions by design (F-16). |

### 5.2 Private functions

| Function | Verdict | Notes |
| --- | --- | --- |
| `set_updated_at()` | **Pass** | Invoker; only assigns `NEW.updated_at`; `search_path` pinned. EXECUTE now explicitly revoked. |
| `assert_admin(uuid)` | **Pass** | Definer; rejects null, rejects a JWT caller whose `auth.uid()` differs from `p_admin_id` (`ADMIN_MISMATCH`), then requires `is_admin(p_admin_id)`. This prevents a non-admin from passing an admin UUID. Service-role callers have no `auth.uid()` and must pass a server-derived id (R-03). |
| `handle_new_user()` | **Pass after fix** | Definer; `search_path` pinned; `ON CONFLICT DO NOTHING`; length fallback added. Trigger fires after `auth.users` insert. |
| `guard_profile_role()` | **Pass** | Definer; blocks role changes unless the caller is `service_role`/owner or an existing admin. After this phase, clients have no `UPDATE` grant on `profiles` at all, so the trigger is defense in depth. |
| `code_counters` table | **Pass** | Lives in `private`; USAGE revoked from API roles; only the definer code generator touches it. |

### 5.3 New functions in this phase

| Function | Security | Notes |
| --- | --- | --- |
| `private.contact_matches(text, text)` | DEFINER never needed; `IMMUTABLE`; `search_path` pinned; no grants | Emails match case-insensitively and exactly; phone-like inputs match on canonical digits (punctuation and `+62`/`62` folded) when the stored value has at least 8 digits. |
| `public.track_submission(text, text)` | DEFINER, `STABLE`, `search_path = public, private`; `anon`, `authenticated`, `service_role` | Routes by code prefix; requires code + contact; returns no row on mismatch (no “code exists” oracle); exposes only `tracking_code`, `kind`, `status`, `item_name`, `item_code`, `submitted_at`, `can_collect`, `review_note`, `item_status`. Phase 12G supersedes the original seven-column shape. |

### 5.4 Authorization path

```
RPC call
  → private.assert_admin(p_admin_id)
      → auth.uid() must be null (service_role/SQL) or equal p_admin_id
      → public.is_admin(p_admin_id) must be true
  → row lock + state check
  → mutation + activity_logs insert (same transaction)
```

No function trusts a JWT `role` claim, a header, or a request body value to
decide admin status. The only role source is `public.profiles.role`.

---

## 6. Public catalogue design

`public.public_items` is the only public read path.

Exposed columns (11):

`id`, `code`, `name`, `category`, `description_public`, `found_date`,
`found_location`, `photo_path`, `status`, `created_at`, `updated_at`.

Row filter: `status IN ('available', 'ready_for_pickup')`.

Withheld columns and why:

| Column | Reason |
| --- | --- |
| `report_id` | Internal provenance; not needed by visitors |
| `storage_location` | Physical shelf location — staff only |
| `verified_by`, `verified_at` | Staff identity and review timing |
| `description_private` | Lives on `reports`, never on `items`; no path through the view |

Other controls:

- `security_barrier = true` so user predicates are not evaluated before the
  status filter.
- `security_invoker = false` (owner rights), because the base table is
  deny-all. The view is the deliberate, audited exception.
- `REVOKE ALL` from `public`, `anon`, `authenticated`, then `GRANT SELECT` to
  `anon`, `authenticated`, `service_role`.
- `anon` receives no privilege on the base `items` table, so a query for
  `storage_location` cannot be rewritten to bypass the view.

Search and filter work on the exposed columns only (`name`,
`description_public`, `code`, `category`, `found_date`, `status`). The
`security_barrier` cost is documented as R-09.

---

## 7. Visitor submission design

### 7.1 Creating a report

`POST /rest/v1/rpc/create_report` with the anon key. The function:

- generates `RPT-YYYY-NNNN` from the counters,
- forces `status = 'pending'` and leaves reviewer fields null,
- trims text and relies on table checks (min/max lengths, contact format,
  non-future date in Asia/Jakarta, enum membership),
- cannot accept `reviewed_by`, `reviewed_at`, `review_notes`, or `status`.

The server action should call this RPC with the tracked `photo_path` after the
upload step, then return only `trackingCode`, `itemName`, and `createdAt`.

### 7.2 Creating a claim

`POST /rest/v1/rpc/create_claim` with the anon key. The function:

- locks the item and requires `available`,
- inserts exactly one pending claim (partial unique index also protects
  concurrent calls),
- forces `status = 'pending'`; reviewer fields cannot be supplied,
- validates contact format and evidence length (≤ 4,000 after this phase).

### 7.3 Uploading supporting evidence

Visitors never receive a Storage `INSERT` policy. The trusted Next.js server
uses the `service_role` key to:

1. create a short-lived signed upload URL (or upload the bytes directly),
2. store evidence under an unguessable key such as
   `claims/<claim_id>/<uuid>.<ext>` in the private `claim-evidence` bucket,
3. insert the `public.storage_objects` row with `purpose = 'claim_evidence'`,
   `claim_id`, `bucket_name`, `object_key`, `file_size`, `content_type`, and
   optional SHA-256 `checksum`.

Because `storage_objects` has no `INSERT` grant for API roles, step 3 is
service-role-only. The same pattern applies to report photos
(`purpose = 'report_photo'`, private `report-photos` bucket). Approval copies
or moves the object into the public `item-photos` bucket; `storage_objects`
records the bucket, and `items.photo_path` stores only the key.

### 7.4 Tracking a submission

`POST /rest/v1/rpc/track_submission` with `{ p_code, p_contact }`.

- Wrong format → empty result.
- Code not found, contact mismatch, or wrong branch → identical empty result.
- A report returns its report status, item name, and the published item code
  once approved.
- A claim returns its status, the item name/code, `can_collect = true` only
  when the claim is approved **and** the item is `ready_for_pickup`, and the
  item status so the page can show `picked_up` without inviting another pickup.
- Returns the staff review note after review; a pending application always gets
  `review_note = null`.
- Never returns contacts, private descriptions, evidence, or admin identities.

The `/track` page was migrated from `services.*.getByTrackingCode` to this RPC
in Phase 12G (`src/services/supabase/public-tracking.ts`). The mock services
remain for other UI flows only.

---

## 8. Admin access design

Admins are Supabase Auth users whose `profiles.role = 'admin'`. The role is
checked by `is_admin(auth.uid())` inside every policy and every admin RPC.

| Capability | Mechanism |
| --- | --- |
| Read reports (incl. private description, contact, notes) | `admin_read_reports` SELECT policy on `reports` |
| Read claims (incl. contact, evidence, notes) | `admin_read_claims` SELECT policy on `claims` |
| Read item records (incl. `storage_location`, verifier) | `admin_read_items` SELECT policy on `items` |
| Read activity history | `admin_read_activity_logs` SELECT policy |
| Read file metadata | `admin_read_storage_objects` SELECT policy |
| Read reviewer/actor names | `profiles_select_own_or_admin` policy |
| Review reports | `approve_report` / `reject_report` RPCs (definer + `assert_admin`) |
| Review claims | `review_claim` RPC |
| Update item status | `update_item_status` RPC |
| Read private evidence files | `storage.objects` SELECT policy on `report-photos` and `claim-evidence`; signed URLs |
| Edit item description/storage | **Not exposed** — no UPDATE grant and no edit RPC; add one in a later phase if needed |

No `INSERT`, `UPDATE`, or `DELETE` grant is issued to `authenticated` on any
base table. Direct writes fail with `permission denied` even for admins.
This is intentional: status/review transitions must go through the locked,
audited RPCs.

Admin onboarding remains a service-role/owner operation:

```sql
update public.profiles set role = 'admin' where id = '<auth-user-uuid>';
```

`guard_profile_role` blocks self-promotion through the API.

---

## 9. Storage design

| Bucket | Visibility | Limit | Types | Read | Write |
| --- | --- | --- | --- | --- | --- |
| `item-photos` | public | 2 MiB | jpeg, png, webp | anyone (public URL) | server (`service_role`) |
| `report-photos` | private | 2 MiB | jpeg, png, webp | admins (signed URL) | server (`service_role`) |
| `claim-evidence` | private | 5 MiB | jpeg, png, webp, pdf | admins (signed URL) | server (`service_role`) |

- No visitor upload policy exists; `anon` cannot insert objects.
- `report-photos` stays private until approval, so unapproved submission
  photos are not publicly reachable even if a key leaks.
- `claim-evidence` is private; admins read it through signed URLs gated by the
  `admin_read_claim_evidence` policy.
- Buckets are enforced by the migration with `ON CONFLICT DO UPDATE`, so a
  previously misconfigured public evidence bucket is corrected.
- File metadata is recorded in `public.storage_objects`, which is separate
  from Supabase's internal `storage.objects`.

Signed URL rules for 8C: short TTL (≤ 60 seconds for evidence), generated
server-side or with the admin's JWT, never cached in a public CDN, never
logged.

---

## 10. Security test plan

Run in the Supabase SQL Editor as `postgres`, after applying the migration.
Every mutating test is wrapped in `BEGIN … ROLLBACK` so it leaves no data.
Replace `<...>` placeholders with real UUIDs from your project.

> `SET LOCAL ROLE anon` / `authenticated` works in the SQL Editor on Supabase.
> If your project restricts it, run the same checks through PostgREST with an
> anon key / user JWT instead.

### T0 — Structure checks

```sql
-- View exists with exactly 11 columns and no private ones.
select column_name
from information_schema.columns
where table_schema = 'public' and table_name = 'public_items'
order by ordinal_position;

-- Policies: expect 6 public policies + 2 storage policies (plus any
-- pre-existing Supabase storage policies).
select schemaname, tablename, policyname, roles, cmd
from pg_policies
where schemaname in ('public', 'storage')
order by 1, 2, 3;

-- Grants: anon must only have SELECT on public_items.
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
order by 1, 2, 3;

-- RLS still enabled on all six tables.
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('profiles','reports','items','claims','activity_logs','storage_objects')
order by 1;

-- API roles must not be able to create objects in public.
select has_schema_privilege('anon', 'public', 'CREATE') as anon_create,
       has_schema_privilege('authenticated', 'public', 'CREATE') as auth_create;
-- expect false / false
```

### T1 — Anonymous catalogue access (allow)

```sql
begin;
set local role anon;

select count(*) from public.public_items;                  -- succeeds
select status, count(*) from public.public_items group by status;
-- only available / ready_for_pickup may appear
select storage_location from public.public_items;           -- ERROR: column does not exist
select report_id from public.public_items;                  -- ERROR: column does not exist
select description_private from public.public_items;        -- ERROR: column does not exist

rollback;
```

### T2 — Anonymous private-table isolation (deny)

```sql
begin;
set local role anon;

select * from public.items;                -- permission denied
select * from public.reports;              -- permission denied
select * from public.claims;               -- permission denied
select * from public.profiles;             -- permission denied
select * from public.activity_logs;        -- permission denied
select * from public.storage_objects;      -- permission denied

rollback;
```

### T3 — Anonymous tracking (allow, no oracle)

```sql
begin;
set local role anon;

-- Replace with a real code + the exact contact used at submission.
select * from public.track_submission('RPT-2026-0092', '<contact>');

-- Wrong contact must return zero rows, not an error.
select * from public.track_submission('RPT-2026-0092', 'wrong@example.com');

-- Malformed code returns zero rows.
select * from public.track_submission('not-a-code', '<contact>');

rollback;
```

### T4 — Anonymous admin operations (deny)

```sql
begin;
set local role anon;

select public.approve_report('<report-uuid>', '<admin-uuid>');  -- permission denied
select public.review_claim('<claim-uuid>', 'approved', '<admin-uuid>'); -- permission denied
select public.update_item_status('<item-uuid>', 'archived', '<admin-uuid>'); -- permission denied
select public.generate_tracking_code('LF');                     -- permission denied
select * from private.code_counters;                            -- permission denied for schema private

rollback;
```

### T5 — Authenticated non-admin

Create a normal Auth user (it receives a `visitor` profile). Then:

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<VISITOR_UUID>","role":"authenticated"}';

select auth.uid();                                  -- <VISITOR_UUID>
select * from public.profiles;                      -- own row only
select count(*) from public.reports;                -- 0
select count(*) from public.claims;                 -- 0
select count(*) from public.items;                  -- 0
select count(*) from public.activity_logs;          -- 0
select count(*) from public.storage_objects;        -- 0
select count(*) from public.public_items;           -- allowed (catalogue is public)

select public.approve_report('<report-uuid>', '<VISITOR_UUID>');  -- ADMIN_REQUIRED
select public.approve_report('<report-uuid>', '<ADMIN_UUID>');    -- ADMIN_MISMATCH

rollback;
```

Expected: `ADMIN_REQUIRED` when the caller uses their own id, and
`ADMIN_MISMATCH` when they try to borrow an admin id.

### T6 — Authenticated admin

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<ADMIN_UUID>","role":"authenticated"}';

select count(*) from public.reports;          -- > 0
select count(*) from public.claims;           -- > 0
select count(*) from public.items;            -- all statuses
select count(*) from public.activity_logs;    -- > 0
select count(*) from public.storage_objects;
select * from public.profiles;                -- all profiles

-- A successful transition must be audited.
select public.update_item_status('<item-uuid>', 'archived', '<ADMIN_UUID>',
                                 'Uji audit Phase 8B');
select action, entity_type, details
from public.activity_logs
where entity_id = '<item-uuid>'
order by created_at desc
limit 1;

rollback;
```

### T7 — Unauthorized status changes (deny)

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<ADMIN_UUID>","role":"authenticated"}';

-- Admin still cannot write the table directly; the RPC is the only path.
update public.items set status = 'archived' where id = '<item-uuid>';
-- ERROR: permission denied for table items

update public.reports set status = 'approved' where id = '<report-uuid>';
-- ERROR: permission denied for table reports

rollback;
```

### T8 — Private evidence isolation

```sql
begin;
set local role anon;
select count(*) from storage.objects where bucket_id = 'claim-evidence';
select count(*) from storage.objects where bucket_id = 'report-photos';
-- expect 0 rows or "permission denied"; no SELECT policy exists for anon
rollback;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<ADMIN_UUID>","role":"authenticated"}';
select count(*) from storage.objects where bucket_id = 'claim-evidence';
-- admins may see rows; create a signed URL through the Storage API to read bytes
rollback;
```

### T9 — Function privilege inventory

```sql
select p.proname,
       p.prosecdef as security_definer,
       p.proconfig as settings,
       coalesce(array_to_string(p.proacl, ', '), '(default)') as acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and p.proname in (
    'generate_tracking_code','is_admin','create_report','approve_report',
    'reject_report','create_claim','review_claim','update_item_status',
    'track_submission','assert_admin','handle_new_user','guard_profile_role',
    'set_updated_at','contact_matches'
  )
order by n.nspname, p.proname;
```

Expect `security_definer = true` for all workflow RPCs, `track_submission`,
and the private helpers that need it; all functions must have a non-empty
`settings` (`search_path`). `contact_matches`, `set_updated_at`,
`handle_new_user`, `guard_profile_role`, and `assert_admin` must not grant
EXECUTE to `anon`/`authenticated`.

### T10 — Input caps

```sql
begin;
select public.create_report(
  p_reporter_name => 'Uji Batas',
  p_reporter_contact => 'batas@example.com',
  p_item_name => 'Barang Uji',
  p_category => 'lainnya',
  p_description_public => repeat('a', 4001),
  p_description_private => 'Deskripsi privat yang cukup panjang.',
  p_found_date => current_date,
  p_found_location => 'Lainnya'
);
-- ERROR: check constraint reports_description_public_length
rollback;
```

### T11 — Cleanup

T1–T10 use transactions and roll back. If you create a persistent test user or
report outside a transaction, remove it deliberately:

```sql
delete from public.claims  where tracking_code = 'CLM-2026-0001';
delete from public.items   where code = 'LF-2026-0001';
delete from public.reports where tracking_code = 'RPT-2026-0001';
delete from auth.users     where email = 'test@example.com';
```

---

## 11. Deployment

> **Current state (2026-11-20).** Only the access-control subset is applied.
> It is reconstructed by `20261120120000_phase_8b_security_fixes.sql`; see
> `docs/phase-8b-security-summary.md`. The numbered steps below describe the
> **full target design** in
> `docs/proposed/20261119120000_phase_8b_access_control.sql` and are not the
> current deployment path.

1. Review this audit and the access matrix.
2. Open **SQL Editor** and run the full proposal
   `docs/proposed/20261119120000_phase_8b_access_control.sql` as `postgres`
   **only after** scheduling the public catalogue, tracking, and storage work.

   > The storage block (section 7) requires the `postgres` role to manage the
   > `storage` schema, which is standard on Supabase. If your project restricts
   > that, move section 7 into a second file, apply sections 1–6 first, then
   > create the buckets and policies from **Storage → Policies**. Do not skip
   > the storage step: `claim-evidence` must remain private.
3. Run T0. If the view column list, policies, or grants differ, stop.
4. Run T1–T10 with real UUIDs.
5. Create the admin Auth user (Dashboard → Authentication → Users), then
   promote it:

   ```sql
   update public.profiles set role = 'admin' where id = '<auth-user-uuid>';
   ```

6. Confirm the three buckets and their visibility in **Storage**.
7. After checking existing rows, validate the new constraints:

   ```sql
   alter table public.reports validate constraint reports_description_public_length;
   alter table public.reports validate constraint reports_description_private_length;
   alter table public.reports validate constraint reports_review_notes_length;
   alter table public.items   validate constraint items_description_public_length;
   alter table public.claims  validate constraint claims_ownership_evidence_length;
   alter table public.claims  validate constraint claims_review_notes_length;
   ```

8. Optional CLI alternative: place the file in `supabase/migrations/` and run
   `supabase db push`. The filename sorts after the Phase 8A files.

### Rollback (if required)

```sql
-- Access-control objects
drop view if exists public.public_items;
drop function if exists public.track_submission(text, text);
drop function if exists private.contact_matches(text, text);

drop policy if exists admin_read_reports        on public.reports;
drop policy if exists admin_read_items          on public.items;
drop policy if exists admin_read_claims         on public.claims;
drop policy if exists admin_read_activity_logs  on public.activity_logs;
drop policy if exists admin_read_storage_objects on public.storage_objects;
drop policy if exists profiles_select_own_or_admin on public.profiles;
drop policy if exists admin_read_report_photos  on storage.objects;
drop policy if exists admin_read_claim_evidence on storage.objects;

revoke select on public.profiles, public.reports, public.items,
                 public.claims, public.activity_logs, public.storage_objects
  from authenticated;

alter table public.reports
  drop constraint if exists reports_description_public_length,
  drop constraint if exists reports_description_private_length,
  drop constraint if exists reports_review_notes_length;
alter table public.items
  drop constraint if exists items_description_public_length;
alter table public.claims
  drop constraint if exists claims_ownership_evidence_length,
  drop constraint if exists claims_review_notes_length;
```

Rolling back returns the database to the Phase 8A deny-all posture: safe, but
the public catalogue and admin reads stop working. Do not drop the buckets
automatically; they may contain uploaded files.

---

## 12. Residual risks and Phase 8C actions

| ID | Risk | Owner / action |
| --- | --- | --- |
| R-01 | **Demo login is not real authentication.** Database policies are useless until the app uses Supabase Auth and a server-side session. | Phase 8C, blocker for production. Remove demo credentials from the client bundle. |
| R-02 | Anonymous RPCs have no rate limit or CAPTCHA. | Next.js edge/server action: per-IP and per-contact throttling, Turnstile/hCaptcha on report/claim forms. |
| R-03 | `service_role` bypasses RLS. `assert_admin` accepts an explicit `p_admin_id` when `auth.uid()` is null. | Never expose the service key. Server code must derive `p_admin_id` from the validated session, never from a request body. |
| R-04 | Signed URLs for evidence can outlive their purpose. | ≤ 60 s TTL, generated on demand, no caching/logging. |
| R-05 | Uploaded images/PDFs are not malware-scanned. | Add a scanning step before making files readable; keep evidence private by default. |
| R-06 | Tracking codes are sequential. | Require contact (done) and rate-limit `/track` (R-02). |
| R-07 | `create_report` / `create_claim` return full rows. | Server actions must map to `{ trackingCode, itemName, createdAt }` before responding. |
| R-08 | Deleting metadata does not delete storage files. | Scheduled cleanup / orphan reconciliation job in 8C. |
| R-09 | `security_barrier` prevents index pushdown for public search. | Acceptable at MVP scale; if the catalogue grows, expose a search RPC or a materialized view refreshed by triggers. |
| R-10 | Admin accounts have no 2FA and signups may be open. | Supabase Auth: disable public signup after creating staff, enforce strong passwords/2FA, short JWT expiry, invite-only onboarding. |
| R-11 | `create_report.photo_path` is client-supplied. | Server generates the upload key and ignores browser-supplied paths. |
| R-12 | Claim form still collects `studentId`, `faculty`, `supportingInfo`, which have no columns. | Phase 8C product decision from the Phase 8A design doc §10. |
| R-13 | Admin reads are not audited (only mutations are). | Add read auditing only if the library requires it; it increases log volume and PII exposure. |
| R-14 | Reference codes are capped at 4 digits per kind per year, so the 10,000th insert fails on the format check. | Before volume approaches 10,000/year, widen the checks and `lpad` to 5–6 digits in one migration; this is a schema change, not an access-control change. |

---

## 13. Conclusion

The Phase 8A schema is structurally sound: all definer functions pin
`search_path`, approval state changes are locked and transactional, and the
claim/report invariants are enforced in the database. The gaps were all on the
access side: no public projection, no tracking RPC, no admin policies, no
storage policy, and reliance on schema-level revokes for private helpers.

The proposed migration closes those gaps without widening any base-table
access. The remaining production blocker is application-side: Phase 8C must
replace the demo login with real Supabase Auth and move visitor flows and
admin reads onto the view/RPCs described here.
