# Deploying to Cloudflare

The whole application runs as one Cloudflare Worker per environment: the static frontend, the Hono API and the background
jobs. The plan, decisions and measured constraints are in [cloudflare-migration-plan.md](cloudflare-migration-plan.md);
read its "Constraints" section before changing anything here.

| Piece | Where |
| --- | --- |
| Worker entry (HTTP, Cron Trigger, Queue consumer) | `apps/edge/src/worker.ts` |
| Background-job adapter (one database connection per run) | `apps/edge/src/jobs.ts` |
| What the jobs actually do (host-agnostic) | `packages/jobs/src/runner.ts` and the modules it calls |
| Configuration per environment | `apps/edge/wrangler.jsonc` (`env.staging`, `env.production`) |
| Release workflow | `.github/workflows/deploy-cloudflare.yml` (manual, typed confirmation) |
| Runtime checks on every pull request | `scripts/ci/worker-smoke.mjs` (boots the Worker in workerd) |

## How background work runs

- **Every minute** (`* * * * *`): the sweep applies due provider events, settles recordings LiveKit has finished, and
  enqueues lessons that need a transcript or a summary.
- **Straight after a webhook is stored**: the API enqueues an `events` job, so the first attempt does not wait for the sweep.
- **Queue consumer** (`tutors-jobs-<env>`): one job per invocation, at most five at once, up to 15 minutes each. A job that
  keeps failing is retried with backoff and then dropped; the database's own attempt counts and the next sweep take over.
  Messages the consumer cannot handle at all land in `tutors-jobs-<env>-failed`.
- **Daily at 03:15 UTC**: expired recordings are deleted from R2 and marked expired.

All of it goes through the database's claim functions, so running the VPS worker and the Worker side by side during the
cutover is safe: a second runner simply fails to claim.

## One-time setup per environment

1. **Cloudflare account:** Workers Paid plan (chat turns use 87-251 ms CPU; Free allows 10 ms). The account needs a
   `workers.dev` subdomain for Cron Triggers and Queues (registered: `hybridtutors`).
2. **GitHub:** secret `CLOUDFLARE_API_TOKEN` (Workers Scripts, Workers Routes, Queues and DNS edit for the zone), variable
   `CLOUDFLARE_ACCOUNT_ID`, and for each environment the variables `<ENV>_SUPABASE_URL`, `<ENV>_SUPABASE_ANON_KEY`,
   `<ENV>_SUPABASE_POOLER_HOST` (for example `aws-1-eu-west-1.pooler.supabase.com`) and `<ENV>_SITE_URL`. The Supabase
   project id, database password, access token and migration baseline variables are shared with the existing workflows.
3. **Worker secrets**, set once with `cd apps/edge && npx wrangler secret put <NAME> --env <env>`. The release refuses to run
   while any of these is missing:

   | Secret | Notes |
   | --- | --- |
   | `APP_JOBS_DATABASE_URL` | `tutors_worker` login, **transaction pooler, port 6543**. Port 5432 is refused at runtime. |
   | `APP_EVENTS_DATABASE_URL` | `tutors_events` login, transaction pooler, port 6543. |
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | The webhook secret belongs to the endpoint `<site>/v1/webhooks/stripe`. |
   | `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `NEXT_PUBLIC_LIVEKIT_URL` | The environment's own LiveKit key pair. |
   | `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | The environment's recordings bucket. |
   | `DEEPGRAM_API_KEY` | Transcription. |
   | `OPENAI_API_KEY` | Optional: without it chat answers 503 and summaries are not queued. |

## Releasing

Run **Deploy to Cloudflare** from `main`, choose the environment and type `deploy`. It verifies the commit (the full CI
suite), applies migrations, re-grants the restricted logins (which also sets their statement timeouts, because Supabase's
pooler ignores the connection-level setting), builds and prerenders the frontend, creates the queues if needed, deploys,
and checks `/health/ready`.

### Releases

Every merge to `main` deploys **staging** automatically (no CI re-run, since the merge already passed it). Production is only
ever a manual dispatch with the typed confirmation. Staging was cut over from the Oracle VPS on 19 November 2026.

**A custom domain cannot replace a DNS record it does not own.** The first release of a hostname that already has an A, AAAA
or CNAME record fails with "already has externally managed DNS records" at the very end, after the code has deployed. Delete
the old record first (note its settings so it can be restored), then run the release, or attach the domain afterwards with
`cd apps/edge && npx wrangler triggers deploy --env <env>`. Production will need the same step.

## Staging test accounts and end-to-end checks

`scripts/staging/` holds repeatable, staging-guarded tooling (each refuses to run against any other Supabase project):

- `seed-fixtures.mts` lists the seeded demo tutors in the catalogue (`is_demo` is a trust control that excludes them from the public
  site, search and lesson requests; staging only holds fake data) and creates a test tutor. Re-running `supabase/seed.mjs` turns
  `is_demo` back on.
- `e2e-signup-card.mts [--existing]` signs up with a throwaway mailbox (mail.tm) and confirms through the real email link, then saves
  Stripe's published test card in the sandbox checkout. It will not type a card number unless Stripe shows test/sandbox mode and stops
  at any visible CAPTCHA. Supabase's built-in email sender allows about 2 emails an hour, so run the sign-up half sparingly;
  `--existing` runs only the card half with the pre-confirmed test student.
- `e2e-lesson.mts` runs a recorded lesson with two browsers (fake camera, synthesised speech via macOS `say`) and follows it to a summary.

Test credentials live in `~/.tutors-backups/cf-test/` (never in the repo). Cloudflare's bot protection rejects scripted clients with a
default library User-Agent (error 1010); send a browser User-Agent.

## Production (live since 29 November 2026)

- Hostnames `hybridtutors.co.uk` and `www.hybridtutors.co.uk` are custom domains of `tutors-production` (`wrangler.jsonc`); the Worker answers `www` with a 301 to the bare domain. Neither name had DNS records beforehand, so the first release attached them cleanly.
- Supabase project `tutors_ai` (Free plan). Release-owner connection: session pooler, port 5432, user `postgres.<ref>`. Runtime logins `tutors_worker` and `tutors_events` were created once by hand (random passwords, no privileges beyond the release grant step) and their transaction-pooler URLs are the Worker secrets `APP_JOBS_DATABASE_URL` and `APP_EVENTS_DATABASE_URL`.
- Secrets live on the Worker (`wrangler secret put --env production`) and in Bitwarden; see launch-guide section 7. Stripe is on sandbox keys until live mode is approved.
- **After the first release on any new database, hand over the job owner** (`node dist/job-ownership.mjs legacy paused`, then `paused worker`) or nothing transcribes.
- Mail: `hello@` forwards through Cloudflare Email Routing; Auth mail is sent by Resend from `send.hybridtutors.co.uk`.

## Rollback

`cd apps/edge && npx wrangler rollback --env <env>` returns the previous Worker version within seconds. Database
migrations are forward-only, so every migration must stay compatible with the previous release. To go back to the VPS
during phase C, recreate the A record and remove the Worker's custom domain.

## Operating

- Live logs: `npx wrangler tail --env <env>`. Every sweep logs `jobs_sweep` with counts; failures log `job_failed` or
  `job_step_failed` with a code only (provider messages can contain personal data).
- Dashboard: Workers & Pages, the environment's Worker, Metrics and Observability (CPU time percentiles, errors, cron runs).
- Cron schedules can take up to 15 minutes to start after a release that adds or changes them.
- Local development: `npm run build:portable && npm run build:edge-assets`, put values in `apps/edge/.dev.vars`
  (gitignored), then `cd apps/edge && npx wrangler dev --local`.

## How background work is triggered

A schedule that wakes the Worker every minute costs 43,000 requests a month per environment even when nobody is using the site, so
work is started by the event that makes it possible, and the schedule is only a slow safety net:

| Work | Started by |
| --- | --- |
| Apply a webhook | The webhook itself sends an `events` message (already so). A failed event asks for its own retry after its backoff (`retryIn`). |
| Transcribe a recording | Applying a provider event (the recording-finished webhook) looks for due work and queues it. |
| Summarise a lesson | A finished transcript, or the tutor completing the lesson (`POST /v1/bookings/:id/complete` sends a `candidates` message). |
| Fail a recording stuck in `starting` | A delayed `reconcile` message sent when the reservation is made (190 s). |
| Settle a recording whose end was never reported | Delayed `reconcile` messages: 630 s after it goes active, then every 10 minutes while recordings are still running; 120 s after a stop. |
| Everything a lost message left behind | The sweep (`runScheduled`): **hourly on both environments** (24 runs a day instead of 1,440). |

All of it is idempotent (every step goes through the database's claim functions), so duplicate or late messages are harmless.
Every scheduling call is best-effort: if the queue refuses a message the work is not failed, and the sweep finds it. A transcript job
only queues summaries, never more transcripts, so jobs cannot feed themselves. Code: `packages/jobs/src/runner.ts` (`startDueWork`),
`recording-control.ts` (`Checks`), `provider-events.ts` (`retryIn`), `apps/edge/src/jobs.ts` (`jobClients(env).schedule`).
Tests: `tests/portable/event-driven-jobs.test.ts`.

**Proof (29 November 2026, staging):** with the sweep hourly, a simulated lesson went from the end of the call to a written summary in about 30 seconds (recording transcribed after 15 s, summary after 30 s). Production took the same schedule on its next release. To check a future change, run `npx tsx scripts/staging/e2e-lesson.mts` and watch `jobs_sweep` in `wrangler tail --env staging`: it should appear once an hour while the summary still arrives within a minute or two.
