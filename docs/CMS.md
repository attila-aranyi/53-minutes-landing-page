# Landing page CMS and booking form

Prepared, not switched on. Nothing here is deployed, no accounts or projects were created, and nothing costs money.

## What it is

| Part | Choice | Cost |
|---|---|---|
| Content editing | Sanity Studio (hosted free at `<name>.sanity.studio`) | Free plan: up to 20 seats, 2 public datasets ([pricing](https://www.sanity.io/pricing)) |
| Page | The v7 page, unchanged, with every text marked `data-cms="…"`. `scripts/build.mjs` fills in the published copy at build time | Vercel Hobby, as today |
| Booking form | New form in the closing section. All "Book the two-day visit" buttons now scroll to it | — |
| Form handler | `api/book.mjs` (Vercel function) | Vercel Hobby |
| Email | Resend HTTP API | Free plan: 3,000/month, 100/day ([pricing](https://resend.com/pricing)) |

Why Sanity: free for two editors, a connector already exists, it is hosted (no server for us), and the Studio is a normal web login, so neither editor needs GitHub access to the private Process Studio repository. Git-based CMSs (Decap, Tina's Git mode) would need exactly that.

## The two editor accounts

Editors are members of the Sanity project, each with their own Sanity login (Google, GitHub or email).

- On the free plan the only roles are Administrator and Viewer, so both editors are Administrators. Editor-only roles need the Growth plan ($15/seat/month). With two trusted partners this is fine.
- Invite: sanity.io/manage → project → Members → Invite.

## Booking notifications (configurable, no address hard-coded)

In the Studio: **Booking notifications**.

- Send email notifications: on/off
- Send to: a list of addresses (up to 10). Empty by default.
- Email subject prefix
- Reply goes straight to the visitor (sets Reply-To)
- Also keep each request under **Booking requests** (with a status: New, Contacted, Visit booked, Closed, plus internal notes)

Order of precedence: the CMS list → `BOOKING_NOTIFY_TO` in Vercel (optional fallback) → no email. If neither email nor storage works, the visitor sees the error message, so a request is never silently lost.

Privacy: the free plan's dataset is public, so anything with a plain id can be read by anyone. The settings document (`private.bookingNotifications`) and every request (`booking.<uuid>`) use dotted ids, which Sanity only serves with a token ([docs](https://www.sanity.io/docs/content-lake/ids)). The page copy (`landingPage`) is public on purpose.

Spam: hidden honeypot field, a minimum fill time, a per-instance rate limit (5 per 10 minutes per IP) and an optional origin allowlist.

## Switching it on (needs Attila's go-ahead; steps 1–3 create accounts)

1. **Sanity**: create a free project (e.g. "Fifty-Three Minutes"), dataset `production`. Add a robot token with the Editor role (API → Tokens). Add the site URL under API → CORS only if the browser ever needs it (the current design does not).
2. **Resend**: create a free account, verify a sending domain (DNS records), create an API key. Without a verified domain Resend only delivers to the account owner's own address.
3. **Studio**: `cd studio && npm install && SANITY_STUDIO_PROJECT_ID=<id> npx sanity deploy`, then invite the second editor.
4. **Seed**: `SANITY_PROJECT_ID=<id> SANITY_API_WRITE_TOKEN=<token> npm run seed` uploads the current copy (`content/defaults.json`) and an empty notification settings document. It never overwrites existing documents.
5. **Vercel env** (see `.env.example`): `SANITY_PROJECT_ID`, `SANITY_DATASET`, `SANITY_API_WRITE_TOKEN`, `RESEND_API_KEY`, `BOOKING_FROM`, optional `BOOKING_NOTIFY_TO`, `ALLOWED_ORIGINS`.
6. **Publish → rebuild**: copy changes reach the page on the next build. To make Publish rebuild automatically, the Vercel project has to be connected to Git (it is currently deployed from files) so it gets a Deploy Hook; then add a Sanity webhook (free plan allows 2) on `_id == "landingPage"` that calls the hook. Until then, redeploy by hand after publishing.

## Local

```
npm test                      # 16 tests: validation, recipients, escaping, page build
npm run build                 # dist/ from content/defaults.json (or Sanity if SANITY_PROJECT_ID is set)
DEV_FAKE_DELIVERY=1 npm run dev   # http://localhost:8053, prints the email instead of sending it
cd studio && npm install && npx tsc -p . && npx sanity schema validate
```

## Not verified yet

- The Studio has only been built and schema-validated: the cloud container cannot reach Sanity, so it has not been opened against a real project. Check after step 3 that the dotted-id singleton and the request list behave in the Studio.
- No real email has been sent.
