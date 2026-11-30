# Supabase Connection — Lost & Found Perpustakaan Pusat UGM

Status: **Phase 11A connection setup complete. No business feature was migrated.**
Date: 2026-11-20

The app still runs on its in-memory service layer. This phase adds the Supabase
clients, cookie/session plumbing, environment documentation, and a read-only
connectivity check. Authentication, service adapters, and public catalogue access
remain later phases.

---

## 1. Environment variables

Copy `.env.example` to `.env.local` (or configure the deployment environment):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

| Variable | Visible to browser | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Project REST/Auth/Storage endpoint |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Anonymous/publishable key; every query is still subject to RLS |
| `SUPABASE_SECRET_KEY` | **no** | Server-only privileged key; bypasses RLS |

Rules:

- Never prefix `SUPABASE_SECRET_KEY` with `NEXT_PUBLIC_`.
- Never import `src/lib/supabase/admin.ts` or `src/services/storage/server.ts`
  into a Client Component. Both import `server-only`, so the build fails if that
  boundary is crossed.
- Never return the secret key, a full connection string, a JWT, or a cookie from
  a route.
- `.env*` files are ignored by git except `.env.example`.

Legacy fallback: `SUPABASE_SERVICE_ROLE_KEY` is accepted by the server-only
admin/storage modules when `SUPABASE_SECRET_KEY` is absent. Prefer the secret
key. The client configuration always uses the two `NEXT_PUBLIC_SUPABASE_*`
variables above.

---

## 2. Client map

| Module | Runtime | Key | Session | Use |
| --- | --- | --- | --- | --- |
| `src/lib/supabase/client.ts` | browser | publishable | cookie-backed, managed by `@supabase/ssr` | Client Components only |
| `src/lib/supabase/server.ts` | server | publishable | request cookies via `cookies()` | Server Components, Server Actions, Route Handlers |
| `src/lib/supabase/admin.ts` | server only | secret | none | trusted server jobs, admin-guarded operations |
| `src/lib/supabase/proxy.ts` | server (Proxy) | publishable | refreshes cookies | called by `src/proxy.ts` |
| `src/lib/supabase/config.ts` | both | publishable | — | environment validation |
| `src/lib/supabase/errors.ts` | both | — | — | safe error mapping/logging |

The normal server client is created per request. Do not cache it in a module
variable: doing so would leak one visitor's session into another request.

The privileged client is cached only inside the server-only module and never
leaves the server process.

---

## 3. Cookie and session handling

Next.js 16 renamed Middleware to **Proxy** and runs it on the Node.js runtime.
The project therefore uses `src/proxy.ts`, not `middleware.ts`.

Request flow:

1. `src/proxy.ts` matches navigation and API requests (except static assets,
   generated metadata, and the public media redirect).
2. `updateSupabaseSession()` creates a server client from the incoming cookies.
3. It calls `supabase.auth.getClaims()`. If an access token is near expiry, the
   client refreshes it and `setAll` writes the new cookies to the response.
4. The updated request cookies are forwarded to Server Components and Route
   Handlers.
5. `Cache-Control: private, no-cache, no-store` headers supplied by
   `@supabase/ssr` are copied onto the response so a CDN cannot cache one user's
   session.
6. If Supabase is not configured, the proxy passes the request through
   unchanged, so the mock/demo app still works.

`createSupabaseServerClient()` uses `await cookies()` (async in Next.js 16). In a
Server Component, cookie writes are not allowed; `setAll` catches that case and
relies on the proxy for refresh. Server Actions and Route Handlers can write
cookies normally.

The proxy only refreshes sessions. It is **not** an authorization boundary:
pages and Server Actions must re-check the user next to the data they read.

---

## 4. RLS and the connection check

`GET /api/health/supabase` and `npm run check:supabase` both use the normal
publishable-key client, never the secret key. The query reads only
catalogue-safe columns from `public.items`:

```text
id, code, name, category, status, found_date, found_location
```

It filters to public statuses (`available`, `ready_for_pickup`) and limits the
sample to five rows. It does not read reports, claims, contacts, private
descriptions, or storage metadata.

Current live result (2026-11-22):

```json
{
  "ok": true,
  "status": "connected",
  "auth": { "mode": "anonymous" },
  "items": {
    "reachable": true,
    "readable": true,
    "rowCount": 0,
    "sample": []
  }
}
```

The live project grants `anon` column-level `SELECT` only on the seven
catalogue-safe columns above. Reading any other `public.items` column (for
example `description_public`, `photo_path`, `storage_location`, or `report_id`)
returns `42501` for the whole query. That is why the catalogue service selects
that exact list and nothing else.

Do not "fix" a denied read by using the service key in this check or by granting
`anon` on the base table. A catalogue-safe view/RPC remains an optional
hardening step; if one is added, point both the check and the catalogue service
at it.

> The Phase 8B migration in `supabase/migrations/` still revokes `anon` on
> `public.items`. The column-level grant exists in the live project but is not
> captured in a migration yet. Reconcile that in a future approved migration so
> a fresh environment behaves like production. This phase did not modify any
> migration or grant.

### Response fields

| Field | Meaning |
| --- | --- |
| `ok` | The database was reachable |
| `status` | `connected`, `unreachable`, `not_configured`, or `error` |
| `projectHost` | Hostname only; never the key or full URL with credentials |
| `auth.mode` | `authenticated` when the request has a valid session, otherwise `anonymous` |
| `database.latencyMs` | Round-trip time for the check |
| `items.reachable` | PostgREST answered |
| `items.readable` | RLS/grants allowed the read |
| `items.reason` | `permission_denied` (42501) or another mapped error |
| `items.sample` | Up to five rows of catalogue-safe columns |
| `error` | Safe `{ code, message }` when configuration or the connection fails |

All responses use `Cache-Control: no-store` and `X-Robots-Tag: noindex`.

---

## 5. Verification

### 5.1 Environment loaded

```bash
npm run check:supabase
```

Expected on the current database: exit code `0`, `status: "connected"`, and
`items.reason: "permission_denied"`. A missing variable exits with code `1` and a
safe message; no key is printed.

### 5.2 Running app

```bash
npm run dev
curl http://localhost:3000/api/health/supabase
```

Or in production mode:

```bash
npm run build
npm run start
curl http://localhost:3000/api/health/supabase
```

### 5.3 Secret boundary

After `npm run build`, the server-only key must not be present in the client
bundle. Search `.next/static` for the value of `SUPABASE_SECRET_KEY` and for the
variable name; both should return nothing. The publishable key may appear only
if a Client Component imports the browser client.

In this phase no page imports the browser client yet, so the publishable key is
not present in the client bundle. That will change when the first interactive
Supabase feature uses `createBrowserSupabaseClient()`; that is expected.

### 5.4 Regression checks

```bash
npm run typecheck
npm run lint
npm run test:storage
```

---

## 6. Error handling

`toSafeSupabaseError()` maps known PostgREST/SQLSTATE codes to stable messages:

| Code | Meaning |
| --- | --- |
| `42501` | RLS or missing table grant |
| `42P01` | Table missing (migration not applied) |
| `42703` | Column missing (schema drift) |
| `23505` | Unique constraint violation |
| `PGRST301` | Invalid/expired session or API key |
| `PGRST116` | No row found |

Unknown errors become a generic "connection failed" message. The raw error is
only logged server-side through `logSupabaseError()`, which logs `code`,
`message`, and `hint` fields and never headers, tokens, or environment values.

---

## 7. Files added or changed in Phase 11A

Added:

- `src/lib/supabase/config.ts`
- `src/lib/supabase/errors.ts`
- `src/lib/supabase/client.ts`
- `src/lib/supabase/server.ts`
- `src/lib/supabase/admin.ts`
- `src/lib/supabase/proxy.ts`
- `src/lib/supabase/connection.ts`
- `src/proxy.ts`
- `src/app/api/health/supabase/route.ts`
- `scripts/check-supabase.ts`
- `docs/supabase-connection.md`

Changed:

- `package.json` — added `check:supabase`
- `.env.example` — documented the three connection variables
- `src/services/storage/server.ts` — reuses the shared Supabase config and
  secret-key reader instead of duplicating environment parsing
- `README.md` — setup and verification notes

Not changed:

- No database schema, migration, bucket, policy, or grant.
- No page UI or design token.
- No business service adapter at the time of this phase. Phase 11A later added
  the read-only public catalogue adapter (`src/services/supabase/public-catalog.ts`);
  reports, claims, activities, and admin item actions remain mock.
- `src/lib/auth/admin-session.ts` still returns `null` until a real admin login
  (Phase 11B/8C) is wired. Do not weaken it to make the demo admin panel read
  private data.

---

## 8. Next steps (not part of this phase)

1. Implement Supabase Auth sign-in/sign-out and replace the demo admin login.
2. Add Supabase implementations of `ItemService`, `ReportService`,
   `ClaimService`, and `ActivityService`.
3. Capture the live `anon` column-level grant in an approved migration, or
   replace it with a catalogue-safe view/RPC.
4. Wire storage uploads after real report/item/claim rows exist (`docs/storage.md`).
5. Replace the mock report/claim/tracking/admin services with Supabase adapters;
   the public catalogue read path is already connected.
