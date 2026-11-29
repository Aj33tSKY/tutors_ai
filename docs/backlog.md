# Backlog

Known work that is deliberately not done yet. Each entry says what the problem is and why it matters, so a later reader can judge priority without rediscovering it.

For things that must happen before real payments, see [Before taking real payments](CI-CD.md#before-taking-real-payments) instead — those are launch blockers rather than backlog.

## Audit the Server Actions for silent failures

**Problem.** Several Server Actions return bare `undefined` from their guard clauses. The form submits, the request returns HTTP 200, nothing is logged, and the UI does not change — so a refused operation is indistinguishable from a broken one.

This has already cost real debugging time three times:

| Action | Symptom | Cause |
| --- | --- | --- |
| `scheduleLessonRequestAction` | Confirm did nothing | Conflict check rejected any booking within a week |
| `sendSessionInvoiceAction` | Send invoice did nothing | Required `amount_gbp_pence`, which was null |
| LiveKit `track_published` handler | No transcripts, ever | Read a field the payload does not carry, returned 200 |

**What to do.** Convert the remaining actions to return `{ error?: string; success?: boolean }` and consume them with `useActionState`, as `markSessionCompleteAction` and now `sendSessionInvoiceAction` do. Give each guard its own message rather than one shared string — a single message for four conditions sends the reader to the wrong place, which is what happened with "Only a started tutor session can be marked complete" appearing for an already-completed session.

Actions still on the old pattern:

- `cancelSessionAction`
- `markSessionUpcomingAction`
- `declineLessonRequestAction`
- `scheduleLessonRequestAction` — redirects with an error code, which is better than silence but still loses detail
- `consentToSessionRecording`

**Why it matters.** Every one of these is a tutor or student action whose failure is invisible. The pattern is the bug, not the individual instances.

## Surface a payment route in the app

**Problem.** Invoices are emailed by Stripe and paid on a Stripe-hosted page. `bookings.stripe_invoice_url` is stored but not shown anywhere, so a student who loses the email has no way to pay.

**Smallest fix.** Show a "Pay now" link on the student's booking view when `payment_status` is `pending` and `stripe_invoice_url` is set. The hosted page already handles cards, wallets and PCI scope.

**Larger option.** Embedded Checkout, so paying never leaves the app. Costs the invoice semantics — numbers, PDFs, and Stripe's own dunning — which are worth keeping for a service parents pay for.

## Billing preferences: direct debit and pay-as-you-go

**Problem.** The only model is invoice-per-lesson after the fact. Weekly tutoring suits a mandate the parent authorises once.

**Shape.** BACS Direct Debit for UK recurring billing, via Stripe Billing subscriptions rather than hand-rolled renewals, with the Stripe Customer Portal for self-service management instead of a bespoke settings page. Enable payment methods in the Dashboard rather than passing `payment_method_types`, which locks out methods and hurts conversion.

Needs a product decision first: is a subscription per student, per tutor, or per lesson block? That choice drives the schema.

## Self-hosted LiveKit: what is not done yet

The staging server works and has been load-tested with four simultaneous sessions, but it is not production-ready. Each of these is a real gap rather than polish.

- **TURN over port 443 on a UDP-blocked network has never been tested.** This is the check that decides whether students on school networks can connect at all, and it is the main go/no-go for self-hosting. Do it before moving production.
- **No one-hour soak test, and nothing beyond four sessions.** Per-job CPU looks flat over time, but memory growth, large screen-share files and upload time for a long lesson, and ten concurrent sessions, are untested. The harness used for the four-session test can be rerun for longer.
- **No monitoring.** Nothing alerts if the server is down or if a recording stays `starting`/`active` for too long. An uptime check on `https://<livekit-domain>/` is the cheap first step.
- **One server, no failover.** An outage means no calls until it is restarted or rebuilt. Take a snapshot after a known-good state, and rehearse the rollback to LiveKit Cloud.
- **`setup.sh` restarts every service even when only one changed**, so a small config change still drops calls. Restarting only what changed would let more deploys be harmless.
- **Dependabot does not watch `infra/livekit/docker-compose.yaml`.** Image versions are pinned by hand, with a rule that Egress stays at or above v1.15.0. Adding the `docker-compose` ecosystem would raise upgrade pull requests; version coupling between LiveKit and Egress means they need reviewing together.
- **Production shares staging's server** (decided 28 November 2026, fewer than five users). It has its own join key and a dedicated webhook key, but any key can join any room, so this is hygiene rather than isolation. Add a production-only server and hot-swap it in after about five users.

## Request budget on Workers

The Workers Paid plan includes 10 million requests and 30 million CPU-milliseconds a month; beyond that it is $0.30 per extra million requests, so the limit is a price step and not a wall. Static files served by the assets layer are free and unmetered; a request costs only when the Worker runs. Measured on 28-29 November 2026 (24 hours): staging 360 page and API requests, 1,443 cron runs, 15 queue runs; production 63 requests since release.

What costs requests today:

- **Cron, every minute** (the sweep): about 43,000 a month per environment, 0.4% of the allowance. Cheap, so left alone; moving to every 5 minutes would save about 35,000 and delay only safety-net work, because webhooks already enqueue work immediately.
- **Non-root page loads.** With `not_found_handling: "none"`, any path that is not a file (`/pricing`, `/login`, every deep link) runs the Worker once to return the app shell. A full page load on a prerendered path would cost nothing.
- **Client polling during lessons**, the largest source: the lobby refreshes every 5 s, tutor presence is checked every 2.5 s, and each open message thread polls every 5 s. One person waiting an hour can make 1,000-1,500 requests.
- **Revalidation of prerendered pages.** Once prerendered, each home or tutor page view still calls the API to check for withdrawn tutors.

Done in the request-budget change (PR #99):

1. **Prerendering is on** for both environments (`PRODUCTION_PRERENDER_API_ORIGIN`, `STAGING_PRERENDER_API_ORIGIN`): marketing, tutor and legal pages are static files, and the release fails if the prerender fails. The pages only change on a release, so after approving or withdrawing a tutor, rerun **Deploy to Cloudflare** to refresh them (a withdrawn tutor's page is also marked noindex once a browser sees it gone). An automatic refresh is not built: production releases stay a human decision.
2. **Deep links no longer run the Worker.** Assets use `not_found_handling: "single-page-application"` and `html_handling: "drop-trailing-slash"`, so a browser navigation to `/login` or `/dashboard` gets the app shell from the static layer, and prerendered pages are served at their canonical address (`/pricing`, not `/pricing/`). The release checks both on the deployed site. A deleted script also gets the shell (a 200, observed on the real platform), which breaks a stale tab exactly as a 404 would, so there is no 404 check.
3. **`www` redirects at the edge.** A Cloudflare Redirect Rule ("Redirect from WWW to root": `https://www.*` to `https://${1}`, 301) sends those requests away before they reach the Worker. It is a zone setting, not code; recreate it if the zone is rebuilt. The Worker keeps its own redirect as a fallback.
4. **Polling is polite** (`src/lib/polling.ts`, `use-polling.ts`, tested in `tests/portable/polling.test.ts`): nothing runs while the tab is hidden; the lobby backs off from 5 s to 15 s, the pre-join presence check from 2.5 s to 10 s and stops once the tutor is seen, and message threads from 5 s to 30 s, resetting when messages arrive or one is sent.
5. **The landing page trusts its embedded tutors** instead of calling the API on every visit; the catalogue and profile pages still revalidate.

Cron: replaced by event-driven jobs plus a slow safety-net sweep (see "How background work is triggered" in [cloudflare-deployment.md](cloudflare-deployment.md)). Both environments sweep hourly; a staging lesson reached its summary in about 30 seconds with no sweep involved.

## Application test coverage

Database authorisation is covered by `supabase/tests/`. Nothing tests routing, cookies, or the Server Actions above. Designed in [testing-plan.md](testing-plan.md), not implemented.

## Cloudflare migration follow-ups (from the 16 November review)

Required work is tracked as phases in [cloudflare-migration-plan.md](cloudflare-migration-plan.md). These are the
optimisations and checks deliberately left for later:

- Verify sessions with `auth.getClaims()` (the project signs with ES256) to remove the Auth round trip from signed-in
  requests. Trade-off: a revoked session stays valid until its token expires, so sensitive actions should still check.
- Rate-limit rules on `/v1/auth/*` and the webhook paths. A scanner found a new hostname within hours.
- Sample or drop the per-request log line (each request currently logs twice).
- A keep-warm schedule if the 0.7-1.7 s first request after idle proves to matter.
- Smart Placement if users outside the UK appear (Supabase is in eu-west-1).
- Confirm data-processing terms with Cloudflare, Supabase and OpenAI cover students' data, many of them under 18.
