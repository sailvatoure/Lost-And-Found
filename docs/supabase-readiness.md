# Supabase Readiness — Lost & Found Perpustakaan Pusat UGM

Status: **partial integration.** The public catalogue and item detail pages read
live `public.items` data through the anonymous Supabase role (Phase 11A).
Reports, claims, tracking, admin actions, and uploads still use the mock
services. This document remains the business-rule inventory the remaining
adapters must preserve.

> **Superseded in part by Phase 8A (2026-11-18).** The concrete schema now lives
> in `supabase/migrations/` and is documented in `docs/database-design.md`. Where
> this document proposed different column names (for example `description` vs
> `description_public`, `location_found` vs `found_location`, `image_url` vs
> `photo_path`) or a single polymorphic photo table, the Phase 8A files are
> authoritative. This document remains useful as the business-rule inventory that
> the future Supabase adapter must preserve.

Last updated: Phase 11A (public catalogue connected).

---

## 1. Current architecture

```
src/app/**            Server Components + server actions (UI)
src/components/**     Client/server presentation
src/actions/**        Server actions: report, claim, track, admin review
src/services/**       Service registry + contracts + mock implementations
src/data/mock/**      Seed datasets (items, reports, claims, activities)
src/types/**          Domain types and enum constants
```

- `src/services/index.ts` is the only place that chooses an implementation:
  `services = { items, reports, claims, activities }`.
- Pages and components import `services` / the server actions only. **No page or
  component imports `src/data/mock/*` directly** (verified in Phase 7).
- `src/services/mock/store.ts` holds one mutable in-memory database
  (`mockDb`), cloned from the seed at process start. It resets on server restart.
- Every mutation records an `AdminActivity` through `recordActivity()`, inside
  the same service call that changes the data, so audit history cannot drift.
- All business rules live in the service layer (`mock-report-service.ts`,
  `mock-claim-service.ts`, `mock-item-service.ts`, `item-status.ts`), not in the
  UI. A Supabase adapter must preserve these rules.

### Connection layer (Phase 11A)

The public catalogue is connected; the remaining business flows still use the
mock services above.

- `src/lib/supabase/client.ts` — publishable-key browser client.
- `src/lib/supabase/server.ts` — per-request cookie-bound server client.
- `src/lib/supabase/admin.ts` — service-role client, server-only.
- `src/lib/supabase/public-server.ts` — anonymous server client for public
  catalogue reads (publishable key only, no visitor cookies, no secret key).
- `src/services/supabase/public-catalog.ts` — `/catalog` and `/catalog/[id]`
  read `public.items`, select only the seven `anon`-readable columns, and filter
  to `available` / `ready_for_pickup`.
- `src/proxy.ts` — Next.js 16 Proxy that refreshes auth cookies.
- `GET /api/health/supabase` and `npm run check:supabase` — read-only
  connectivity check that respects RLS.

The live project grants `anon` column-level `SELECT` on `id, code, name,
category, status, found_date, found_location`. Reading any other column returns
`42501` for the whole query, so the catalogue service must never add one.
The Phase 8B migration in this repository still revokes `anon` from
`public.items`; the live grant is not captured in a migration yet. Reconcile
that in a future approved migration. See `docs/supabase-connection.md`.

### Seed size at Phase 7

| Dataset | Records |
| --- | --- |
| items | 15 |
| reports | 5 |
| claims | 4 |
| activities | 10 |

Runtime data grows from these (visitor submissions and admin decisions). The
seed is consistent: `CLM-2026-0033` is approved and matches the
`ready_for_pickup` state of `LF-2026-0135`.

---

## 2. Current mock data structures

Canonical types live in `src/types/*.ts`. Field names below are the TypeScript
names; the suggested database mapping is in §4.

### 2.1 `FoundItem` (`src/types/item.ts`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | `item_<10 hex>` in mock |
| `code` | `string` | public reference, `LF-YYYY-NNNN`, unique |
| `name` | `string` | public |
| `description` | `string` | public, safe description only |
| `category` | `ItemCategory` | 8 slug values |
| `status` | `ItemStatus` | `available` \| `ready_for_pickup` \| `picked_up` \| `archived` |
| `locationFound` | `LibraryLocation` | 9 values |
| `dateFound` | ISO date | `YYYY-MM-DD`, never in the future |
| `storageLocation` | `string` | **staff-only**, never rendered on public pages |
| `foundBy` | `string` | staff/finder label, staff-only in practice |
| `imageUrl` | `string \| null` | data URL in mock; public URL after storage migration |
| `sourceReportId` | `string \| null` | enforces one item per report |
| `createdAt`, `updatedAt` | ISO timestamp | |

### 2.2 `FoundItemReport` (`src/types/report.ts`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | |
| `trackingCode` | `string` | `RPT-YYYY-NNNN`, unique, used by `/track` |
| `itemName`, `description` | `string` | `description` becomes public after approval |
| `privateDescription` | `string` | **never public** — staff verification only |
| `category`, `locationFound`, `dateFound` | enums/date | |
| `finderName` | `string` | staff-only after submission |
| `finderContact` | `string` | email or phone; staff-only |
| `finderType` | `FinderType` | `mahasiswa` \| `dosen` \| `tenaga-kependidikan` \| `umum` |
| `photoUrl` | `string \| null` | data URL in mock |
| `status` | `ReportStatus` | `pending` \| `approved` \| `rejected` |
| `reviewNote`, `reviewedBy`, `reviewedAt` | nullable | staff-only |
| `itemId` | `string \| null` | set when approved |
| `createdAt`, `updatedAt` | ISO timestamp | |

### 2.3 `OwnershipClaim` (`src/types/claim.ts`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | |
| `trackingCode` | `string` | `CLM-YYYY-NNNN`, unique, used by `/track` |
| `itemId` | `string` | FK to item |
| `itemCode`, `itemName` | `string` | snapshots so the claim stays readable after archival |
| `claimantName`, `faculty`, `email`, `phone` | `string` | private |
| `studentId` | `string \| null` | private |
| `proofDescription` | `string` | private evidence (min 20 chars) |
| `supportingInfo` | `string \| null` | private |
| `status` | `ClaimStatus` | `pending` \| `approved` \| `rejected` |
| `reviewNote`, `reviewedBy`, `reviewedAt` | nullable | staff-only |
| `createdAt`, `updatedAt` | ISO timestamp | |

### 2.4 `AdminActivity` (`src/types/activity.ts`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | |
| `kind` | `ActivityKind` | `report` \| `claim` \| `item` |
| `action` | `ActivityAction` | `approved` \| `rejected` \| `status_changed` |
| `code` | `string` | report/claim tracking code, or item code |
| `subject` | `string` | item name snapshot |
| `actor` | `string \| null` | display name of reviewer |
| `note` | `string \| null` | internal review note |
| `fromStatus`, `toStatus` | `ItemStatus \| null` | only for `status_changed` |
| `createdAt` | ISO timestamp | |

### 2.5 Enumerations (single source of truth)

- `ITEM_CATEGORIES` — `elektronik`, `dokumen`, `tas`, `buku`, `pakaian`,
  `aksesori`, `kunci`, `lainnya`
- `ITEM_STATUSES` — `available`, `ready_for_pickup`, `picked_up`, `archived`
- `PUBLIC_ITEM_STATUSES` — `available`, `ready_for_pickup`
- `LIBRARY_LOCATIONS` — 9 physical locations (see `src/types/item.ts`)
- `FINDER_TYPES`, `REPORT_STATUSES`, `CLAIM_STATUSES`,
  `ACTIVITY_KINDS`, `ACTIVITY_ACTIONS`

Labels are UI-only and live in `src/lib/labels.ts`; they must not be stored.

---

## 3. Existing service interfaces

These are the contracts a Supabase adapter must implement unchanged.

```ts
// src/services/contracts/item-service.ts
interface ItemService {
  list(query?: ItemQuery): Promise<PaginatedResult<FoundItem>>;
  getById(id: ID): Promise<FoundItem | null>;
  getByCode(code: string): Promise<FoundItem | null>;
  getFeatured(limit?: number): Promise<FoundItem[]>;
  getStats(): Promise<ItemStats>;
  create(input: CreateItemInput): Promise<FoundItem>;
  updateStatus(
    id: ID,
    status: ItemStatus,
    options?: UpdateItemStatusOptions, // { actor?, note? }
  ): Promise<FoundItem>;
}

// src/services/contracts/report-service.ts
interface ReportService {
  list(query?: ReportQuery): Promise<PaginatedResult<FoundItemReport>>;
  getById(id: ID): Promise<FoundItemReport | null>;
  getByTrackingCode(code: string): Promise<FoundItemReport | null>;
  create(input: CreateReportInput): Promise<FoundItemReport>;
  review(id: ID, input: ReviewReportInput): Promise<FoundItemReport>;
}

// src/services/contracts/claim-service.ts
interface ClaimService {
  list(query?: ClaimQuery): Promise<PaginatedResult<OwnershipClaim>>;
  getById(id: ID): Promise<OwnershipClaim | null>;
  getByTrackingCode(code: string): Promise<OwnershipClaim | null>;
  listByItem(itemId: ID): Promise<OwnershipClaim[]>;
  create(input: CreateClaimInput): Promise<OwnershipClaim>;
  review(id: ID, input: ReviewClaimInput): Promise<OwnershipClaim>;
}

// src/services/contracts/activity-service.ts
interface ActivityService {
  list(query?: ActivityQuery): Promise<PaginatedResult<AdminActivity>>;
}
```

Shared envelope:

```ts
interface PaginatedResult<T> {
  data: T[];
  meta: {
    page: number; pageSize: number; total: number; totalPages: number;
    hasNextPage: boolean; hasPreviousPage: boolean;
  };
}
```

Errors are transport-agnostic (`src/services/errors.ts`):
`ServiceErrorCode = "NOT_FOUND" | "VALIDATION" | "CONFLICT" | "UNAVAILABLE" | "UNKNOWN"`,
with optional `details: Record<string, string>` used for per-field form errors.
Postgres/PostgREST errors must be mapped into this shape.

### Business rules the adapter must preserve

1. Public catalogue reads only `available` and `ready_for_pickup` unless an
   explicit status filter is supplied by an admin screen.
2. Approving a report creates exactly one `available` item and writes
   `items.source_report_id = report.id`. Duplicate approval is a `CONFLICT`.
3. Rejecting a report never creates an item.
4. A claim may be created only when the item is `available`, and only once per
   contact per item while a pending claim exists.
5. Approving a claim requires the item to be `available` and no other approved
   claim on the same item; the transition to `ready_for_pickup` and the claim
   update are atomic.
6. `ready_for_pickup → available` is blocked while an approved claim exists.
7. Every report review, claim review, and item status change appends one
   activity row in the same transaction.

---

## 4. Required database entities

Suggested schema for `supabase/migrations`. Names are suggestions; types are not.

### 4.1 Enums

```sql
create type item_category   as enum ('elektronik','dokumen','tas','buku','pakaian','aksesori','kunci','lainnya');
create type item_status     as enum ('available','ready_for_pickup','picked_up','archived');
create type library_location as enum ('Lobby Utama','Ruang Baca Lantai 1','Ruang Baca Lantai 2',
  'Ruang Referensi & Koleksi Khusus','Ruang Diskusi','Area Kantin','Area Parkir','Toilet','Lainnya');
create type finder_type     as enum ('mahasiswa','dosen','tenaga-kependidikan','umum');
create type report_status   as enum ('pending','approved','rejected');
create type claim_status    as enum ('pending','approved','rejected');
create type activity_kind   as enum ('report','claim','item');
create type activity_action as enum ('approved','rejected','status_changed');
```

### 4.2 `items`

```sql
create table public.items (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique,
  name              text not null check (char_length(btrim(name)) >= 3),
  description       text not null,
  category          item_category not null,
  status            item_status not null default 'available',
  location_found    library_location not null,
  date_found        date not null,
  storage_location  text not null,
  found_by          text not null,
  image_url         text,
  source_report_id  uuid unique references public.reports(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index items_status_idx      on public.items (status);
create index items_category_idx    on public.items (category);
create index items_date_found_idx  on public.items (date_found desc);
create index items_search_idx      on public.items
  using gin (to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(description,'') || ' ' || code));
```

> `source_report_id` is `unique`, which is the database-level guarantee that one
> report can never produce two catalogue items.

### 4.3 `reports`

```sql
create table public.reports (
  id                  uuid primary key default gen_random_uuid(),
  tracking_code       text not null unique,
  item_name           text not null,
  description         text not null,
  private_description text not null,
  category            item_category not null,
  location_found      library_location not null,
  date_found          date not null,
  finder_name         text not null,
  finder_contact      text not null,
  finder_type         finder_type not null,
  photo_url           text,
  status              report_status not null default 'pending',
  review_note         text,
  reviewed_by         text,
  reviewed_at         timestamptz,
  item_id             uuid references public.items(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index reports_status_created_idx on public.reports (status, created_at desc);
-- case-insensitive lookup for /track
create unique index reports_tracking_code_lower_idx on public.reports (lower(tracking_code));
```

The `reports.item_id ↔ items.source_report_id` pair is circular. Create the item
first, then update the report, inside one RPC/transaction. Both sides are
nullable so the order is safe.

### 4.4 `claims`

```sql
create table public.claims (
  id                 uuid primary key default gen_random_uuid(),
  tracking_code      text not null unique,
  item_id            uuid not null references public.items(id) on delete restrict,
  item_code          text not null,
  item_name          text not null,
  claimant_name      text not null,
  student_id         text,
  faculty            text not null,
  email              text not null,
  phone              text not null,
  proof_description  text not null check (char_length(btrim(proof_description)) >= 20),
  supporting_info    text,
  status             claim_status not null default 'pending',
  review_note        text,
  reviewed_by        text,
  reviewed_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Hard guarantee: at most one approved claim per item.
create unique index claims_one_approved_per_item
  on public.claims (item_id) where status = 'approved';

create index claims_status_created_idx on public.claims (status, created_at desc);
create index claims_item_idx on public.claims (item_id);
create unique index claims_tracking_code_lower_idx on public.claims (lower(tracking_code));
```

The "one pending claim per contact per item" rule involves email **or** phone, so
it is enforced inside the `create_claim` RPC rather than by a single index.

### 4.5 `activities`

```sql
create table public.activities (
  id          uuid primary key default gen_random_uuid(),
  kind        activity_kind not null,
  action      activity_action not null,
  code        text not null,
  subject     text not null,
  actor       text,
  note        text,
  from_status item_status,
  to_status   item_status,
  created_at  timestamptz not null default now()
);

create index activities_created_idx on public.activities (created_at desc);
create index activities_kind_idx    on public.activities (kind);
```

### 4.6 Staff identity (auth)

```sql
create table public.admin_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null,
  role       text not null default 'staff', -- staff | supervisor
  created_at timestamptz not null default now()
);
```

The `role` here is the internal role shown in `actor`/`reviewed_by`. Access to the
panel is decided by the presence of a row in `admin_users`, not by the email.

---

## 5. Required API operations

The UI calls services, not PostgREST directly. A Supabase adapter can use
PostgREST for simple reads and **must** use RPC for every multi-row mutation so
the business rules and activity log stay transactional.

| Service call | Suggested implementation |
| --- | --- |
| `items.list` | **Public catalogue implemented** in `src/services/supabase/public-catalog.ts`: `select` with `range()`, public `status`/`category` filters, `found_date` bounds, `or()` search on `name`/`code`, `order(found_date desc)`; `count: 'exact'`. The admin item list still uses the mock service. |
| `items.getById` / `getByCode` | **Public detail implemented** (`getPublicCatalogItem`, by id only) with a public-status filter. `getByCode` remains mock. |
| `items.getFeatured` | `select ... eq('status','available').order('date_found',{ascending:false}).limit(n)` |
| `items.getStats` | **RPC `item_stats()`** (one aggregate query) — not a 100-row slice |
| `items.create` | admin-only; preferred path is `review_report` RPC |
| `items.updateStatus` | **RPC `update_item_status(p_item uuid, p_status item_status, p_note text)`** — checks approved-claim guard, updates row, inserts activity |
| `reports.list` | admin-only `select`, filters + pagination, `count: 'exact'` |
| `reports.getById` | admin-only `select` |
| `reports.getByTrackingCode` | service-role/security-definer only (contact data) |
| `reports.create` | `insert` from anon (RLS-checked), status forced to `pending` |
| `reports.review` | **RPC `review_report(p_report uuid, p_decision report_status, p_note text, p_storage text)`** — creates item, sets `reports.item_id`, writes activity, atomically |
| `claims.list` / `getById` / `listByItem` | admin-only `select` |
| `claims.getByTrackingCode` | service-role or `track_application` RPC |
| `claims.create` | **RPC `create_claim(p_item uuid, p_claim jsonb)`** — validates item status, duplicate pending contact, generates tracking code |
| `claims.review` | **RPC `review_claim(p_claim uuid, p_decision claim_status, p_note text)`** — one-approved-per-item + item availability guards, item → `ready_for_pickup`, activity, atomically |
| `activities.list` | admin-only `select` ordered by `created_at desc` |
| `/track` | **RPC `track_application(p_code text, p_contact text)`** returning only public-safe fields (see §9) |

### Reference code generation

Mock: `createCode()` scans existing codes and increments the highest numeric
suffix for the current year (`LF-2026-0143`). This is not concurrency safe.

Supabase options, in order of preference:

1. **Per-year Postgres sequence** + formatting:
   `'LF-' || extract(year from now())::int || '-' || lpad(nextval('item_code_seq')::text, 4, '0')`.
   Add a `code_counters(year, kind, last_value)` table if numbering must restart
   per year.
2. A `unique` constraint plus retry on conflict (simple, slightly noisy).
3. `uuid` as the public reference instead of a readable code (changes UI copy —
   avoid).

Recommended: option 1 inside the same RPC that inserts the row.

### Pagination and counts

`normalizePagination` currently caps `pageSize` at 100. Phase 7 documented that
admin dashboard/reports/claims derive totals from a ≤100-row slice. The Supabase
implementation must:

- return real totals via PostgREST's `count: 'exact'` (or `head` count queries);
- compute dashboard statistics with aggregate RPCs, not by fetching pages.

This removes the known mock limitation without any UI change.

---

## 6. Authentication requirements

### 6.1 Staff (admin panel)

Current state (updated 2026-11-21): **implemented in Phase 9B** — see
`docs/admin-auth.md`. The demo credential module is deleted. The portal uses
Supabase Auth email + password, a server-verified `profiles.role = 'admin'`
check (`src/lib/auth/admin-session.ts`), a Proxy-level redirect plus layout and
page guards, and `signOut()`-based logout. The items below record the original
requirements and what remains open.

Requirements and status:

- Supabase Auth, email + password, **public sign-up disabled**. — Done.
- Staff accounts created by an administrator (dashboard or seed script). — Done,
  via the Supabase Dashboard/Admin API; promotion is a SQL Editor operation.
- The authorization source of truth is `public.profiles.role`, not
  `public.admin_users`. — Done. No `admin_users` table exists in the applied
  schema; do not add a second source of truth.
- Session handled with `@supabase/ssr` cookies; server-side helpers
  `createServerClient` / `createBrowserClient`. — Done
  (`src/lib/supabase/{client,server}.ts`).
- `src/proxy.ts` refreshes the session and rejects unauthenticated/non-admin
  requests for `/admin/*` with a `307` redirect to `/admin/login`. — Done.
  Pages and the layout re-check with `getAdminProfile()`; the Proxy is not the
  only layer.
- Remove `adminDemoAccount.password` from the client bundle; delete the demo
  notice and auto-fill button. — Done: `src/config/admin.ts` and
  `src/hooks/use-mock-logout.ts` are deleted.
- Server actions (`reviewReportAction`, `reviewClaimAction`,
  `updateItemStatusAction`) must re-check the session server-side. — Done:
  each awaits `requireAdmin()` in `src/actions/admin.ts`, and the reviewer name
  comes from the verified profile.
- Logout calls `supabase.auth.signOut()` and clears cookies. — Done
  (`logoutAction`).
- Optional: TOTP MFA for supervisors; `reviewed_by` should come from the
  authenticated profile, not a constant. — `reviewed_by` is done; MFA remains
  open (use the Supabase Dashboard until designed).

### 6.2 Visitors

- No account. Report and claim submission stay anonymous.
- Because anonymous `insert` is open, add abuse protection:
  Cloudflare Turnstile / hCaptcha token verified in the server action, plus a
  per-IP rate limit (Supabase Edge Function or middleware).
- `/track` must be authorized by **code + contact** server-side. Never expose
  `reports`/`claims` rows to `anon`; use the `track_application` RPC.

---

## 7. Storage requirements

Status (2026-11-22): **Phase 10A implemented against the live buckets** — see
`docs/storage.md`. The report form still uses a base64 `data:` URL while the
services are mock; that must not be used with Postgres.

Existing buckets (inspected; do not create or rename them without approval):

| Bucket | Visibility | Contents | Access |
| --- | --- | --- | --- |
| `item-images` | public | approved catalogue item photos | server upload with a secret key; public URL behind `/api/media/items/[itemId]` status check |
| `report-images` | private | unapproved report photos | server upload; admin-only signed URL (no public route yet) |
| `claim-evidence` | private | JPG, PNG, WebP or PDF evidence | server upload; admin-only `/api/admin/claims/[claimId]/evidence` and a 60-second signed URL |

- Storage service hard cap: 5 MiB per image, 5 MiB for claim evidence. Detect the
  real file type from magic bytes; do not trust the browser MIME type or
  filename. The public report form keeps a stricter 2 MiB UX rule.
- Object keys are `reports/<uuid>.<ext>` (report-images),
  `items/<uuid>.<ext>` (item-images), and `claims/<uuid>.<ext>`
  (claim-evidence).
- Never place a report photo in `item-images`; the public bucket may only hold
  approved catalogue photos.
- Register every upload in `public.storage_objects` after the owner row exists.
  The mock services have no Postgres rows, so the forms cannot upload until the
  Supabase adapters land. Do not insert metadata with a mock id: the foreign
  keys will reject it.
- **Live blocker:** `service_role` lacks SELECT/INSERT/DELETE grants on
  `storage_objects`, and SELECT on `profiles`/`items`, after the Phase 8B
  revokes. Storage objects upload fine, but metadata writes fail with `42501`.
  The minimal fix is preserved unapplied at
  `docs/proposed/20261121120000_phase_10a_service_role_grants.sql`.
- Store the key, not a signed URL. Sign at read time.
- On metadata failure, delete the just-uploaded object. Reconcile dry-run first
  with `getStorageService().reconcileAll()`; apply only after review.
- The secret key stays server-only. Never prefix it with `NEXT_PUBLIC_`.

The applied Phase 8B policy `admin_read_report_photos` points at the non-existent
`report-photos` bucket. The storage adapter does not rely on it (trusted
server-side signing after an application-level admin check), and alignment
policies for the real `report-images`/`claim-evidence` buckets are preserved
unapplied at
`docs/proposed/20261121120100_phase_10a_storage_policy_alignment.sql`.
`docs/proposed/20261120130000_storage_bucket_policy_alignment.sql` is superseded
by that file.

---

## 8. Row Level Security requirements

Enable RLS on every table (default deny). Policies below assume
`public.is_admin()` is a `security definer` function with a pinned
`search_path`. In the applied schema it returns true when the caller's
`profiles.role = 'admin'`; there is no `admin_users` table. The `admin_users`
row in the table below is an obsolete target-design artifact — keep
`profiles.role` as the only authorization source.

```sql
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
```

| Table | anon | authenticated staff | notes |
| --- | --- | --- | --- |
| `items` | `select` where `status in ('available','ready_for_pickup')` | full CRUD | public must never see `storage_location`, `found_by`, `source_report_id` — expose through a `public_items` view rather than `select *` |
| `reports` | `insert` only, `with check (status = 'pending' and reviewed_by is null and item_id is null)` | `select`, `update` via RPC | no anon select; `private_description` and contact fields never leave staff scope |
| `claims` | `insert` only, `with check (status = 'pending')` | `select`, `update` via RPC | no anon select; tracking goes through RPC |
| `activities` | none | `select` only | inserts happen inside `security definer` RPCs / service role |
| `admin_users` | none | `select` own row; supervisors manage | **Not used.** The applied schema authorizes through `profiles.role`; do not create this table. |
| `storage.objects` (`report-photos`) | `insert` into own signed path | `select` | no public read |
| `storage.objects` (`item-photos`) | `select` | `insert/update/delete` | public read is fine |

Additional hardening:

- Mark RPCs `security definer set search_path = public, pg_temp` and revoke
  execute from `public` where not needed, then grant to `anon` (report/claim
  create, track) or `authenticated` (admin reviews).
- The `track_application` RPC must return `tracking_code`, `kind`, `status`,
  `item_name`, `item_code`, `created_at` only — never names, contacts, evidence,
  or notes.
- Do not expose `reports` or `claims` through PostgREST to `anon`, even with
  column grants; column-level grants are easy to regress.
- Consider a `public_items` view (`security_invoker`) that selects only
  catalogue-safe columns, and point the public catalogue adapter at it.
- Rate-limit `anon` inserts at the edge; RLS cannot stop volume abuse.

### Public/private field map (must remain true after migration)

| Public | Staff-only |
| --- | --- |
| item name, description, category, status, location found, date found, code, photo | `storage_location`, `found_by`, `source_report_id` |
| report item name/description after approval | `private_description`, `finder_name`, `finder_contact`, review fields |
| claim item snapshot, claim status, tracking code | claimant identity, contact, `proof_description`, `supporting_info`, review fields |
| activity none | everything |

---

## 9. Migration checklist

1. **Install** `@supabase/supabase-js` and `@supabase/ssr`; add
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` (server-only) to `.env.local` and the deployment
   environment.
2. **Schema**: apply enums, tables, indexes, `is_admin()`, `admin_users`.
3. **RPCs**: `review_report`, `review_claim`, `update_item_status`,
   `create_claim`, `track_application`, `item_stats`.
4. **Storage**: create both buckets and policies; switch the report action to
   upload and store a path instead of a base64 data URL.
5. **Adapters**: add `src/services/supabase/*` implementing the four contracts.
   Keep `Mock*` implementations for local demos and tests. Select the
   implementation in `src/services/index.ts` from an environment variable.
6. **Auth**: done in Phase 9B — `AdminLoginForm` calls `signInWithPassword`
   through a Server Action, `src/proxy.ts` guards `/admin/*`, every admin
   Server Action re-checks `profiles.role`, and the session profile replaced
   `adminDemoAccount`. See `docs/admin-auth.md`.
7. **Seed**: port `src/data/mock/*.ts` into a one-time seed script (service role)
   so the demo dataset survives the switch. Keep codes identical.
8. **Remove mock-only code**: `src/services/mock/store.ts` data URL handling,
   `simulateLatency`, `adminDemoNotice`, demo auto-fill.
9. **Re-run** Phase 7 scenarios A/B/C and the admin flow against Supabase; verify
   the same codes, statuses, and activity entries appear.

### Known gaps carried over from the mock MVP

| Gap | Migration note |
| --- | --- |
| Dashboard/report/claim totals come from a ≤100-row slice | use exact counts + `item_stats()` RPC |
| Reference codes are generated by scanning in-memory arrays | use per-year sequences inside RPCs |
| Login is a client-side simulation; `/admin/*` has no guard | **Done in Phase 9B** — Supabase Auth + `profiles.role` + Proxy/page guards |
| Photos are base64 data URLs in memory | Storage buckets + URLs |
| Tracking authorization compares contact strings client-side after fetching the row | move comparison into a `security definer` RPC |
| `item_008`/`CLM-2026-0033` consistency was fixed in seed only | enforce with the partial unique index on approved claims |
| Soft 404 from `notFound()` inside Suspense (HTTP 200, `noindex`) | unchanged by Supabase; fix separately if SEO requires a real 404 |
| No rate limiting on anonymous submissions | add captcha + edge rate limit |

---

## 10. Environment variables

```bash
# Browser-safe
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=

# Server-only. Bypasses RLS. Never prefix with NEXT_PUBLIC_.
SUPABASE_SECRET_KEY=
```

Legacy fallback: `SUPABASE_SERVICE_ROLE_KEY` is accepted by the server-only
admin/storage modules when `SUPABASE_SECRET_KEY` is absent. Prefer the secret
key. The client configuration uses only the two `NEXT_PUBLIC_SUPABASE_*`
variables above.

`SUPABASE_SECRET_KEY` must never be imported into a client component or exposed
with `NEXT_PUBLIC_`. It is read only by `src/lib/supabase/admin.ts` and
`src/services/storage/server.ts`, both of which import `server-only`.

The public catalogue and item detail pages read Supabase through
`src/services/supabase/public-catalog.ts`. The report, claim, tracking, and admin
services in `src/services/index.ts` still use mock data. Verify the database
path with `npm run check:supabase`, `GET /api/health/supabase`, or by opening
`/catalog`.
