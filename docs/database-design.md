# Database Design — Lost & Found Perpustakaan Pusat UGM

Phase 8A deliverable. Supabase PostgreSQL 15+ schema for reports, catalogue
items, ownership claims, admin activity and private file metadata.

Status: **SQL authored and reviewed, not yet executed against a live database.**
Nothing in the application imports Supabase yet; the mock services remain the
only runtime data source.

- Migrations: `supabase/migrations/`
- Apply order: `...120000` → `...120100` → `...120200` → `...120300`
- Companion document: `docs/supabase-readiness.md` (business rules inventory)

---

## 1. Inspection result

The repository was inspected before any SQL was written:

| Check | Result |
| --- | --- |
| `supabase/` directory | absent |
| Existing `.sql` files | none outside `node_modules` / `.next` |
| Supabase packages in `package.json` | none |
| `NEXT_PUBLIC_SUPABASE_*` / `SUPABASE_*` env vars | none |
| Linked Supabase CLI project | none |

Conclusion: the target database is empty, so there are **no existing tables to
preserve and no schema conflicts to resolve**. The migrations below only create
objects; they never drop or recreate an existing table.

---

## 2. Design principles

1. **Visitors stay anonymous.** Reports and claims are written through
   `SECURITY DEFINER` RPCs, so `anon` needs no table privileges.
2. **Private data has no public read path.** `description_private`,
   `reporter_contact`, `claimant_contact`, `ownership_evidence`,
   `storage_location` and all reviewer fields are staff-only. RLS is enabled with
   no policies in Phase 8A (deny by default); read policies arrive in Phase 8B.
3. **Business invariants live in the database.** One item per report, one pending
   claim per item, one approved claim per item, no self-service role escalation.
4. **Approval workflows are single transactions.** Every state change locks the
   rows it depends on (`SELECT … FOR UPDATE`), so double approvals are impossible
   even under concurrent admin clicks.
5. **Human-readable references come from counters, not `count(*)`.** `LF-2026-0143`,
   `RPT-2026-0092`, `CLM-2026-0035` are generated atomically per year.
6. **The application's domain model is preserved.** Where the Phase 8A brief and
   the current UI disagreed, differences are listed explicitly in §10.

---

## 3. Relationships

```mermaid
erDiagram
    auth_users ||--|| profiles : "1:1 account"
    profiles o|--o{ reports : "reviewed_by"
    profiles o|--o{ items : "verified_by"
    profiles o|--o{ claims : "reviewed_by"
    profiles o|--o{ activity_logs : "admin_id"

    reports |o--o| items : "publishes (report_id UNIQUE)"
    items ||--o{ claims : "receives"

    reports o|--o{ storage_objects : "report_photo"
    items   o|--o{ storage_objects : "item_photo"
    claims  o|--o{ storage_objects : "claim_evidence"

    profiles {
        uuid id PK
        text full_name
        user_role role
        timestamptz created_at
        timestamptz updated_at
    }

    reports {
        uuid id PK
        text tracking_code UK
        text reporter_name
        text reporter_contact
        finder_type finder_type
        text item_name
        item_category category
        text description_public
        text description_private
        date found_date
        found_location found_location
        text photo_path
        report_status status
        uuid reviewed_by FK
        timestamptz reviewed_at
        timestamptz created_at
        timestamptz updated_at
    }

    items {
        uuid id PK
        text code UK
        uuid report_id FK "UNIQUE"
        text name
        item_category category
        text description_public
        date found_date
        found_location found_location
        text photo_path
        text storage_location
        item_status status
        uuid verified_by FK
        timestamptz verified_at
        timestamptz created_at
        timestamptz updated_at
    }

    claims {
        uuid id PK
        text tracking_code UK
        uuid item_id FK
        text claimant_name
        text claimant_contact
        text ownership_evidence
        claim_status status
        uuid reviewed_by FK
        text review_notes
        timestamptz reviewed_at
        timestamptz created_at
        timestamptz updated_at
    }

    activity_logs {
        uuid id PK
        uuid admin_id FK
        activity_action action
        activity_entity entity_type
        uuid entity_id
        jsonb details
        timestamptz created_at
    }

    storage_objects {
        uuid id PK
        uuid report_id FK
        uuid item_id FK
        uuid claim_id FK
        storage_purpose purpose
        text provider
        text bucket_name
        text object_key
        bigint file_size
        text content_type
        text checksum
        timestamptz created_at
    }
```

`auth_users` is Supabase's `auth.users`. It is drawn as an entity only to show
the 1:1 profile relationship; the migration does not create it.

### Cardinality notes

- `reports` → `items` is 0..1 : 0..1. `items.report_id` is nullable (staff may
  register an item without a report) but `UNIQUE`, which makes "one report
  produces at most one item" a database guarantee.
- `items` → `claims` is 1 : 0..N, but only **one pending** and **one approved**
  claim may exist per item. Both rules are partial unique indexes.
- `activity_logs.entity_id` is polymorphic (`report` / `item` / `claim`) and
  therefore has no foreign key. `details` snapshots the display fields so the
  feed still reads correctly if a record is renamed.
- `storage_objects` is application metadata, **not** Supabase's internal
  `storage.objects`. It records which report/item/claim owns a file and can be
  joined for cleanup.

---

## 4. Enumerations

Stable slugs are stored; Indonesian labels stay in `src/lib/labels.ts`.

| Type | Values |
| --- | --- |
| `user_role` | `admin`, `visitor` |
| `finder_type` | `mahasiswa`, `dosen`, `tenaga-kependidikan`, `umum` |
| `item_category` | `elektronik`, `dokumen`, `tas`, `buku`, `pakaian`, `aksesori`, `kunci`, `lainnya` |
| `found_location` | `Lobby Utama`, `Ruang Baca Lantai 1`, `Ruang Baca Lantai 2`, `Ruang Referensi & Koleksi Khusus`, `Ruang Diskusi`, `Area Kantin`, `Area Parkir`, `Toilet`, `Lainnya` |
| `report_status` | `pending`, `approved`, `rejected` |
| `item_status` | `available`, `ready_for_pickup`, `picked_up`, `archived` |
| `claim_status` | `pending`, `approved`, `rejected` |
| `activity_action` | `submitted`, `approved`, `rejected`, `status_changed` |
| `activity_entity` | `report`, `item`, `claim` |
| `storage_purpose` | `report_photo`, `item_photo`, `claim_evidence` |

`activity_action` includes `submitted` for future visitor-submission auditing.
No Phase 8A function writes it today.

---

## 5. Tables

### 5.1 `profiles`

One row per Supabase Auth user, created automatically by the
`on_auth_user_created` trigger. Visitors do not need an account in the MVP, but
the model is ready for optional accounts.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | PK, FK → `auth.users(id)` `ON DELETE CASCADE` |
| `full_name` | `text` | 2–120 chars after trim |
| `role` | `user_role` | default `visitor` |
| `created_at` | `timestamptz` | default `now()` |
| `updated_at` | `timestamptz` | maintained by trigger |

Authorization is always `role = 'admin'`. Promotion is a manual SQL action; a
user cannot promote themselves (`profiles_guard_role` trigger).

### 5.2 `reports`

A visitor submission. Private until an admin approves it.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | PK, `gen_random_uuid()` |
| `tracking_code` | `text` | unique, `RPT-YYYY-NNNN`, generated |
| `reporter_name` | `text` | 2–120 chars |
| `reporter_contact` | `text` | email or phone (8–20 chars) |
| `finder_type` | `finder_type` | default `umum` |
| `item_name` | `text` | 3–160 chars |
| `category` | `item_category` | required |
| `description_public` | `text` | ≥ 10 chars; safe to publish after approval |
| `description_private` | `text` | ≥ 10 chars; staff-only |
| `found_date` | `date` | not after today in `Asia/Jakarta` |
| `found_location` | `found_location` | required |
| `photo_path` | `text` | nullable, ≤ 512 chars, relative object key |
| `status` | `report_status` | default `pending` |
| `reviewed_by` | `uuid` | FK → `profiles`, `ON DELETE RESTRICT` |
| `review_notes` | `text` | nullable |
| `reviewed_at` | `timestamptz` | nullable |
| `created_at`, `updated_at` | `timestamptz` | defaults + trigger |

`photo_path` is a **bucket-relative key** (for example
`reports/2026/11/uuid.webp`), not a public URL and not a leading-slash path.
Public URLs are signed/derived at read time.

### 5.3 `items`

The public catalogue. Created by `approve_report()` (or by staff directly when
an item was found without a report).

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `code` | `text` | unique, `LF-YYYY-NNNN`, generated |
| `report_id` | `uuid` | nullable FK → `reports`, **UNIQUE**, `ON DELETE SET NULL` |
| `name` | `text` | 3–160 chars |
| `category` | `item_category` | required |
| `description_public` | `text` | ≥ 10 chars |
| `found_date` | `date` | not after today in `Asia/Jakarta` |
| `found_location` | `found_location` | required |
| `photo_path` | `text` | nullable, same rules as reports |
| `storage_location` | `text` | default `Rak Barang - Meja Layanan Lantai 1`, staff-only |
| `status` | `item_status` | default `available` |
| `verified_by` | `uuid` | FK → `profiles`, `ON DELETE RESTRICT` |
| `verified_at` | `timestamptz` | set together with `verified_by` |
| `created_at`, `updated_at` | `timestamptz` | defaults + trigger |

Only `available` and `ready_for_pickup` are public; the Phase 8B read policy will
filter on this. `storage_location` must never be exposed by a public view.

### 5.4 `claims`

An ownership claim against one item.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `tracking_code` | `text` | unique, `CLM-YYYY-NNNN`, generated |
| `item_id` | `uuid` | FK → `items`, `ON DELETE RESTRICT` |
| `claimant_name` | `text` | 2–120 chars |
| `claimant_contact` | `text` | email or phone; staff-only |
| `ownership_evidence` | `text` | ≥ 20 chars; staff-only |
| `status` | `claim_status` | default `pending` |
| `reviewed_by` | `uuid` | FK → `profiles`, `ON DELETE RESTRICT` |
| `review_notes` | `text` | nullable |
| `reviewed_at` | `timestamptz` | nullable |
| `created_at`, `updated_at` | `timestamptz` | defaults + trigger |

`item_id` uses `ON DELETE RESTRICT` on purpose: deleting a claimable item would
silently destroy claim history, so staff must archive items instead.

### 5.5 `activity_logs`

Append-only admin audit trail. Written only by the workflow RPCs.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `admin_id` | `uuid` | FK → `profiles`, `ON DELETE SET NULL` |
| `action` | `activity_action` | `approved` / `rejected` / `status_changed` |
| `entity_type` | `activity_entity` | `report` / `item` / `claim` |
| `entity_id` | `uuid` | polymorphic, no FK |
| `details` | `jsonb` | must be a JSON object |
| `created_at` | `timestamptz` | default `now()` |

Typical `details` payloads:

```json
{ "tracking_code": "CLM-2026-0035", "item_id": "…", "item_code": "LF-2026-0143",
  "item_name": "Dompet kulit", "note": "Kepemilikan terverifikasi." }
```

```json
{ "item_code": "LF-2026-0143", "item_name": "Dompet kulit",
  "from_status": "available", "to_status": "ready_for_pickup",
  "claim_id": "…", "note": "Klaim CLM-2026-0035 disetujui; barang siap diambil." }
```

`admin_id` becomes `NULL` if a profile is deleted, so history is never lost.

### 5.6 `storage_objects`

Registry of uploaded files with ownership and integrity metadata. Supports the
file classes the product needs. The server-side upload/signing flow is
documented in `docs/storage.md`; the buckets are `item-images` (public, approved
catalogue photos), `report-images` (private, unapproved report photos), and
`claim-evidence` (private).

- **Found-item photos** — attached to a report (`report_photo`) and/or a
  published item (`item_photo`).
- **Private ownership evidence** — attached to a claim (`claim_evidence`); staff
  only.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `report_id` | `uuid` | nullable FK → `reports`, `ON DELETE CASCADE` |
| `item_id` | `uuid` | nullable FK → `items`, `ON DELETE CASCADE` |
| `claim_id` | `uuid` | nullable FK → `claims`, `ON DELETE CASCADE` |
| `purpose` | `storage_purpose` | required |
| `provider` | `text` | default `supabase`, 1–32 chars |
| `bucket_name` | `text` | 1–63 chars |
| `object_key` | `text` | 1–512 chars, relative, no `..` |
| `file_size` | `bigint` | 1 byte – 5 MiB |
| `content_type` | `text` | `image/jpeg`, `image/png`, `image/webp`, `application/pdf` |
| `checksum` | `text` | optional SHA-256 hex (64 chars) |
| `created_at` | `timestamptz` | default `now()` |

Design notes:

- At least one owner (`report_id`/`item_id`/`claim_id`) is required.
- `storage_objects_purpose_owner` requires the owner that matches `purpose`
  (a `report_photo` row must have `report_id`). Extra owners are allowed, e.g. an
  item photo that also references its source report.
- `(bucket_name, object_key)` is unique, so the same object cannot be registered
  twice.
- `storage_objects_photo_is_image` keeps PDFs out of the photo purposes while
  still allowing `application/pdf` evidence.
- `file_size` allows up to 5 MiB for every purpose, matching the Phase 10A
  storage-service cap. The public report form keeps a stricter 2 MiB UX rule
  (`src/lib/validation.ts`); that is not a database rule.
- `photo_path` on `reports`/`items` is the key currently used for display. If a
  photo is replaced, insert a new `storage_objects` row and update `photo_path`;
  the old row can be cleaned up separately.

---

## 6. Constraints and indexes

### Named table constraints

| Table | Constraint | Meaning |
| --- | --- | --- |
| `reports` | `reports_tracking_code_key` | reference codes are unique |
| `reports` | `reports_tracking_code_format` | `^RPT-[0-9]{4}-[0-9]{4}$` |
| `reports` | `reports_review_consistency` | pending ⇔ no reviewer; reviewed ⇒ reviewer + timestamp |
| `items` | `items_code_key` / `items_code_format` | unique `LF-YYYY-NNNN` |
| `items` | `items_one_per_report` | `UNIQUE (report_id)` — one catalogue item per report |
| `items` | `items_verification_consistency` | `verified_by` and `verified_at` set together |
| `claims` | `claims_tracking_code_key` / `_format` | unique `CLM-YYYY-NNNN` |
| `claims` | `claims_review_consistency` | same reviewer rule as reports |
| `activity_logs` | `activity_logs_details_object` | `details` must be a JSON object |
| `storage_objects` | `storage_objects_bucket_key_key` | `(bucket_name, object_key)` unique |
| `storage_objects` | `storage_objects_owner_present` | at least one owner id |
| `storage_objects` | `storage_objects_purpose_owner` | purpose matches owner |
| `storage_objects` | `storage_objects_photo_is_image` | report/item photos must be `image/*` |

Additional unnamed `CHECK` constraints enforce text length, contact format,
non-future dates, safe relative paths, file size and MIME type. See the column
tables above.

Date comparisons use `(now() at time zone 'Asia/Jakarta')::date` rather than
`current_date`, because Supabase runs PostgreSQL in UTC while the product works
in Jakarta time. With raw `current_date`, a report filed between 00:00 and 06:59
WIB would be rejected as "in the future".

### Partial unique indexes (the claim rules)

```sql
create unique index claims_one_pending_per_item
  on public.claims (item_id) where status = 'pending';

create unique index claims_one_approved_per_item
  on public.claims (item_id) where status = 'approved';
```

A second pending claim fails with `unique_violation`, which `create_claim()`
translates to `CLAIM_ALREADY_PENDING`. Rejected claims do not block a new attempt,
which matches the product flow.

### Performance indexes

| Index | Supports |
| --- | --- |
| `profiles_role_idx` | admin lookups |
| `reports_status_created_idx`, `reports_category_created_idx`, `reports_created_idx` | admin queue filters and newest-first paging |
| `reports_search_trgm_idx` (GIN, trigram) | free-text search over `item_name || reporter_name || tracking_code` |
| `items_status_found_date_idx`, `items_category_found_date_idx`, `items_found_date_idx` | public catalogue filters and date range |
| `items_search_trgm_idx` (GIN, trigram) | catalogue search over name/description/code |
| `claims_item_idx`, `claims_status_created_idx` | claims per item, admin claim queue |
| `activity_logs_created_idx`, `activity_logs_admin_idx`, `activity_logs_entity_idx` | dashboard feed, per-admin and per-entity timelines |
| `activity_logs_details_gin` (`jsonb_path_ops`) | containment queries on `details` |
| `storage_objects_report_idx` / `_item_idx` / `_claim_idx` / `_purpose_idx` | resolve and clean up files per owner |

The `gin_trgm_ops` indexes assume `pg_trgm` is installed. Supabase keeps it in
the `extensions` schema, so the index migration sets
`search_path = public, extensions` for the duration of the transaction.

---

## 7. Workflow functions

All workflow functions are `SECURITY DEFINER` with a pinned `search_path`, and
each call is its own transaction. They are the only write path once RLS policies
land.

| Function | Caller | Purpose | Locks |
| --- | --- | --- | --- |
| `create_report(...)` | `anon` | create a pending report, generate `RPT` code | none |
| `approve_report(report, admin, storage?, notes?)` | admin | create the single item, mark report approved, log | report row |
| `reject_report(report, admin, notes?)` | admin | mark report rejected, log | report row |
| `create_claim(item, name, contact, evidence)` | `anon` | create one pending claim | item row |
| `review_claim(claim, decision, admin, notes?)` | admin | approve/reject; on approval move item to `ready_for_pickup`, log twice | claim row, then item row |
| `update_item_status(item, status, admin, note?)` | admin | lifecycle transition + log | item row |
| `is_admin(user?)` | authenticated | RLS helper; true when `profiles.role = 'admin'` | none |
| `generate_tracking_code(prefix)` | `service_role` / RPCs | atomic `LF`/`RPT`/`CLM` counter | counter row |

### Concurrency guarantees

- `approve_report` locks the report with `SELECT … FOR UPDATE`, then re-checks
  `status = 'pending'` and `NOT EXISTS (item for report)`. Concurrent approvals
  serialize; the second raises `REPORT_ALREADY_REVIEWED`.
- `create_claim` locks the item, re-checks `status = 'available'`, then inserts.
  Two different claimants serialize; the second hits the partial unique index and
  gets `CLAIM_ALREADY_PENDING`.
- `review_claim` locks the claim first, then the item, and re-checks that the item
  is still `available`. Approving writes the claim decision **and** the item
  status change in the same transaction, matching the mock service behaviour.
- `update_item_status` refuses to move an item back to `available` while an
  approved claim exists (`ITEM_HAS_APPROVED_CLAIM`).
- Lock order is always report → item or claim → item. No path locks item → claim,
  so the pair cannot deadlock.

### Error codes

| Code | Raised when |
| --- | --- |
| `REPORT_NOT_FOUND`, `ITEM_NOT_FOUND`, `CLAIM_NOT_FOUND` | id does not exist |
| `REPORT_ALREADY_REVIEWED`, `CLAIM_ALREADY_REVIEWED` | decision already recorded |
| `REPORT_ALREADY_HAS_ITEM` | legacy data already created an item for the report |
| `CLAIM_ALREADY_PENDING` | item already has a pending claim |
| `CLAIM_ALREADY_APPROVED_FOR_ITEM` | item already has an approved claim |
| `ITEM_NOT_CLAIMABLE`, `ITEM_NOT_AVAILABLE` | wrong item status |
| `ITEM_HAS_APPROVED_CLAIM` | attempted revert to `available` |
| `INVALID_CLAIM_DECISION` | decision is not approved/rejected |
| `ADMIN_REQUIRED`, `ADMIN_MISMATCH` | caller is not an admin (42501) |
| `PROFILE_ROLE_ESCALATION` | self-promotion attempt (42501) |

### Auth triggers

- `on_auth_user_created` → `handle_new_user()`: every new Auth user gets a
  `visitor` profile; `full_name` comes from metadata, otherwise the email prefix.
- `profiles_guard_role`: any role change must come from `service_role`,
  `postgres`/`supabase_admin`, or an existing admin.

---

## 8. Security and privacy baseline

> **Phase 8B update (2026-11-20).** The target policy design is specified in
> `docs/phase-8b-security-audit.md` and `docs/phase-8b-access-matrix.md`. The
> access-control subset actually applied is recorded in
> `docs/phase-8b-security-summary.md` and reconstructed by
> `supabase/migrations/20261120120000_phase_8b_security_fixes.sql`. Public
> catalogue access is not enabled yet. The text below records the Phase 8A
> deny-all baseline.

`20261118120300_security_baseline.sql` does two things:

1. `ENABLE ROW LEVEL SECURITY` on all six tables.
2. `REVOKE ALL` on those tables from `anon` and `authenticated`.

Because there are no policies yet, every direct table access is denied. The
`SECURITY DEFINER` RPCs still work (they run as their owner), so the anon flows
remain callable once the app integrates them. Phase 8B adds:

- reference-code counters in the `private` schema, unreachable by API roles;
- an `items` policy that exposes only public columns and public statuses (or,
  preferably, a `public_items` view that omits `storage_location` and reviewer
  fields);
- admin-only policies for reports, claims, activity and storage metadata;
- storage bucket policies (public read for item photos, staff-only for evidence).

Until then, do **not** grant table access to `anon`; that would expose
`description_private`, contacts and evidence.

`generate_tracking_code()` is executable only by `service_role` (and by the
definer-owned RPCs), so visitors cannot mint codes directly.

`create_report()` and `create_claim()` return the full inserted row, because the
submitter just supplied those values. Server code must map that row to a small
public shape (`trackingCode`, `itemName`, `createdAt`) before it reaches the
client. The same rule applies to the `/track` flow: never forward
`description_private`, contacts, evidence or reviewer fields.

---

## 9. Mapping to the current TypeScript types

| App type / field | Database | Notes |
| --- | --- | --- |
| `FoundItemReport.id` | `reports.id` | UUID |
| `.trackingCode` | `reports.tracking_code` | generated |
| `.finderName` | `reports.reporter_name` | |
| `.finderContact` | `reports.reporter_contact` | email or phone |
| `.finderType` | `reports.finder_type` | enum added for parity |
| `.itemName` | `reports.item_name` | |
| `.description` | `reports.description_public` | |
| `.privateDescription` | `reports.description_private` | staff-only |
| `.category` | `reports.category` | |
| `.locationFound` | `reports.found_location` | |
| `.dateFound` | `reports.found_date` | |
| `.photoUrl` | `reports.photo_path` | store the object key, not a URL |
| `.status` | `reports.status` | |
| `.reviewNote` | `reports.review_notes` | |
| `.reviewedBy` (name/email) | `reports.reviewed_by` + join `profiles` | stored as UUID |
| `.reviewedAt` | `reports.reviewed_at` | |
| `.itemId` | `items.report_id` (reverse lookup) | |
| `FoundItem.code` | `items.code` | |
| `.name` / `.description` | `items.name` / `items.description_public` | |
| `.category` / `.locationFound` / `.dateFound` | same-named item columns | |
| `.storageLocation` | `items.storage_location` | never public |
| `.imageUrl` | `items.photo_path` | key or signed URL at read time |
| `.sourceReportId` | `items.report_id` | |
| `.foundBy` | `reports.reporter_name` via `report_id` | no duplicate column |
| `.status` | `items.status` | |
| `OwnershipClaim.trackingCode` | `claims.tracking_code` | |
| `.itemCode`, `.itemName` | join `items` | snapshots become joins |
| `.claimantName` | `claims.claimant_name` | |
| `.email`, `.phone` | `claims.claimant_contact` | see open decision |
| `.proofDescription` | `claims.ownership_evidence` | |
| `.reviewNote` | `claims.review_notes` | |
| `.reviewedBy` / `.reviewedAt` | `claims.reviewed_by` / `reviewed_at` | |
| `AdminActivity.kind` | `activity_logs.entity_type` | |
| `.action` | `activity_logs.action` | |
| `.code` | `details->>'tracking_code'` or `details->>'item_code'` | |
| `.subject` | `details->>'item_name'` | |
| `.actor` | join `profiles.full_name` on `admin_id` | |
| `.note` | `details->>'note'` | |
| `.fromStatus` / `.toStatus` | `details->>'from_status'` / `->>'to_status'` | |

### Fields added beyond the brief (for app parity)

| Table | Addition | Why |
| --- | --- | --- |
| `reports` | `tracking_code`, `finder_type`, `review_notes`, `updated_at` | `/track` lookup, admin report dialog, review notes |
| `items` | `code`, `storage_location`, `updated_at` | catalogue reference, admin storage field |
| `claims` | `tracking_code`, `updated_at` | `/track` lookup, updated timestamps |
| `profiles` | `updated_at` | consistent timestamp maintenance |
| `storage_objects` | `report_id`, `item_id`, `claim_id`, `purpose` | support both photo classes and cleanup |

---

## 10. Open decisions for Phase 8B

1. **Claim contact fields.** The brief specifies a single `claimant_contact`, but
   the current form collects `email`, `phone`, `studentId`, `faculty` and
   `supportingInfo`. Recommended: keep one contact (the email or phone used for
   tracking, same as reports), fold optional supporting context into
   `ownership_evidence`, and drop `studentId`/`faculty` from the claim form — they
   are PII with no MVP use. If the library needs them, add
   `claimant_identifier` and `faculty` in a small follow-up migration instead of
   overloading `claimant_contact`.
2. **One pending claim per item.** Phase 7's mock allowed several pending claims
   for the same item. The database now prohibits that. This is a deliberate
   product change: the first pending claim blocks other visitors until staff
   decide, preventing claim spam. The UI must show a clear "already claimed, under
   review" message.
3. **`activity_action.submitted`.** Reserved so visitor submissions can be
   audited later. Nothing writes it today; the app's feed does not expect it.
4. **Reference-code ceiling.** `YYYY-NNNN` allows 9,999 codes per prefix per year.
   Overflow raises a format check error; this is far beyond expected volume.
5. **`items.foundBy`.** Intentionally derived from the source report. Items
   registered without a report show an empty finder in the admin UI.

---

## 11. Migration files

| File | Contents |
| --- | --- |
| `supabase/migrations/20261118120000_initial_schema.sql` | extensions, `private` schema, code counters + generator, enums, six tables, checks, timestamp triggers |
| `supabase/migrations/20261118120100_indexes.sql` | all indexes, including trigram search and the two claim partial unique indexes |
| `supabase/migrations/20261118120200_functions.sql` | `is_admin`, `assert_admin`, report/claim/item workflows, auth triggers, grants |
| `supabase/migrations/20261118120300_security_baseline.sql` | RLS enablement and privilege revokes (deny by default) |

Every file is wrapped in `BEGIN … COMMIT` and written to be re-runnable:
`IF NOT EXISTS`, guarded `DO` blocks for enums, `CREATE OR REPLACE` for
functions, `DROP TRIGGER IF EXISTS` before creating triggers.

---

## 12. Applying through the Supabase SQL Editor

Migrations are **not** applied automatically. To apply them manually:

1. Open the project at <https://supabase.com/dashboard> → **SQL Editor** →
   **New query**.
2. Paste the entire contents of `20261118120000_initial_schema.sql`, press
   **Run**. Expect `Success. No rows returned`.
3. Repeat for `20261118120100_indexes.sql`, then
   `20261118120200_functions.sql`, then
   `20261118120300_security_baseline.sql`, in that order.
4. If a statement fails, stop. The transaction rolls back only the statements in
   the current file; fix the cause before re-running that file.

The SQL Editor connects as `postgres`, which is required for
`CREATE TRIGGER … ON auth.users` and for the initial admin promotion.

If you later use the Supabase CLI instead, place the same files under
`supabase/migrations/`, run `supabase link`, then `supabase db push`. The files
are already named with migration timestamps so the CLI will order them correctly.

### Advancing code counters after importing seed data

The mock seed uses codes up to `LF-2026-0143`, `RPT-2026-0092`, `CLM-2026-0035`.
If those rows are inserted directly, the counters must be advanced before any
new insert, otherwise generation starts at `-0001` and collides:

```sql
insert into private.code_counters (kind, year, last_value)
values ('LF', 2026, 143), ('RPT', 2026, 92), ('CLM', 2026, 35)
on conflict (kind, year) do update
  set last_value = greatest(code_counters.last_value, excluded.last_value);
```

---

## 13. Validation instructions

Run these in the SQL Editor after all four migrations. Read-only checks first,
then a full workflow, then negative cases, then cleanup.

### 13.1 Schema smoke checks

```sql
-- Expect the six application tables (plus any Supabase defaults).
select table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;

-- Expect 10 enum types: user_role, finder_type, item_category, found_location,
-- report_status, item_status, claim_status, activity_action, activity_entity,
-- storage_purpose.
select t.typname
from pg_type t
join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public' and t.typtype = 'e'
order by t.typname;

-- Expect the named constraints from section 6.
select conrelid::regclass as table_name, conname, contype
from pg_constraint
where connamespace = 'public'::regnamespace
order by 1, 2;

-- Expect both partial unique indexes on claims.
select indexname, indexdef
from pg_indexes
where schemaname = 'public' and tablename = 'claims'
order by indexname;

-- Expect RLS enabled (true) on all six tables.
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('profiles','reports','items','claims','activity_logs','storage_objects')
order by relname;

-- Expect security definer = true for the workflow functions.
select proname, prosecdef
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('create_report','approve_report','reject_report','create_claim',
                  'review_claim','update_item_status','is_admin')
order by proname;
```

### 13.2 Create an admin for the workflow test

Create a user first via **Authentication → Users → Add user**, then promote it:

```sql
select id, email from auth.users;   -- copy the new user id

update public.profiles
set role = 'admin'
where id = '<auth-user-uuid>';
```

The trigger creates the profile row automatically. The promotion works in the
SQL Editor because `auth.role()` is empty there (`postgres` is trusted).

### 13.3 Positive workflow

```sql
-- 1. Report (anonymous path). Copy the returned id and tracking_code.
select public.create_report(
  p_reporter_name       => 'Uji Coba',
  p_reporter_contact    => 'uji@example.com',
  p_item_name           => 'Dompet Uji',
  p_category            => 'tas',
  p_description_public  => 'Dompet kulit coklat dengan resleting.',
  p_description_private => 'Berisi kartu perpustakaan atas nama Uji.',
  p_found_date          => current_date,
  p_found_location      => 'Lobby Utama',
  p_finder_type         => 'mahasiswa'
) as report;

-- 2. Approve it. Copy the returned item id.
select public.approve_report(
  '<report-uuid>', '<admin-uuid>', 'Rak Barang - Meja Layanan Lantai 1', 'Data cocok.'
);

-- 3. Item is available and carries the report's public data.
select id, code, status, name, category, found_location, photo_path
from public.items where report_id = '<report-uuid>';

-- 4. Claim it (anonymous path). Copy the claim id and code.
select public.create_claim(
  '<item-uuid>',
  'Uji Pemilik',
  'pemilik@example.com',
  'Dompet berisi kartu anggota perpustakaan atas nama Uji Pemilik.'
) as claim;

-- 5. Approve the claim; the item must move to ready_for_pickup.
select public.review_claim('<claim-uuid>', 'approved', '<admin-uuid>');

select status from public.items where id = '<item-uuid>';   -- ready_for_pickup
```

Expected audit trail (two rows for the approval):

```sql
select action, entity_type, details
from public.activity_logs
where entity_id in ('<claim-uuid>', '<item-uuid>')
order by created_at;
```

### 13.4 Negative tests

Each block should fail with the noted error.

```sql
-- Second pending claim for the same item.
-- Expected: CLAIM_ALREADY_PENDING
select public.create_claim(
  '<item-uuid>', 'Pemilik Lain', 'lain@example.com',
  'Saya yakin dompet ini milik saya karena ada stiker khusus di dalamnya.'
);

-- Approving the same report twice.
-- Expected: REPORT_ALREADY_REVIEWED
select public.approve_report('<report-uuid>', '<admin-uuid>');

-- Reverting an item that has an approved claim.
-- Expected: ITEM_HAS_APPROVED_CLAIM
select public.update_item_status('<item-uuid>', 'available', '<admin-uuid>');

-- Duplicate catalogue item for one report.
-- Expected: unique violation on items_one_per_report
insert into public.items (report_id, name, category, description_public,
                          found_date, found_location)
values ('<report-uuid>', 'Duplikat', 'tas', 'Percobaan duplikasi item.',
        current_date, 'Lobby Utama');

-- File metadata checks (run one statement per block).
-- Expected: check violation on file_size / content_type / object_key / owner_present.
insert into public.storage_objects (report_id, purpose, bucket_name, object_key,
                                    file_size, content_type)
values ('<report-uuid>', 'report_photo', 'report-images', 'reports/x.jpg', 0, 'image/jpeg');

insert into public.storage_objects (report_id, purpose, bucket_name, object_key,
                                    file_size, content_type)
values ('<report-uuid>', 'report_photo', 'report-images', 'reports/x.gif', 1024, 'image/gif');

insert into public.storage_objects (report_id, purpose, bucket_name, object_key,
                                    file_size, content_type)
values ('<report-uuid>', 'report_photo', 'report-images', '/reports/x.jpg', 1024, 'image/jpeg');

insert into public.storage_objects (purpose, bucket_name, object_key,
                                    file_size, content_type)
values ('report_photo', 'report-images', 'reports/orphan.jpg', 1024, 'image/jpeg');

-- Expected: check violation on storage_objects_photo_is_image.
insert into public.storage_objects (report_id, purpose, bucket_name, object_key,
                                    file_size, content_type)
values ('<report-uuid>', 'item_photo', 'item-images', 'items/x.pdf', 1024,
        'application/pdf');
```

Privacy check — anonymous clients must not reach the tables:

```sql
begin;
set local role anon;
select count(*) from public.items;                -- permission denied
select description_private from public.reports;   -- permission denied
rollback;
```

### 13.5 Cleanup of the test data

```sql
delete from public.activity_logs
where entity_id in ('<claim-uuid>', '<item-uuid>', '<report-uuid>');

delete from public.claims  where id = '<claim-uuid>';
delete from public.items   where id = '<item-uuid>';
delete from public.reports where id = '<report-uuid>';
```

`storage_objects` rows cascade with their owner. The code counters keep their
current value; gaps in reference codes are harmless.

---

## 14. Known limitations

- The SQL has **not been executed** against a live Supabase instance; only static
  review was possible in this environment.
- RLS policies, public views and storage bucket policies are deferred to Phase 8B.
  Until they exist, the app cannot read tables directly (by design).
- There is no rate limit or CAPTCHA on `create_report`/`create_claim`. Add both at
  the edge (server action / API route) before production.
- `reports` stores the finder contact for tracking. Access to it must be staff-only;
  Phase 8B must not include it in any public select.
- Claim form fields `studentId`, `faculty`, `supportingInfo` have no columns yet
  (see §10).
- Seed import must advance `private.code_counters` manually (§12).
