# Phase 8B — Access Matrix

Lost & Found — Perpustakaan Pusat UGM

Companion to `docs/phase-8b-security-audit.md`.
This is the **target design**. The access-control subset actually applied is
recorded in `docs/phase-8b-security-summary.md`; the earlier full proposal is
preserved at `docs/proposed/20261119120000_phase_8b_access_control.sql`.
Status: **target design; the applied subset is narrower.**

---

## 1. Roles

| Role | How it is obtained | Trust level | Used by |
| --- | --- | --- | --- |
| `anon` | Supabase anon key, no JWT | Untrusted visitor | Public catalogue, report/claim submission, tracking |
| `authenticated` | Valid Supabase Auth JWT | Untrusted account holder | Own profile; admin reads only if `profiles.role = 'admin'` |
| `admin` | `authenticated` **and** `profiles.role = 'admin'` | Trusted staff | Admin panel reads and review RPCs |
| `service_role` | Server-only secret key | Fully trusted backend | Uploads, seeding, signed URLs, maintenance |
| `postgres` | SQL Editor / migrations | Database owner | DDL, migrations, manual promotion |

There is no database role named `admin`. “Admin” is a property of the profile,
checked in SQL by `public.is_admin(auth.uid())`. A JWT that merely says
`role: authenticated` is not admin.

```sql
-- The only role source used by policies and RPCs.
select public.is_admin(auth.uid());
```

---

## 2. Resource matrix

Legend: **—** = no privilege, **0 rows** = privilege granted but RLS returns no
rows, **SELECT** = readable subject to policy, **ALL** = unrestricted (owner /
service role).

| Resource | `anon` | `authenticated` (non-admin) | `authenticated` (admin) | `service_role` | `postgres` |
| --- | --- | --- | --- | --- | --- |
| `public.public_items` (view) | SELECT (11 cols, 2 statuses) | SELECT | SELECT | ALL | ALL |
| `public.items` (base) | — | 0 rows | SELECT (all cols) | ALL | ALL |
| `public.reports` | — | 0 rows | SELECT | ALL | ALL |
| `public.claims` | — | 0 rows | SELECT | ALL | ALL |
| `public.profiles` | — | SELECT own row | SELECT all | ALL | ALL |
| `public.activity_logs` | — | 0 rows | SELECT | ALL | ALL |
| `public.storage_objects` | — | 0 rows | SELECT | ALL | ALL |
| `private.code_counters` | — | — | — | — | ALL |
| `private.*` functions | — | — | — | — | owner only |
| `storage.objects` — `item-photos` | public URL read | public URL read | public URL read | ALL | ALL |
| `storage.objects` — `report-photos` | — | 0 rows | SELECT (signed URL) | ALL | ALL |
| `storage.objects` — `claim-evidence` | — | 0 rows | SELECT (signed URL) | ALL | ALL |
| `auth.users` | — | — | — | ALL | ALL |

Notes:

- `service_role` has no USAGE on the `private` schema by default; it does not
  need it. The code generator is `SECURITY DEFINER`.
- Admin reads of `reports` and `claims` include private descriptions, contacts,
  evidence, notes and reviewer fields. That is required for review work.
- No API role has `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, or
  `TRIGGER` on any base table. All mutations go through RPCs.

---

## 3. Public view column matrix

`public.public_items` exposes exactly these 11 columns:

| Column | Exposed | Reason |
| --- | --- | --- |
| `id` | yes | Detail links and claim target |
| `code` | yes | Human reference (`LF-2026-0143`) |
| `name` | yes | Catalogue title |
| `category` | yes | Filter |
| `description_public` | yes | Safe description |
| `found_date` | yes | Display and date filter |
| `found_location` | yes | Display and filter |
| `photo_path` | yes | Object key for the public bucket |
| `status` | yes | `available` / `ready_for_pickup` |
| `created_at` | yes | Ordering |
| `updated_at` | yes | Ordering/cache hints |
| `report_id` | **no** | Internal provenance |
| `storage_location` | **no** | Physical shelf — staff only |
| `verified_by` | **no** | Staff identity |
| `verified_at` | **no** | Review timing |

Rows: only `status IN ('available', 'ready_for_pickup')`. `picked_up` and
`archived` items are invisible even by direct `id` lookup.

`photo_path` is a key, not a URL. For published items the bucket is
`item-photos`; resolve it through `storage_objects` when the source matters.

---

## 4. RPC matrix

| Function | `anon` | Non-admin | Admin | `service_role` | Enforced checks |
| --- | --- | --- | --- | --- | --- |
| `create_report(...)` | yes | yes | yes | yes | Forces `pending`; cannot set reviewer/status/approval fields; table checks + 4,000-char caps |
| `create_claim(...)` | yes | yes | yes | yes | Locks item; requires `available`; forces `pending`; partial unique index |
| `track_submission(code, contact)` | yes | yes | yes | yes | Code + contact match; returns 9 safe fields only |
| `approve_report(...)` | — | denied | yes | yes | `assert_admin`; report lock; pending + no-item checks; item insert |
| `reject_report(...)` | — | denied | yes | yes | `assert_admin`; report lock; pending check |
| `review_claim(...)` | — | denied | yes | yes | `assert_admin`; claim + item locks; availability + approved-claim checks |
| `update_item_status(...)` | — | denied | yes | yes | `assert_admin`; item lock; approved-claim guard; audit log |
| `is_admin(uuid)` | — | yes (boolean) | yes | yes | Reads `profiles.role`; probing accepted as low risk |
| `generate_tracking_code(text)` | — | — | — | yes | Prefix allow-list; counters in `private` |
| `private.assert_admin(uuid)` | — | — | — | — | Private schema; no EXECUTE grants |
| `private.contact_matches(text, text)` | — | — | — | — | Private schema; called by the definer tracking RPC |

“Denied” means the function is not granted, so PostgREST returns
`permission denied for function`. A non-admin who somehow reaches an admin RPC
still gets `ADMIN_REQUIRED` or `ADMIN_MISMATCH`.

### Admin identity checks

```
p_admin_id is null                              → ADMIN_REQUIRED
auth.uid() is not null and <> p_admin_id        → ADMIN_MISMATCH
is_admin(p_admin_id) = false                    → ADMIN_REQUIRED
otherwise                                       → proceed
```

Consequences:

- A non-admin JWT cannot review by passing their own UUID (`ADMIN_REQUIRED`).
- A non-admin JWT cannot borrow an admin UUID (`ADMIN_MISMATCH`).
- A `service_role` call has no `auth.uid()` and may pass an explicit admin id;
  the server must derive that id from the validated session (R-03).

---

## 5. RLS policy inventory

| Table | Policy | Command | Role | USING expression |
| --- | --- | --- | --- | --- |
| `public.reports` | `admin_read_reports` | SELECT | `authenticated` | `public.is_admin(auth.uid())` |
| `public.items` | `admin_read_items` | SELECT | `authenticated` | `public.is_admin(auth.uid())` |
| `public.claims` | `admin_read_claims` | SELECT | `authenticated` | `public.is_admin(auth.uid())` |
| `public.activity_logs` | `admin_read_activity_logs` | SELECT | `authenticated` | `public.is_admin(auth.uid())` |
| `public.storage_objects` | `admin_read_storage_objects` | SELECT | `authenticated` | `public.is_admin(auth.uid())` |
| `public.profiles` | `profiles_select_own_or_admin` | SELECT | `authenticated` | `id = auth.uid() OR public.is_admin(auth.uid())` |
| `storage.objects` | `admin_read_report_photos` | SELECT | `authenticated` | `bucket_id = 'report-photos' AND public.is_admin(auth.uid())` |
| `storage.objects` | `admin_read_claim_evidence` | SELECT | `authenticated` | `bucket_id = 'claim-evidence' AND public.is_admin(auth.uid())` |

No policies for `anon` exist. No INSERT/UPDATE/DELETE policies exist. The
`public_items` view has no RLS; access is controlled by its SELECT grant.

---

## 6. Grant inventory (expected)

```sql
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
order by 1, 2, 3;
```

Expected:

| Grantee | Object | Privilege |
| --- | --- | --- |
| `anon` | `public_items` | SELECT |
| `authenticated` | `public_items` | SELECT |
| `authenticated` | `profiles` | SELECT |
| `authenticated` | `reports` | SELECT |
| `authenticated` | `items` | SELECT |
| `authenticated` | `claims` | SELECT |
| `authenticated` | `activity_logs` | SELECT |
| `authenticated` | `storage_objects` | SELECT |

Anything else — especially INSERT/UPDATE/DELETE, or any `anon` grant on a base
table — is a regression. `service_role` grants are inherited from Supabase
default privileges and are expected.

Function grants:

```sql
select p.proname, coalesce(array_to_string(p.proacl, ', '), '(default)') as acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by p.proname;
```

Expected (abbreviated):

- `anon=X` on `create_report`, `create_claim`, `track_submission`.
- `authenticated=X` on those three, plus `is_admin`, `approve_report`,
  `reject_report`, `review_claim`, `update_item_status`.
- `service_role=X` on all of the above and `generate_tracking_code`.
- No `anon`/`authenticated` EXECUTE on `generate_tracking_code`.

---

## 7. Storage matrix

| Bucket | Public | Limit | MIME | `anon` read | Non-admin read | Admin read | Upload |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `item-photos` | yes | 2 MiB | jpeg/png/webp | yes (public URL) | yes | yes | `service_role` only |
| `report-photos` | no | 2 MiB | jpeg/png/webp | — | — | signed URL | `service_role` only |
| `claim-evidence` | no | 5 MiB | jpeg/png/webp/pdf | — | — | signed URL | `service_role` only |

No Storage INSERT/UPDATE/DELETE policies are created for `anon` or
`authenticated`. Uploads are a trusted server action; the browser receives a
short-lived signed upload URL at most.

---

## 8. Allowed and denied examples

Allowed (visitor):

```http
GET /rest/v1/public_items?select=id,code,name,category,status&status=eq.available
POST /rest/v1/rpc/create_report
POST /rest/v1/rpc/create_claim
POST /rest/v1/rpc/track_submission
```

Denied (visitor):

```http
GET /rest/v1/items?select=storage_location          → 401/403
GET /rest/v1/reports?select=reporter_contact        → 401/403
GET /rest/v1/claims?select=ownership_evidence       → 401/403
GET /rest/v1/activity_logs                          → 401/403
POST /rest/v1/rpc/approve_report                    → 401/403
```

Allowed (admin JWT):

```http
GET /rest/v1/reports?select=*&status=eq.pending
GET /rest/v1/claims?select=*&status=eq.pending
GET /rest/v1/items?select=*&status=eq.available
GET /rest/v1/activity_logs?select=*&order=created_at.desc
POST /rest/v1/rpc/approve_report
POST /rest/v1/rpc/review_claim
POST /rest/v1/rpc/update_item_status
```

Denied (admin JWT):

```http
PATCH /rest/v1/items?id=eq.<id>          → 403 (no UPDATE grant)
PATCH /rest/v1/reports?id=eq.<id>        → 403
DELETE /rest/v1/claims?id=eq.<id>        → 403
```

---

## 9. Invariants to preserve in later phases

1. **Never** grant `anon` or `authenticated` `INSERT`/`UPDATE`/`DELETE` on
   `reports`, `items`, `claims`, `activity_logs`, `profiles`, or
   `storage_objects`.
2. **Never** add a private column to `public.public_items`.
3. **Never** add a policy with `USING (true)` to a table that holds contacts,
   evidence, private descriptions, or notes.
4. **Never** accept `role`, `admin_id`, `reviewed_by`, `reviewed_at`,
   `verified_by`, `verified_at`, `status`, or `review_notes` from a visitor
   request body.
5. **Never** ship the `service_role` key to the browser.
6. Admin promotion stays a service-role/owner operation; `guard_profile_role`
   is a backstop, not the primary control.
7. Private files stay in private buckets; only published item photos live in
   the public bucket.
8. Re-run the §6 grant inventory after every migration that touches
   `public`.

---

## 10. Differences from the Phase 8A posture

| Area | Phase 8A | Phase 8B |
| --- | --- | --- |
| Public catalogue | Deny-all | `public_items` view, 11 columns, 2 statuses |
| Tracking | Deny-all | `track_submission(code, contact)` RPC |
| Admin reads | Deny-all | Six SELECT policies + grants |
| Admin writes | Definer RPCs only | Unchanged (still RPC-only) |
| Private functions | Schema-USAGE protection only | Explicit EXECUTE revokes |
| Storage | No buckets/policies | 3 buckets, admin-only private reads, server-only uploads |
| Anonymous text input | Minimum lengths only | Minimum + maximum lengths |
| Signup trigger | Can abort on 1-char names | Falls back to `Pengguna` |
