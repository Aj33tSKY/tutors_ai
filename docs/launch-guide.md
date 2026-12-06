# Launch guide: business, payments and what is left

Written 26 November 2026 for the founder; status brought up to date on 29 November 2026. It records decisions, the reasoning behind them, and what to do next, so none of it has to be rediscovered. Items marked **verify** are my understanding and were not confirmed against official documentation.

Related: [cloudflare-migration-plan.md](cloudflare-migration-plan.md) (hosting phases), [cloudflare-deployment.md](cloudflare-deployment.md) (runbook), [backlog.md](backlog.md).

## 1. Where things stand

- **Staging** runs entirely on one Cloudflare Worker at `https://staging.hybridtutors.co.uk` (web, API, jobs). Merging to `main` deploys it.
- **Verified end to end on staging:** a recorded lesson through to transcript and summary; sign-up with email confirmation through Resend; saving a card in the Stripe sandbox; Google sign-in as far as Google's own login page (a person must complete the last step once).
- **Brand:** the product is **Hybridtutors** (one word). The logo is a ribbon-H (two identical pillars joined by a ribbon that wraps from the left pillar's outer edge to the right's); the main colour is tonal violet (`#6535DB` for actions, `#4C16CA` for links and deep tones), with a sky-blue secondary (`#0EA5E9`) for the student's voice. Official files and usage rules are in `brand/` (violet, black and white; SVG, PDF, PNG). The app uses it through the design tokens in `src/app/globals.css` and the generated mark in `src/components/marketing/logo-mark-data.ts`. Updated 29 November 2026; the Google consent screen is done, Stripe branding (logo, colour) and the Supabase email templates are still to set (see section 4b and 7).
- **Email:** Resend is the sender for Supabase Auth, with `hybridtutors.co.uk` verified. This replaced Supabase's built-in sender, which allowed about two emails an hour.
- **Production is live (29 November 2026)** at `https://hybridtutors.co.uk` (`www` redirects to it): one Cloudflare Worker `tutors-production`, Supabase project `tutors_ai` (Free plan), the shared Hetzner video server with production's own keys, Stripe in **test mode** until Stripe approves live mode. Release run 46267283766 applied 19 migrations, re-granted the restricted logins, deployed and passed the health check; the job owner is `worker` and the cron schedules are firing.
- **Email:** `hello@hybridtutors.co.uk` forwards to the founder's inbox through Cloudflare Email Routing (rule created 29 November 2026; MX and SPF records added on the apex; Resend keeps using the `send.` subdomain, so the two do not clash). The catch-all is off, so mail to any other address at the domain bounces. Receiving only: replying *as* `hello@` needs Resend or Gmail "send as", not done.

## 2. Business structure: sole trader to start

Decision: launch as a **sole trader**, trading as Hybridtutors.

What this means:

- No Companies House registration. Register with **HMRC as self-employed** once income passes the trading allowance (£1,000, **verify**).
- **You are personally liable** for the business. This service handles children's data, lesson recordings and payments, so that is a real exposure. Strongly consider forming a limited company before real students pay. Incorporating is cheap and limits personal exposure, and it makes insurance, contracts and Stripe verification simpler. Moving later means re-papering Stripe, the legal pages and tutor agreements, so earlier is cheaper.
- **ICO data protection fee:** UK organisations that process personal data usually must pay it, including sole traders. A small business is normally in the lowest tier, about £40 to £52 a year (**verify the current figure**). Register through the ICO's self-assessment, found via [GOV.UK](https://www.gov.uk/data-protection-register-notify-ico-personal-data/how-much-it-costs).
- **Insurance:** consider public liability, professional indemnity and cyber cover before launch.
- **VAT:** only needed above the registration threshold (£90,000 at the time of writing, **verify**).

**Decided (26 November 2026):** the legal text names "Ajeet Joseph Prabu, trading as Hybridtutors" (constant `LEGAL` in `src/components/marketing/legal-document.tsx`, and the footer), with contact address `hello@hybridtutors.co.uk`. **The mailbox must exist before launch**: set up Cloudflare Email Routing to forward `hello@hybridtutors.co.uk` to the founder's personal email. A UK address for correspondence may also be needed on the site (sole traders trading under a business name must disclose the owner's name and an address; **verify**, a virtual office avoids publishing a home address). If the business is later incorporated, change `LEGAL.company` and the footer.

## 3. Stripe: what to do, in order

These steps need personal and bank details, so the founder does them in the Stripe dashboard.

1. **Activate the account (live mode).** Business type **Individual / sole proprietor**. Provide legal name, date of birth, home address, phone, bank account for payouts, and an identity document. Website: `hybridtutors.co.uk` (the production site should be live before this is reviewed; staging works as a stopgap). Description: "online one-to-one A-Level tutoring marketplace". Statement descriptor: `HYBRIDTUTORS`.
2. **Enable Connect** (marketplace or platform). Accept the Connect terms. Stripe may review the platform before enabling live payouts.
3. **Branding** (Settings, Business, Branding): logo and colours.
4. **Keys:** the live secret key never goes in chat or a file. When production is built, the founder runs the secret-setting command themselves. Prefer a **restricted key** with only the permissions the app needs; the list will be produced when production is built.
5. **Staging stays on sandbox keys.** Nothing in the app changes until production exists.
6. **Enable Connect on the sandbox first**, then on live. Dashboard, Connect, platform setup. Choose the platform/marketplace option where connected accounts have their own full Stripe account and handle their own fees and losses.
7. **Publish a refund and cancellation policy** and link it. Stripe typically wants one on the site. The Terms currently do not cover refunds or cancellations; the founder needs to decide the rules (for example free cancellation up to 24 hours before a lesson).

Whether a sole trader can run a Connect platform in the UK is **not confirmed from Stripe's own documentation**; check by starting activation and reading what Connect offers. The general guidance is that sole traders need only HMRC registration ([Stripe's UK guide](https://stripe.com/resources/more/how-to-register-a-business-in-the-uk)).

## 4. Payments: the design and a cleaner alternative

### How it works today

Each lesson invoice is created on the **platform's** Stripe account and charged to the student. The tutor's share moves to their connected account with `transfer_data.destination`, and the platform keeps `application_fee_amount` (15%, `PLATFORM_FEE_RATE`). Connected accounts are created with `losses_collector: "application"` (`packages/data/src/stripe.ts`).

Consequence: this is a **destination charge**, so the platform (the founder, personally, as a sole trader) is the seller of record. Per [Stripe's risk guidance](https://docs.stripe.com/connect/risk-management), for charges created on the platform the platform is responsible for related negative balances. Refunds and card disputes land on the platform, and the setting above makes the platform liable for tutors' negative balances too.

### Decision: direct charges (implemented in PR #91)

Charge **on the tutor's connected account**. Stripe's guidance is that refunds and disputes then affect the connected account's balance, so the seller carries that risk, and Stripe recommends it take responsibility for negative balances on those accounts ([recommended integrations](https://docs.stripe.com/connect/integration-recommendations)). The platform still takes its fee through `application_fee_amount`.

| | Before (destination) | Now (direct charges) |
| --- | --- | --- |
| Seller of record | Platform | The tutor |
| Who bears refunds and disputes | Platform | The tutor's balance |
| Negative balances | Platform (`losses_collector: application`) | Stripe (`losses_collector: stripe`) |
| Card statement and invoice name | Hybridtutors | The tutor |
| Platform fee | Application fee (15%) | Application fee (15%) |
| Student support work | Platform | Still the platform in practice |

How it works now:

- **Tutor accounts** are created through Accounts v2 as `dashboard: "full"` with `fees_collector` and `losses_collector` both `stripe`. Stripe documents that a full dashboard requires both to be `stripe`, and that is the generally available combination (Express with Stripe owning losses exists only on preview API versions, so it was avoided). Only the merchant configuration (`card_payments`) is requested, because nothing is transferred to the tutor. Tutors manage payouts, refunds and disputes in their own Stripe dashboard.
- **Invoices** are created on the tutor's account with the `Stripe-Account` header; the invoice, its item, finalising and sending all run there.
- **Automatic payment:** the student saves a card once on the platform customer. For each invoice that card is cloned onto the tutor's account and attached to the student's customer there, so the invoice is charged off-session on the tutor's account. Without a saved card a hosted invoice is emailed.
- **No fallback to a platform invoice.** A tutor whose account cannot take payments yet gets "Finish connecting your Stripe account in Payouts before invoicing", because a platform invoice would make you the seller again.
- **Student customer per tutor:** `private.stripe_connected_customers` remembers the student's customer on each tutor's account (first write wins, tutor-only functions).
- **Webhooks:** invoice events from tutors' accounts arrive through a separate **Connect** endpoint with its own signing secret, `STRIPE_CONNECT_WEBHOOK_SECRET`. Both endpoints post to `/v1/webhooks/stripe`; the API accepts a signature from either secret.
- **Terms and Privacy** now say the tutor is the seller, that refunds and disputes are between student and tutor through Stripe, and that name, email and saved method are shared with the tutor's Stripe account.

Known gaps and things to verify:

- **Events to subscribe the Connect endpoint to.** Besides `invoice.paid`, `invoice.payment_failed` and `invoice.payment_action_required`, add `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`, `invoice.voided`, `invoice.marked_uncollectible` and `charge.succeeded` (the last one lets the app see a charge on a tutor's account that is not a Hybridtutors lesson, raised as an "unexpected charge" alert; see `docs/stripe-hardening.md`). Until they are added Stripe never sends them, and refunds, disputes and cancelled invoices stay invisible in the app. Each one becomes a **Payment alert** on the admin dashboard (closed with a note), is written once to an append-only payments ledger, and emails the owner when the report-email settings (section 5) are set. A full refund marks the lesson refunded; an invoice written off as uncollectible marks it failed. An event whose Stripe account is not the tutor's own is recorded as a suspicious event and changes nothing. The admin dashboard also warns if any Stripe event has failed too many times to be applied.
- **Not yet proven against real Stripe.** The sandbox account has not been set up for Connect (Stripe returns `non_connect_platform_accounts_v2_access_blocked`), and the platform account itself is not activated. Order: enable Connect in the sandbox (dashboard, Connect, platform setup), then run `scripts/staging/setup-connect-webhook.mts` (creates the Connect webhook endpoint and stores its secret on the staging Worker) and `scripts/staging/e2e-direct-charge.mts` (a real sandbox invoice, card clone and application fee, on a throwaway Custom account).
- **Tutor onboarding** for a full-dashboard account needs a person (identity checks), so it cannot be fully automated; test it by hand with a second Stripe login.
- A card is cloned for each automatically charged invoice, so a student charged repeatedly by the same tutor accumulates cloned methods on that tutor's account. Reusing one would be a refinement.
- Refunds and disputes happen in the tutor's Stripe dashboard. The app does not yet show dispute events (a `charge.dispute.created` handler would let the platform support students and tutors).
- Existing Express-style accounts: none exist, because payout onboarding never worked in the sandbox, so no migration was needed.

### Other options, and why I would not lead with them

- **Off-platform payment** (tutors invoice students themselves): zero liability for you, but you lose the fee, payment protection and the lesson history that makes the product worth using. Students and tutors also drift off-platform.
- **Pre-paid credits sold by the platform:** the platform is the seller and holds customers' money, which raises both liability and regulatory questions.
- **Other marketplace payment providers:** they also generally leave the platform responsible for sellers unless a Connect-style structure is used. Stripe Connect with direct charges is the cleanest fit for this app.

## 5. Email

Resend sends Supabase Auth emails from the verified domain `hybridtutors.co.uk`. Custom SMTP lifts the old two-emails-an-hour cap (Supabase's default for a custom provider is about 30 new users an hour, adjustable under Authentication, Rate Limits). Resend's free tier is 100 emails a day and 3,000 a month, which a busy sign-up day could hit. The staging sign-up test (form, email, confirm link, saved card) passes through it.

Still to do:

- Confirm the sender name and address in a real email (it should read as Hybridtutors).
- Rename Supabase's email templates to the new brand.
- A mailbox for receiving: Resend only sends. A free option is Cloudflare Email Routing forwarding `hello@hybridtutors.co.uk` to the founder's mailbox, which also gives the Privacy policy a contact address.

### Report emails (problem reports sent to the owner)

When a student or tutor presses **Report a problem**, the report is saved in the database (and shown in the admin dashboard under "Reports to review"), and the API also emails the owner through Resend. The email needs three settings on the Worker, all optional:

- `RESEND_API_KEY` (a secret): a Resend API key allowed to send from the verified domain. Use a key limited to sending.
- `ADMIN_REPORT_EMAIL`: the inbox that receives the reports.
- `EMAIL_FROM`: the sender, on the verified domain, for example `Hybridtutors <noreply@hybridtutors.co.uk>` (the exact address must be one Resend accepts for that domain).

Without all three the email is skipped and only the admin dashboard shows the report, so check the dashboard until they are set. The email names the people and the lesson and carries no email addresses or billing details. To test it after setting the values, file a report on a test lesson on staging and confirm the email arrives.

### Payment follow-up (the worker's hourly sweep)

Each hour the worker also follows up on payment, using the same Stripe key and (for emails) the same Resend settings:

- **Automatic invoicing.** A completed paid lesson that the tutor has not invoiced 48 hours after it completed (24 hours of student review plus 24 hours for the tutor), with no open report, is invoiced by the platform on the tutor's own Stripe account (a direct charge with the 15% platform fee). A failure retries with growing delays (1, 2, 4 ... up to 24 hours, at most 8 times). It needs the tutor's Stripe account to be able to take payments; until it is, the tutor is emailed.
- **Reminders by email** (needs `RESEND_API_KEY` and `EMAIL_FROM`; each is sent once per person and lesson, and only counted as sent when Resend accepts it): the student is asked how a lesson went and told they can report a problem; reminded 3 days after an invoice if it is unpaid; told at 7 days that it is overdue and their tutor cannot start a new lesson; and a tutor whose payouts are not set up is told that a finished lesson cannot be invoiced.
- **Reconciliation.** Invoices the app still shows as unpaid are checked against Stripe on a 12 hour rotation (for 90 days after they were sent), so a lost webhook is repaired: a paid invoice marks the lesson paid, and a voided or written-off one raises a Payment alert.

Without Stripe or the email settings the matching part simply does nothing (the sweep logs it). The numbers (24 hours, 48 hours, 3 and 7 days) are the single default policy and live in the database functions in `supabase/migrations/20261205180000_payment_gate.sql` and `20261205200000_payment_followup.sql`.

## 6. Surfaces outside the repo that still need the new name

- **Google consent screen:** app name and logo (users see it when they click Sign in with Google).
- **Stripe:** business name, statement descriptor, branding.
- **Supabase:** Auth email templates and sender name.
- **Resend:** sender name.

## 7. Production: the pre-launch plan (free tier, shared video server)

Decided 28 November 2026 for a launch with fewer than five users. Production is the bare domain **`hybridtutors.co.uk`** (`www` redirects to it; both are custom domains on the production Worker, see `wrangler.jsonc` and `worker.ts`). Stripe reviews the website at activation, so the site goes live first, on Stripe **test keys** (real cards are refused in test mode, so no real money can move), and live keys replace them after Stripe approves.

- **Database:** the existing Supabase project **`tutors_ai`** (ref `rpbjleddyhopqpdhxuio`, Ireland, Free plan). It is **empty** (the first backup, 28 November, restored with zero users, profiles and bookings; the dashboard's "10 users" figure was a stale estimate), so there is no user data to migrate or lose, and its migrations stop at 24 September (`PRODUCTION_SUPABASE_BASELINE_VERSION=20260924184118`), so the release workflow brings it up to date. GitHub still lacks `PRODUCTION_SUPABASE_URL`, `PRODUCTION_SUPABASE_ANON_KEY`, `PRODUCTION_SUPABASE_POOLER_HOST` and `PRODUCTION_SITE_URL`. Staging is `tutors_dev`. Upgrading to Pro later is an in-place change with no migration.
- **Free-plan safeguards:** no backups on the free plan, so add a nightly encrypted dump to R2 (`backup-database.yml`, see 7a); projects pause after a week of inactivity, so `.github/workflows/keepalive.yml` checks each site daily (it also works as an uptime alarm). Pause also keeps the old `tutors` Vercel app in mind: it uses this project until retired.
- **Video:** staging's Hetzner server is shared. Production gets its own join key and a dedicated webhook key on it, and both webhooks are delivered (see `infra/livekit/README.md`). A second server, hot-swapped in, comes once there are more than about five users.
- **Admin:** production has no admin user. Sign up on the live site, then promote that account to admin in the database (a trusted operation, never done through the app) so tutor approvals can happen.
- **Job owner switch (easy to miss, and nothing transcribes without it).** `private.lesson_job_control.owner` defaults to `legacy`, and the Worker's jobs only run when it is `worker`. After the migrations reach `tutors_ai`, run the documented hand-over once, from a build of the repo with the release-owner connection in `APP_JOBS_MIGRATION_DATABASE_URL`: `node dist/job-ownership.mjs legacy paused`, then `node dist/job-ownership.mjs paused worker` (see `docs/lesson-worker-handover.md`; use the built `dist/job-ownership.mjs`, the `.ts` file does not run directly). It was found on staging on 28 November 2026: staging had been left on `legacy`, so lessons recorded fine but the Worker never enqueued transcription (the sweep log shows `enqueued: 0`), and it had only appeared to work because the old Vercel cron was doing it. Set it on staging the same way; done on 28 November.
- **Done on 28 and 29 November 2026:** production R2 buckets (`tutors-recordings-prod`, `tutors-backups-prod`, each with a token scoped to its own bucket only, verified by denied access to the others); production OpenAI and Deepgram keys (separate from staging); Resend SMTP and the Google callback for `tutors_ai`; Auth Site URL and redirect list; Auth IP forwarding with its secret key; the two restricted database logins (`tutors_worker`, `tutors_events`, both through the transaction pooler on port 6543); the production Worker's secrets; two Stripe **sandbox** webhook endpoints (platform and Connect) pointing at `https://hybridtutors.co.uk/v1/webhooks/stripe`.
- **Secrets inventory:** every secret is saved in Bitwarden (folder "Hybridtutors") by `~/.tutors-backups/save-secrets-to-bitwarden.py`, which reads each value, saves it as a Secure Note and reads it back to verify; it tops up items and reports (`--update` overwrites) changed values. After it is confirmed, the pasted values are cleared from `.env.local`.
- **Still to do:** a real sign-up on the live site (email and Google), the first admin account (sign up, then promote in the database), prerendering the public pages and the request-budget work (see backlog, "Request budget on Workers"), then Stripe live mode (4b) and a pilot with real tutors.

### Other production work (phase D and after)

See the migration plan for detail. In short:

- Live Stripe keys and the two live webhook endpoints (section 4b), set by the founder.
- Re-verify database role timeouts on production, then observe for several days.
- Phase E retirement: old worker code, pg-boss, Docker, Caddy, Oracle VMs and the legacy Vercel projects, after production is stable.
- Prerendering is off on both environments (no `*_PRERENDER_API_ORIGIN` variable), so marketing pages are client-rendered and every visit to a non-root path runs the Worker. Plan and numbers: backlog, "Request budget on Workers".

## 7a. Backups (production database)

The free Supabase plan has no backups, so `.github/workflows/backup-database.yml` makes them: a nightly dump (02:40 UTC) of the production database's `public`, `private`, `auth` and `storage` schemas, listed to prove it is readable, encrypted, and uploaded to the private R2 bucket **`tutors-backups-prod`**, which deletes objects after 35 days. CI holds only the **public** certificate (`infra/backup/backup-cert.pem`), so it can write a backup but never read one.

- **The private key is irreplaceable.** It is at `~/.tutors-backups/backup-decrypt-key.pem` on the founder's laptop. **Copy it into a password manager now.** Without it no backup can be opened, and if it leaks, anyone who also gets a backup file can read it. The certificate is valid until 2036.
- **To switch it on** (until then the workflow skips with a notice): create an R2 API token limited to the bucket `tutors-backups-prod` with Object Read and Write, then run these yourself, pasting the values when asked:
  `gh secret set BACKUP_R2_ACCESS_KEY_ID` and `gh secret set BACKUP_R2_SECRET_ACCESS_KEY`. The endpoint and bucket variables are already set.
- **To restore:** download a file from the bucket, then
  `openssl cms -decrypt -in db-….dump.cms -inform DER -inkey ~/.tutors-backups/backup-decrypt-key.pem -out restored.dump`,
  then `pg_restore --no-owner --dbname <target connection string> restored.dump` into a fresh project (run the app's migrations first so the schemas exist, or restore into an empty database and let `pg_restore` create the objects).
- **First real run and trial restore, 28 November 2026:** the workflow ran against production (303 KB, 52 tables of data), uploaded to `tutors-backups-prod`, and was then downloaded, decrypted with the private key and restored into a scratch Postgres 17 with pgvector (only message: "schema public already exists", which is harmless). Production restored with no rows because it is empty; the same pipeline run on staging restored all of its rows (16 users, 7 tutors, 37 bookings, 40 recordings, 26 provider events), which is the proof the dump captures data. The backup key is also saved in Bitwarden and the saved copy was verified against the certificate. The first run also exposed that a `*.pem` rule in `.gitignore` had kept the public certificate out of the repository; fixed in #96 with a test.
- **Verified locally against staging's data:** a 610 KB dump with 61 tables of data was encrypted, decrypted with the private key into a valid dump, and a wrong key failed to decrypt. The upload step runs for the first time on the first scheduled run, so check the first night's result in the Actions tab and the bucket.
- It does not cover recordings (they are in R2, expire after 90 days by design) or anything in Supabase's own internal schemas.

## 8. Decisions waiting on the founder

1. ~~Legal name and contact email~~ Done: Ajeet Joseph Prabu, trading as Hybridtutors; hello@hybridtutors.co.uk (mailbox still to set up).
2. Refund and cancellation rules. With direct charges the tutor is the seller, so decide whether the platform sets a default policy for all tutors or each tutor sets their own, then publish it and link it from the Terms.
3. ~~Direct charges~~ Done, pending the sandbox proof above.
4. When to form a limited company.
5. Set up the `hello@` forwarding (Cloudflare Email Routing).
6. Enable Connect on the Stripe sandbox (then on live).

## Bot check (Cloudflare Turnstile)

The sign-in, sign-up and password-reset forms can run Cloudflare Turnstile. It is off until `VITE_TURNSTILE_SITE_KEY` is built in (set the repository variables `STAGING_TURNSTILE_SITE_KEY` / `PRODUCTION_TURNSTILE_SITE_KEY`). The API passes the answer to Supabase Auth as `captchaToken`.

Rollout order matters: (1) create a Turnstile widget (secret key goes only into Supabase), (2) set the site-key variable and deploy, (3) only then turn on Supabase Authentication, Attack Protection, CAPTCHA with the secret. Reversing 2 and 3 makes every password sign-in fail. Google sign-in is not covered. If Turnstile is unreachable (blocker, outage) password sign-in fails; to roll back, switch CAPTCHA off in Supabase first.
