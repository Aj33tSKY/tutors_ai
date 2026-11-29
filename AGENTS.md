<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Where things are documented

- [docs/development-workflow.md](docs/development-workflow.md) — which branch to start from, how to open a pull request, how to write a migration. Read this first.
- [docs/cloudflare-migration-plan.md](docs/cloudflare-migration-plan.md) — the approved hosting target (one Cloudflare Worker for web, API and jobs), its measured constraints and the phases still to do.
- [docs/CI-CD.md](docs/CI-CD.md) — the pipeline itself, environment configuration, and what is still outstanding.
- [docs/launch-guide.md](docs/launch-guide.md) — business structure (sole trader), Stripe activation, the payments design and the recommended move to direct charges, email, and what is left for production.
- [docs/transcription.md](docs/transcription.md) — how session transcripts are produced.
- [infra/livekit/README.md](infra/livekit/README.md) — the self-hosted LiveKit stack: server setup, firewall, DNS, sizing, rollback, upgrades and the Deploy LiveKit workflow.
- [docs/testing-plan.md](docs/testing-plan.md) — proposed application and database upgrade coverage, repeatable fixtures, and defects found during design.
- [docs/backlog.md](docs/backlog.md) — known work deliberately not done yet, and why.
- [docs/mvp_plan.md](docs/mvp_plan.md) — product scope.
- [brand/README.md](brand/README.md) — the official logo files (violet, black, white), colours and usage rules. The app's mark is generated from them: `src/components/marketing/logo-mark-data.ts`.

## Things that have already caught someone out

Each of these cost real debugging time. They are not obvious from reading the code.

- **There is one long-lived branch, `main`.** Staging (a Cloudflare Worker) deploys automatically from it through `deploy-cloudflare.yml`; production releases the same commits only when a human dispatches that workflow and types the confirmation. The Oracle VPS and its `deploy-vps.yml` are an idle, manual-only rollback path until they are deleted (phase E of the Cloudflare plan). There is no `develop` branch — it was removed because two long-lived branches kept diverging. Do not reintroduce one.
- **GitHub Actions owns deployment, not Vercel's Git integration.** `vercel.ts` sets `git.deploymentEnabled` to `false` for `main` so Vercel cannot deploy it, because migrations must be applied before the code that needs them. Do not "fix" this by re-enabling Git deployment.
- **Adding a `process.env.X` means updating `config/required-env.json`.** CI fails otherwise, in both directions. That manifest is what the production parity check compares both Vercel projects against, so a variable missing from it is a variable nobody verifies exists.
- **Migrations are the source of truth.** Never change a remote database through the Supabase dashboard. Doing so makes its history disagree with the repository, and the deploy workflows refuse to run until a human reconciles it. `supabase/tests/` asserts the RLS policies; a pull request that changes a policy must change those tests too.
- **A `track_published` webhook carries no participant metadata** — only sid, name and identity. Roles come from the booking, never from token metadata. Reading metadata there silently discards every event, which is invisible because the handler still returns 200.
- **There is no transcription agent.** Transcription is batch: audio-only per-track egress, then `/api/cron/transcribe-sessions`. The old always-on LiveKit agent under `agent/` was deleted deliberately; do not reintroduce it.
- **A wrong webhook path returns 200.** Next.js answers an unknown POST path with a page, so LiveKit records a successful delivery and never retries. If webhook-driven behaviour is missing, check the configured path before suspecting the handler.
- **Merging a change under `infra/livekit/` does not update the video server.** The manual `Deploy LiveKit` workflow does, and installing restarts LiveKit, which drops every call in progress. It refuses while anyone is connected unless forced. Never run `setup.sh` on a server by hand during a lesson.
- **Egress silently refuses jobs it thinks will not fit.** The stock CPU cost for the stereo audio mix fills a 2-vCPU server, so the same call's screen share, or another call's audio, is turned away; LiveKit reports it 10 s later as `request canceled` and the recording is marked `failed`. `egress.yaml.template` sets the costs; read its comment and the infra README's capacity section before touching them or resizing the server.
- **`NEXT_PUBLIC_LIVEKIT_URL` is baked in at build time.** Changing it in Vercel does nothing until the app is redeployed.
- **Adding a permission to `ci.yml` breaks its callers.** `staging.yml` and `production.yml` call it as a reusable workflow, and a called workflow cannot request more permissions than its caller grants. `scripts/ci/verify-workflow-permissions.mjs` checks this in CI.
- **Supabase's pooler ignores the connection-level `statement_timeout`.** Both pooler modes drop the `pg` option; the server keeps its 2-minute default. Set timeouts on the database role instead.
- **On Cloudflare Workers a connection cannot outlive its request.** A module-level `pg` Pool works for two requests, then fails with error 1101. Open and close a connection per request or job, through the transaction pooler (port 6543): the session pooler rejects clients beyond its pool size (15 on Free).
- **Supabase Auth rate-limits sign-ins and token refreshes per IP, and the API calls Auth from the server.** Without forwarding the user's IP (`Sb-Forwarded-For` from an auth-only secret-key client), every user shares the server's budget: 30 sign-ins per 5 minutes on staging.
- **Stripe's current API version rejects a setup-mode Checkout Session without a `currency`** (`parameter_missing`), which made "Save a payment method" fail for every student. Fakes in tests cannot catch a rule like this; `tests/portable/stripe-billing.test.ts` enforces it, and `scripts/staging/e2e-signup-card.mts` exercises the real sandbox.
- **Supabase's built-in email sender allows about 2 emails an hour per project** (`over_email_send_rate_limit`), so sign-up confirmation emails stop after the second. Production needs custom SMTP. Also: Auth's Site URL and redirect allow-list are project settings, not migrations; they were `localhost` on staging until 19 November, which made every confirmation link dead.
- **LiveKit answers `not_found` for a recording it has forgotten**, for example after a restart. Treating that as "unreachable, retry" leaves the recording active for ever and its lesson never gets a summary; it must be settled as ended.
- **New Cloudflare Cron schedules can take up to 15 minutes to start firing** (11 observed), and Cron Triggers and Queues refuse to deploy until the account has a `workers.dev` subdomain.
