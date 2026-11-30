# Supabase Storage — Lost & Found Perpustakaan Pusat UGM

Status: **Phase 10A implemented against the live buckets.**
Date: 2026-11-22

Companion documents:

- `docs/admin-auth.md` — admin session and role verification
- `docs/database-design.md` — `storage_objects` schema and constraints
- `docs/proposed/20261121120000_phase_10a_service_role_grants.sql` — **not applied**
- `docs/proposed/20261121120100_phase_10a_storage_policy_alignment.sql` — **not applied**
- `supabase/migrations/20261123120000_phase_11b_report_photo_metadata_grants.sql` — **not applied**
- `supabase/migrations/20261128120000_phase_12f_item_photo_publication.sql` — **not applied** (optional `set_item_photo_path` RPC)

---

## 1. Live buckets (inspected, not changed)

| Bucket | Visibility | Contents | Upload path | Read path |
| --- | --- | --- | --- | --- |
| `item-images` | **public** | approved catalogue item photos only | server-only secret key | `/api/media/items/[itemId]` → public bucket URL |
| `report-images` | **private** | unapproved report/submission photos | server-only secret key | admin-only signed URL (no public route) |
| `claim-evidence` | **private** | ownership evidence (JPG, PNG, WebP, PDF) | server-only secret key | admin-only signed URL at `/api/admin/claims/[claimId]/evidence` |

The buckets were listed with the Storage Admin API. `item-images` is public;
the other two are private. No bucket was created, deleted, or reconfigured by
this phase.

**Never put a report photo in `item-images`.** The two photo purposes use
different buckets precisely so an unapproved submission cannot be fetched from
the public catalogue URL space. Approval copies an approved report photo into
`item-images` under `items/<itemId>.<ext>`; the private original is kept. The
public media route also signs a private report photo as a legacy fallback when
the server role can read the item row.

---

## 2. Clients and secret handling

- `src/services/storage/server.ts` — imports `server-only`, reads
  `SUPABASE_SECRET_KEY` (legacy fallback `SUPABASE_SERVICE_ROLE_KEY`), returns a
  cached service instance. The key is never placed in a response.
- `src/services/storage/supabase-client.ts` — small Storage/PostgREST client
  that sends the secret only from server code.
- Browser code never imports either module. The public media route redirects to
  a public bucket URL or a short-lived signed URL; it never returns the key.
- `SUPABASE_SECRET_KEY` must never be prefixed with `NEXT_PUBLIC_`.

### Storage RLS position

RLS remains enabled on `storage.objects`; nothing in this phase disables,
bypasses, or weakens it.

- Anonymous uploads are rejected by Storage RLS (verified live: HTTP 400 for all
  three buckets).
- Uploads that must happen for anonymous visitors (report photos, claim
  evidence) run in a server-only process with the secret key. The key is never
  sent to the browser. This is the same trusted-server pattern used by the
  Storage documentation; the alternative (signed upload URLs) still requires a
  server-side authorization decision first.
- Private reads add an application-level admin check
  (`getAdminActorId()` → `profiles.role = 'admin'`) before any signing call.
- `docs/proposed/20261121120100_phase_10a_storage_policy_alignment.sql` adds
  matching admin SELECT policies for `report-images` and `claim-evidence` as
  defense in depth. It is **not applied**.

The applied Phase 8B policy `admin_read_report_photos` targets a nonexistent
`report-photos` bucket. It is inert. Do not edit the applied migration; use the
proposal above after approval.

---

## 3. Validation

Implementation: `src/services/storage/file-validation.ts`. Validation uses the
actual bytes, not the browser MIME type or filename.

| Purpose | Bucket | Allowed real types | Hard cap |
| --- | --- | --- | --- |
| `report_photo` | `report-images` | JPEG, PNG, WebP | 5 MiB |
| `item_photo` | `item-images` | JPEG, PNG, WebP | 5 MiB |
| `claim_evidence` | `claim-evidence` | JPEG, PNG, WebP, PDF | 5 MiB |

Checks before any network call:

1. non-empty body;
2. byte length within the purpose limit;
3. magic-byte detection (JPEG `FF D8 FF`, PNG signature, `RIFF....WEBP`,
   `%PDF-`);
4. detected type allowed for the purpose (PDF rejected for photos);
5. declared MIME type, when present, equals the detected type (a PNG renamed or
   declared as JPEG is rejected);
6. SHA-256 checksum for `public.storage_objects.checksum`.

The public report and claim forms enforce the same **5 MiB** limit
(`src/lib/validation.ts` + `photo-field.tsx`). The storage service allows 5 MiB
so the limit matches the database ceiling. `next.config.ts` sets a `6mb` Server
Actions body limit so a multipart request at the ceiling still fits after
framing overhead. Raise the form limit, the storage limit, and the body limit
together.

---

## 4. Object keys and duplicates

Keys are bucket-relative, UUID-based, and ignore the original filename:

```
reports/<uuid>.jpg|png|webp      -> report-images
items/<uuid>.jpg|png|webp        -> item-images
claims/<uuid>.jpg|png|webp|pdf   -> claim-evidence
```

- `crypto.randomUUID()` makes collisions impractical, so two uploads of
  `photo.jpg` never overwrite each other.
- `x-upsert: false` makes a duplicate key a hard failure instead of a silent
  overwrite.
- The original filename is never used, so `../`, separators, Unicode tricks,
  and unsafe characters cannot reach the object path.
- `isManagedObjectKey()` accepts only the shape above, so reconciliation never
  deletes unrelated objects.

---

## 5. Metadata (`public.storage_objects`)

The table was inspected; it is the application registry, not Supabase's internal
`storage.objects`. Its constraints support exactly the data recorded here:

| Column | Value written |
| --- | --- |
| `report_id` / `item_id` / `claim_id` | the owner for the purpose |
| `purpose` | `report_photo`, `item_photo`, or `claim_evidence` |
| `provider` | `supabase` |
| `bucket_name` | `report-images`, `item-images`, or `claim-evidence` |
| `object_key` | UUID key above |
| `file_size` | actual byte length (`> 0`, `<= 5 MiB`) |
| `content_type` | detected type (allowed list) |
| `checksum` | lowercase SHA-256 hex |

No duplicate file data is stored: the object body stays in Storage, and the row
stores only ownership, location, size, type, and integrity. A unique
`(bucket_name, object_key)` constraint backs the filename guarantee.

The database remains the final validator: owner presence, purpose/owner match,
the 5 MiB ceiling, allowed content types, and a relative path without `..`.

### Live blocker: service_role grants

The metadata step currently fails on the live project with:

```
42501 permission denied for table storage_objects
hint: GRANT SELECT ON public.storage_objects TO service_role
```

The Phase 8B revokes removed table privileges from `service_role` as well. The
same applies to `profiles` (admin re-check) and `items` (public status check).
Storage object upload/download/signing works; only the PostgREST metadata and
authorization reads/writes are blocked.

The exact, minimal fix is preserved at
`docs/proposed/20261121120000_phase_10a_service_role_grants.sql` and is **not
applied**. Until an authorized migration grants those privileges, the service
correctly compensates: the uploaded object is deleted, `METADATA_FAILED` is
returned, and no metadata row is written.

---

## 6. Upload and failure handling

Implementation: `src/services/storage/storage-service.ts`.

```
validate bytes
  -> upload to the purpose-specific bucket (server-only key)
  -> insert public.storage_objects row
  -> return { metadata, objectKey, bucketName }
```

- **Validation failure**: no network call, no object, no metadata.
- **Upload failure**: no metadata row.
- **Metadata failure**: delete the just-uploaded object (compensation). If that
  delete also fails, log the bucket/key as an orphan and return
  `METADATA_FAILED`; reconciliation removes it later.
- **Duplicate key**: Storage rejects the upload; no metadata row.
- The response never includes the secret key or a signed URL.

`deleteStoredObject()` deletes the object first, then the metadata row.

---

## 7. Read paths

### Public item images — `GET /api/media/items/[itemId]`

1. Reads the item's public `status` through the anonymous client. The live
   server role has no SELECT grant on `public.items`.
2. Returns `404` unless `status` is `available` or `ready_for_pickup`.
3. Resolves the published copy in `item-images`:
   - `storage_objects` metadata when the grants are applied; otherwise
   - the deterministic `items/<itemId>.jpg|png|webp` key, checked with a public
     HEAD request.
4. Redirects to the stable public URL (no signature, no expiry).
5. If no published copy exists, tries the legacy server-role path: reads
   `items.photo_path` and signs the private report photo for 300 seconds. This
   fallback is inert on the live project until the Phase 10A grants are applied.
6. Otherwise returns `404`; the catalogue card falls back to its category
   placeholder.

The route does not reveal whether the item exists, whether it has a photo, or
whether storage is configured. Redirects are `no-store` so a status change is
seen immediately. A public bucket URL itself cannot be revoked, which is why
only approved catalogue photos may be stored there.

### Approval publication

`reviewAdminReport()` runs `approve_report`, reads `reports.photo_path` with the
admin session, copies the object into `item-images` under
`items/<itemId>.<ext>`, and verifies the public copy before returning. The
source report photo is never deleted. `items.photo_path` is updated through the
optional `set_item_photo_path` RPC when it is available; the public route does
not depend on that write.

### Admin claim evidence — `GET /api/admin/claims/[claimId]/evidence`

1. `getAdminActorId()` verifies the Supabase session and `profiles.role`.
2. `401` without a verified admin session.
3. The storage service re-checks the role, finds the `claim_evidence` row, and
   signs it for 60 seconds.
4. Redirects with `no-store`, `Referrer-Policy: no-referrer`, and `noindex`.

Claim evidence has no public route and no public bucket URL. Report photos have
no route at all yet; `createReportPhotoUrl()` is ready for an admin review page
and always requires a verified admin actor.

---

## 8. Reconciliation

`reconcile({ bucket, prefix, apply })` compares `public.storage_objects` with the
bucket listing:

- `missingObjects`: metadata rows whose object is gone.
- `orphanObjects`: managed objects with no metadata row.
- Dry run by default; nothing is deleted unless `apply: true`.
- Only keys matching the UUID pattern under `reports/`, `items/`, or `claims/`
  are considered.
- `reconcileAll()` checks `report-images/reports/`, `item-images/items/`, and
  `claim-evidence/claims/`.

Run a dry run first, then apply after review. Reconciliation is not exposed as a
public route.

---

## 9. Verification

### Unit tests

```bash
npm run test:storage
```

Covers magic-byte detection, MIME spoofing, the 5 MiB ceiling, PDF/photo
separation, UUID keys, metadata writes and compensation, private-evidence
authorization, public item images, signed fallback expiry, and reconciliation.

### Live Storage diagnostic

```bash
npm run check:storage
```

The script (`scripts/check-storage.ts`) creates three disposable objects under
`diagnostics/`, checks them, and deletes them in a `finally` block. It does not
touch application tables and never prints a key or signed URL. Result on
2026-11-22:

| Check | Result |
| --- | --- |
| three expected buckets exist with the right visibility | pass |
| anonymous upload rejected (`item-images`, `report-images`, `claim-evidence`) | pass (HTTP 400) |
| server-only upload succeeds in all three buckets | pass (HTTP 200) |
| public read allowed for `item-images` | pass (HTTP 200) |
| public read denied for both private buckets | pass (HTTP 400) |
| unauthenticated private read denied | pass (HTTP 400) |
| anonymous signing rejected for both private buckets | pass (HTTP 400) |
| signed private read works for both private buckets | pass (HTTP 200) |
| cleanup | pass (3 objects deleted) |

23/23 checks passed.

**Phase 11B submission flows (live, 2026-11-24/25):** a report with a 70-byte
PNG and a claim with a 70-byte PNG each produced an object under
`report-images/reports/` and `claim-evidence/claims/`. Both RPCs returned the
committed row (`RPT-2026-0004`, `CLM-2026-0001`), and the success screens only
appeared after that row came back. Metadata insertion still failed with
`METADATA_FAILED` (HTTP 403) because the `service_role` grants are not applied;
each flow logs the failure and keeps the committed submission, and a failed
(duplicate) claim submission removed its uploaded evidence. Admin evidence
signing through a real admin session remains not live-tested (missing admin
credential documented in `docs/admin-auth.md`).

### Commands

```bash
npm run lint
npx tsc --noEmit
npm run build
```

---

## 10. Operational rules

- Never expose `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` to the
  client or prefix them with `NEXT_PUBLIC_`.
- Never put a report photo in `item-images`; only approved catalogue photos
  belong in the public bucket.
- Publish by copying, never moving: the private report photo is the audit
  original and must survive a failed publication.
- Publish item photos under the deterministic `items/<itemId>.<ext>` key so the
  media route can resolve them without a `service_role` table grant.
- Never add an `anon` upload/read policy on `report-images` or
  `claim-evidence`.
- Never store signed URLs in the database; store the key and sign at read time.
- Keep the 5 MiB storage ceiling in the app and the bucket configuration.
- Keep the public report form's 2 MiB UX rule unless the Server Actions body
  limit is raised at the same time.
- Run reconciliation as a dry run before applying it.
