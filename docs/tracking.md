# Visitor tracking (`/track`)

Visitors track a found-item report (`RPT-YYYY-NNNN`) or an ownership claim
(`CLM-YYYY-NNNN`) with the tracking code **and** the contact used at submission.

## Flow

1. `src/actions/track.ts` trims the inputs and normalises them:
   - code: `trim` + uppercase (`normalizeTrackingCode`);
   - email: `trim` + lowercase (`normalizeContact`);
   - phone: `trim`; matching removes punctuation and folds `+62`/`62` to a
     leading `0` (`normalizePhone`), so `0812-3456-7890` and
     `+62 812 3456 7890` are the same number.
2. A best-effort in-memory limiter (`src/lib/rate-limit.ts`) allows 10 attempts
   per minute per IP.
3. `lookupTrackedApplication()` (`src/services/supabase/public-tracking.ts`)
   calls the anonymous-safe `public.track_submission(p_code, p_contact)` RPC.
4. `src/lib/tracking.ts` maps the single returned row to `TrackedApplication`
   and builds the applicant-facing status copy.
5. `src/components/forms/track-form.tsx` renders the code, item name, submitted
   date, status, staff note, and pickup progress for an approved claim.

A wrong code, a wrong contact, and an unknown record all produce the same
`null` result. The page never reveals whether a code exists.

## RPC contract

`supabase/migrations/20261128130000_phase_12g_tracking_lookup.sql` creates:

| Column | Meaning |
| --- | --- |
| `tracking_code` | `RPT-...` or `CLM-...` |
| `kind` | `report` or `claim` |
| `status` | report/claim status |
| `item_name` | submitted item name (report) or catalogue item name (claim) |
| `item_code` | `LF-...` once the report is approved, or the claimed item |
| `submitted_at` | `created_at` of the application |
| `can_collect` | claim approved **and** item `ready_for_pickup` |
| `review_note` | staff note for the applicant; `null` while pending |
| `item_status` | item lifecycle, used for pickup progress |

The function is `SECURITY DEFINER`, `STABLE`, and only granted to
`anon`, `authenticated`, and `service_role`. It never exposes contacts, private
descriptions, evidence, or admin identities. Claims store the email as
`claimant_contact`, so a claim is tracked with that email (the phone stays
inside the private evidence text).

## Status

Applied to the live cloud project `nluxeysnaiwhuakejyvw` on 2026-11-29 with the
Supabase Management API, then the PostgREST schema cache was reloaded
(`notify pgrst, 'reload schema'`). The function is present with the signature
above and `EXECUTE` granted to `anon`, `authenticated`, `service_role`, and
`postgres`.

Live verification against the real rows passed for all 8 reports and all 5
claims, including:

- lowercase codes and mixed-case emails;
- approved claims with `ready_for_pickup` and `picked_up` items;
- rejected and pending applications;
- wrong contacts returning no row;
- anonymous `SELECT` on `reports`, `claims`, and `items` still returning `42501`.

The earlier `PGRST202` response was the original cause of the
“Layanan pelacakan belum tersedia di database” message.

## Tests

```bash
npm run test:tracking
npm run lint
npx tsc --noEmit
npm run build
```

After a schema change, verify the live RPC with a real pair:

```bash
npm run check:tracking -- RPT-2026-0003 nama@mail.ugm.ac.id
npm run check:tracking -- CLM-2026-0002 nama@mail.ugm.ac.id
```

The script prints only the tracking result (never the contact or any key) and
exits non-zero when the pair does not match or the RPC is missing.
