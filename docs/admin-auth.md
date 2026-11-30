# Admin Authentication & Authorization — Lost & Found Perpustakaan Pusat UGM

Status: **Phase 9B complete.** The admin portal now uses real Supabase Auth
sessions, and every admin request is authorized on the server against
`public.profiles.role = 'admin'`.

Date: 2026-11-21

Companion documents:

- `docs/supabase-connection.md` — clients, environment, cookie plumbing
- `docs/phase-8b-security-summary.md` — RLS policies and table grants
- `docs/storage.md` — private buckets and the signed-URL flow

---

## 1. Identity model

There is no `admin_users` table in the applied schema. The single source of
truth is:

```text
auth.users.id  =  public.profiles.id
public.profiles.role ∈ ('visitor', 'staff', 'admin')
```

- `public.profiles` is created per Auth user by the `on_auth_user_created`
  trigger, which sets `role = 'visitor'` by default.
- Only `role = 'admin'` grants the portal. `staff` and `visitor` are rejected.
- The role is never sent by the browser. It is read from the database on the
  server, next to the data being protected.
- `private.guard_profile_role()` rejects role changes from `anon` or
  `authenticated` unless the caller is already an admin. `authenticated` has no
  `UPDATE` grant on `profiles` at all, so users cannot change their own role.

Authoritative helper: `src/lib/auth/admin-session.ts`

```ts
getAdminProfile(): Promise<AdminProfile | null>   // cached per request
requireAdminProfile(): Promise<AdminProfile>      // redirects to /admin/login
getAdminActorId(): Promise<string | null>          // for Route Handlers
```

`getAdminProfile()` calls `supabase.auth.getUser()` (token validated by the Auth
server, not just decoded from the cookie), then reads the caller's own
`profiles` row through `profiles_select_own_or_admin`, then requires
`role === 'admin'`. Any error, missing row, or different role returns `null`
(fail closed).

---

## 2. Request flow

```text
Browser request for /admin/*
        │
        ▼
src/proxy.ts  (Next.js 16 Proxy; formerly middleware)
  • refreshes Supabase auth cookies via @supabase/ssr
  • requireAdmin: getUser() + profiles.role check
  • unauthenticated / non-admin / role-read error → 307 /admin/login
  • Cache-Control: private, no-store; X-Robots-Tag: noindex
        │
        ▼
src/app/admin/(panel)/layout.tsx
  • Suspense-wrapped getAdminProfile()
  • no profile → redirect("/admin/login")
        │
        ▼
each admin page (dashboard, reports, claims, items, activity)
  • await requireAdminProfile() before rendering
        │
        ▼
src/actions/admin.ts  (every Server Action)
  • requireAdmin() before any mutation
```

Three independent layers, because each covers a different failure mode:

1. **Proxy** stops anonymous requests before any protected markup is produced.
   Without it, the Suspense fallback can stream a `200` response whose content
   is only replaced later by a client-side meta refresh.
2. **Layout + page guards** protect against proxy misconfiguration and direct
   Server Component execution.
3. **Server Action guards** protect the mutations, which are callable endpoints
   independent of the UI that rendered the form.

The Proxy is defense in depth, never the only check. Route Handlers verify
again inside the handler (`/api/admin/claims/[claimId]/evidence` uses
`getAdminActorId()` and returns `401`).

Admin pages are excluded from caching by the Proxy and are marked `noindex`.

---

## 3. Login

| Piece | Location |
| --- | --- |
| Page | `src/app/admin/login/page.tsx` |
| Form (Client Component) | `src/components/admin/login-form.tsx` |
| Server Action | `loginAction` in `src/actions/auth.ts` |

Flow:

1. The form is a normal `<form action={formAction}>` driven by React 19
   `useActionState`. JavaScript is not required for the credential check.
2. `loginAction` validates email and password server-side, then calls
   `supabase.auth.signInWithPassword({ email, password })`.
3. On success it reads `profiles.role` for `data.user.id` using the same
   request-scoped server client.
4. `role === 'admin'` → `redirect("/admin/dashboard")`.
5. `role !== 'admin'` → `supabase.auth.signOut()` immediately, then return
   `"Akun ini tidak memiliki akses ke portal admin."` so no non-admin session
   survives the attempt.
6. Wrong password or unknown email → `"Email atau kata sandi tidak cocok."`
   (deliberately generic; it does not reveal whether the account exists).

UI behavior:

- Email and password fields, show/hide password toggle.
- Submit button shows a spinner and is disabled while `pending`.
- Field errors focus the offending input; form errors are announced through an
  `aria-live` region.
- No demo credentials, no auto-fill, no public registration link.

Password minimum length is validated at 6 characters for faster feedback only;
the real policy is Supabase Auth's. Do not use this check as a security control.

---

## 4. Logout

`logoutAction` in `src/actions/auth.ts`:

1. `supabase.auth.signOut()` — revokes the refresh token and clears the auth
   cookies through the `@supabase/ssr` adapter.
2. `redirect("/admin/login?status=logout")`.

The login page reads `status=logout` and shows a confirmation notice. Logout is
invoked from `src/components/layout/admin-topbar.tsx`,
`src/components/admin/logout-button.tsx` (`LogoutButton`, `LogoutNavItem`) with
`useTransition`, so the control shows a pending state until the redirect lands.

Because the session is refreshed in `src/proxy.ts` on every request, a stale
cookie cannot re-open the panel: `getUser()` rejects a revoked token and the
guard redirects.

---

## 5. Creating the first admin

Public sign-up is disabled. Accounts are created by an administrator, and the
role is promoted out-of-band. The Supabase secret key cannot do this: after the
Phase 8B grant revokes, `service_role` has no `INSERT`/`UPDATE` on
`public.profiles`, and PostgREST returns `42501`. Use the **SQL Editor**
(which runs as `postgres`) or a direct database connection.

```sql
-- 1. Create the Auth user (Dashboard → Authentication → Users → Add user,
--    or the Admin API with the secret key), then confirm the email.

-- 2. Promote the matching profile. The trigger lets postgres/service_role
--    through, so this succeeds in the SQL Editor.
update public.profiles
set role = 'admin'
where id = (
  select id from auth.users where email = 'petugas@ugm.ac.id'
);

-- 3. Verify.
select p.id, p.full_name, p.role, u.email
from public.profiles p
join auth.users u on u.id = p.id
where u.email = 'petugas@ugm.ac.id';
```

Do not promote inside the application, and do not add a route that changes
roles. If the profile row is missing, the signup trigger did not run; create the
user through the Auth Admin API so the trigger fires, rather than inserting into
`profiles` by hand.

Demoting an admin is the same `update` with `role = 'visitor'`. It takes effect
on the next request because authorization is never cached beyond one request.

---

## 6. Secrets and boundaries

- `SUPABASE_SECRET_KEY` stays server-only. It is not used for login, logout, or
  any admin read; those use the caller's session and RLS.
- No service role in browser code. `src/lib/supabase/admin.ts` and
  `src/services/storage/server.ts` import `server-only`.
- The browser never sends a role, an actor id, or a reviewer id. Server Actions
  and the evidence route derive the actor from the verified session.
- No public admin registration exists, and `profiles.role` cannot be changed
  from the UI.

---

## 7. Verification performed (2026-11-21)

| Scenario | Expected | Result |
| --- | --- | --- |
| `GET /admin/dashboard` with no session | redirect to `/admin/login`, no dashboard data | `307` → `/admin/login`; no `LF-2026` data in body |
| `GET /admin/{reports,claims,items,activity}` with no session | redirect | `307` → `/admin/login` for all |
| `GET /admin/login` | public, `200`, `noindex` | `200` |
| Valid credentials, wrong password | generic credential error, stay on login | pass |
| Valid non-admin credentials | rejection message, session signed out | pass (temporary `visitor` user, deleted afterwards) |
| `GET /admin/dashboard` after rejected non-admin login | redirect to login | pass |
| `GET /api/admin/claims/<id>/evidence` with no session | `401` | `401` |
| `npm run typecheck` / `npm run lint` / `npm run build` | clean | pass |

A successful **admin** login was not exercised live: the only existing Auth user
(`ajengtyasr@gmail.com`) has no known password and could only be promoted or
reset through the SQL Editor / Supabase Dashboard, which this task does not
perform. The code path is covered by the non-admin test up to the role check;
after promotion, repeat the flow in section 7 to confirm the dashboard opens.

---

## 8. Known gaps

- The evidence route authorizes correctly, but it still needs a real
  `claims` row plus a stored object before it can return a signed URL; the mock
  services do not create Postgres owner rows.
- Admin pages still read the in-memory mock services. RLS protects the database,
  not the mock store; migrating the adapters is a later phase.
- No MFA and no password-reset UI yet. Use the Supabase Dashboard until those
  are designed.
- Rate limiting on login is delegated to Supabase Auth. Add edge throttling if
  credential stuffing becomes a concern.
