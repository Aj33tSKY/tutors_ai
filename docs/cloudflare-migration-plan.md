# Cloudflare migration plan

Status: **approved 16 November 2026.** Spike, phase B (refactor) and the phase C staging cutover are done; staging has run on the
Worker since 19 November 2026. **Production went live on 29 November 2026** (phase D) at `https://hybridtutors.co.uk` on the Supabase Free plan with a shared video server. Open: an observation window on both environments, the request-budget work (backlog), Stripe live mode, and phase E retirement. Operations: [cloudflare-deployment.md](cloudflare-deployment.md).

Evidence for every claim below is in `docs/cloudflare-spike.md` on draft PR #69 (branch `spike/cloudflare-workers`),
which also holds the spike code (`apps/edge/`). Read it before changing any of the decisions here.

## Decision

Run the **web app, the API and all background work in one Cloudflare Worker** on the Workers Paid plan.

| Component | Target |
| --- | --- |
| Static frontend (Vite build, prerendered pages) | Worker static assets, with a `_headers` file for the security headers |
| Hono API | The same Worker (`apps/edge`), unchanged business code |
| Background jobs | The same Worker: a Cron Trigger and a Cloudflare Queue (see below) |
| PostgreSQL and Auth | Supabase, unchanged. Production needs a paid plan |
| Recordings and attachments | Cloudflare R2, unchanged |
| Video | Self-hosted LiveKit on Hetzner, unchanged |

**Retired by this plan:** the Oracle VPS host and its deploy workflow, the Docker runtime and web images, Caddy, the
Node worker process, pg-boss and its `app_jobs` schema, and Vercel.

### Why (bake-off, 15-16 November)

Same code, same staging database, measured against Vercel (Hobby, London) and the Oracle VPS:

- Latency and throughput: equal or better on the Worker (soak p50 90 ms vs 114 ms Vercel and 94 ms VPS); zero errors
  across ramp, burst and soak on all three hosts.
- Streaming chat: first text p50 819 ms on the Worker, 918 ms on Vercel, 1,142 ms on the VPS.
- Cost: about $5-11 a month for Workers Paid at expected volume, against $20+ for Vercel Pro (Hobby is non-commercial)
  and about $24 for a Hetzner app server.
- Operations: no servers, no containers, one deploy target.
- Weakness: the first request after 10-30 minutes idle took 0.7-1.7 s (one sample per cell), against 0.25-0.46 s
  on the always-on VPS.

The reliability ceiling in every test was the **Free Supabase project**, which stalled under sustained load whichever
host was in front of it.

## How background work runs

The job state already lives in the database (claim, publish and release functions with leases and attempt counts),
so duplicate or overlapping runs are safe and the triggers can stay simple. pg-boss only dispatched work.

| Job | Today (Node worker) | Target |
| --- | --- | --- |
| Stripe and LiveKit events | Inbox polled every 5 s | Applied straight after the webhook is stored (`waitUntil`); a 1-minute Cron sweep retries failures |
| Recording reconciler | Every 30 s | 1-minute Cron run (a safety net; the webhook path is primary) |
| Transcription | Discovery every 20 s, pg-boss queue | Cron finds candidates and enqueues; a Queue consumer calls Deepgram (up to 15 min per message) |
| AI summaries | Same as transcription | Same Queue pattern |
| Recording retention | pg-boss job | R2 lifecycle rule deletes the files; a daily Cron run marks rows expired |
| Heartbeat and health server | Custom | Removed; backlog age in `/health/ready` plus an external uptime monitor |

The job logic stays as plain functions over the database in `packages/jobs`; only the triggers are Cloudflare-specific.
Leaving Cloudflare later means writing a small Node runner, not redesigning the jobs.

## Constraints the design must respect

Each of these was measured; none is visible from reading the code.

- **No sockets shared across requests.** A module-level `pg` Pool fails on a later request (error 1101). Open one
  connection per request or job and close it.
- **Use the transaction pooler (port 6543).** Session mode rejected 85 of 100 simultaneous clients; transaction mode served
  all 100. The Free plan allows 60 Postgres connections in total, and a test reached 56.
- **Supabase's pooler ignores the connection-level `statement_timeout`** (both modes). Set timeouts on the database roles.
- **Supabase Auth limits sign-ins and refreshes per IP** (staging: 30 sign-ins, 150 refreshes per 5 minutes). The API
  calls Auth from the server, so users share its IP.
- **CPU:** chat turns use 87-251 ms. The Free plan's 10 ms limit is not viable; Workers Paid is required.
- **A client disconnect cancels the request.** Work that must finish (saving a chat reply) is registered with
  `executionCtx.waitUntil`, which allows about 30 s; longer work belongs in a Queue job.
- **Cron Triggers and Queues need an account `workers.dev` subdomain** (registered: `hybridtutors.workers.dev`; the Worker
  is not served on it). New schedules took about 11 minutes to start (Cloudflare documents up to 15).

## Phases and exit criteria

### A. Prerequisites (before real traffic on Workers)

- [ ] Auth IP forwarding: enable it in Supabase and send `Sb-Forwarded-For: <CF-Connecting-IP>` from a dedicated
      auth-only client using a secret key. A test must prove that client never runs data queries: without a user token a
      secret key acts as service_role and bypasses RLS.
- [x] Statement timeouts set on the `tutors_events` (5 s) and `tutors_worker` (60 s) roles in the release grant step.
      Still to verify through the pooler after the first release that runs it.
- [x] Workers Paid plan on the Cloudflare account.
- [x] Custom SMTP for Supabase Auth (Resend, domain verified; done on both projects). **Proven necessary on 19 November:** the built-in sender allowed two confirmation emails, then
      answered `over_email_send_rate_limit` to everyone else for the next hour. Needs a sending domain (SPF/DKIM records) and a provider account.
- [x] Production plan chosen: **Free** for the first few users (decided 28 November). Upgrade to Pro in place when there are real users; the free plan has no backups, so `backup-database.yml` makes encrypted nightly dumps to R2.

### B. Refactor (step 2, code only) — done

- [x] `apps/edge` promoted from spike to production: `/spike/*` routes and `spike-jobs.ts` deleted; headers, 405 guard,
      error catch-all and `waitUntil` wiring kept.
- [x] Cron Trigger (every minute, plus daily expiry) and Queue consumer calling the existing job functions through a host-agnostic
      runner (`packages/jobs/src/runner.ts`). The job functions no longer import pg-boss (`lesson-work.ts`), and the VPS worker
      uses the same event effects.
- [x] Webhook fast path: a newly stored provider event enqueues an `events` job at once; the inbox and sweep remain the safety net.
- [x] Worker-runtime checks in CI (`scripts/ci/worker-smoke.mjs` boots the Worker in workerd; it catches a reintroduced
      synchronous Stripe check).
- [x] Deploy workflow (`deploy-cloudflare.yml`): CI, migrations, role grants, `wrangler deploy`, health check; manual with
      typed confirmation; refuses to run while a Worker secret is missing.
- [ ] Recording expiry stays the daily job (proven R2 delete) rather than an R2 lifecycle rule: expiry is per recording in the
      database, not a fixed age, so a bucket rule would need a matching margin. Add one later as a backstop.
- [ ] Exit still open: one LiveKit egress *start* in a real test call (needs a live room; part of phase C acceptance).

**Changed from the original plan:** removing the VPS worker, pg-boss and `app_jobs` moved from phase B to phase E. Phase C runs
the new job path alongside the VPS worker, and every merge to `main` still redeploys staging's VPS until the cutover, so deleting
the worker earlier would have stopped staging's transcripts and summaries before anything replaced them.

### C. Staged cutover on staging — done 19 November 2026 (acceptance still open)

- [x] Worker `tutors-staging` deployed with 13 secrets, the `tutors-jobs-staging` queue and its dead-letter queue, a minute-by-minute
      sweep and a daily expiry run. The staging A record (Oracle VPS) was removed and the hostname moved to the Worker
      (about 2½ minutes unreachable).
- [x] Stripe sandbox webhook destination `tutors-staging` created for `/v1/webhooks/stripe`; a sandbox `invoice.paid` was
      delivered with HTTP 200 and the correct response.
- [x] LiveKit staging server switched to `/v1/webhooks/livekit` (one line in `/opt/livekit/.env`, redeployed with nobody connected);
      signatures verified at the new endpoint. `setup.sh` now accepts the new path.
- [x] Four consecutive sweeps clean (16-34 ms CPU, no failure logs); the VPS worker was then stopped and set not to restart.
- [x] Role-level statement timeouts (5 s intake, 60 s worker) verified enforced through both pooler modes.
- [x] Every merge to `main` now deploys staging to the Worker; the VPS workflow is manual-only.
- [x] **A full lesson with simulated people** (19 November, `scripts/staging/e2e-lesson.mts`): two real browsers with fake cameras and
      synthesised speech joined a LiveKit room; the tutor consented and recorded; LiveKit egress started through the new path
      (19 webhooks, all 200); the recording was ready 15 s after the call, transcribed 30 s later (voices correctly separated into
      `[Tutor]` and `[Student]` turns), and summarised 15 s after that (7 fields, talk ratio, embeddings).
- [x] **Stripe sandbox card setup** (`scripts/staging/e2e-signup-card.mts --existing`): saved the published test card through
      Stripe's sandbox checkout; the webhook reached the Worker and its queue and attached the card (shown as `visa 4242`).
      This found and fixed a bug that affected every host: Stripe now requires a `currency` on setup-mode Checkout Sessions.
- [x] Staging Auth settings: Site URL and redirect allow-list were still `localhost`; set to the staging site.
- [x] Observation so far (6 hours including all tests): 433 Worker invocations, 0 errors; CPU median 4 ms, p99 78 ms, p99.9 160 ms.
- [x] A clean green release: merging to `main` deployed staging through the pipeline (run succeeded).
- [x] Spike resources removed (Worker, queue, hostname, throwaway Vercel project).
- [ ] **Email sign-up end to end:** the real form, the real confirmation email and the real link worked up to the click, then Supabase's
      built-in sender hit its limit (about 2 emails an hour per project, `over_email_send_rate_limit`). Re-run when the window clears,
      and fix properly with custom SMTP (phase A).
- [ ] Observe for several days: backlog, errors, CPU, first-request latency after idle (chat's first reply was 3-5 s cold).

### D. Production

- [x] Production Supabase project (`tutors_ai`, empty), secrets, hostname (`hybridtutors.co.uk`, `www` redirects) and DNS: released 29 November 2026
      (run 46267283766), job owner handed over to `worker`, Stripe webhooks (sandbox) pointing at the live domain.
- [x] Shared Hetzner LiveKit server with separate production keys and a dedicated webhook key.
- [x] `hello@hybridtutors.co.uk` forwarding (Cloudflare Email Routing) and nightly encrypted database backups.
- [ ] Real sign-up, lesson and card on the live domain; first admin; observe for several days; keep the previous
      path available until the rollback window closes.
- [ ] Stripe live mode (founder), then live webhook endpoints and a restricted key.

### E. Retire (step 4)

- [ ] Delete the worker code (`apps/worker`, `lesson-jobs.ts`, `queue.ts`, pg-boss, the `app_jobs` grants and schema), Docker images,
      Caddy, `deploy-vps.yml`, the Oracle VMs and the Vercel workflows and projects.

## Rollback

Until phase E, the previous path stays deployable. Worker versions roll back with `wrangler rollback`; database
migrations are forward-only, so keep them backward-compatible across one release.

## Cost (list prices, estimates)

Workers Paid $5 a month plus usage (about $5-6 more at 40,000 chat turns a day), a paid Supabase plan, Hetzner LiveKit
unchanged. Queues and Cron Triggers are included at this volume.

## Open decisions

- When to upgrade production Supabase from Free to Pro, and its compute size (connection limits rise only with compute size).
- When to add a second, production-only video server (planned after about five users), and when to delete the Oracle VMs (phase E).
- Deepgram callback mode (no waiting) or the current synchronous call inside a Queue job.
- How far to cut Worker requests (see backlog, "Request budget on Workers").

## Temporary resources to remove

The spike Worker `tutors-edge-spike` and its `cf-staging.hybridtutors.co.uk` DNS record, the queue `tutors-jobs-spike`, the
throwaway Vercel project `tutors-vercel-spike`, and the staging test student `cf-test-student@demo.kindling.app`. The OpenAI key
was placed on the spike Worker and the Vercel project; consider rotating it afterwards.
