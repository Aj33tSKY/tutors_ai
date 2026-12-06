# Stripe hardening for direct charges

Written 6 December 2026 from the payments review (finding F-03) and the owner's decision to **keep direct charges** (the student pays the tutor's own
Stripe account; Hybridtutors takes an application fee). This page says what protects the platform and the students today, what it cannot protect against, and
what needs a Stripe sandbox to settle. Nothing here has been proven against real Stripe: the sandbox has not been set up for Connect (see `docs/launch-guide.md`).

## What is true under direct charges

- The tutor's Stripe account is the seller. A student's saved card is **cloned onto the tutor's account** for each invoice (a copy owned by that account), and the
  student's customer on that account is created by the platform and remembered per (student, tutor account).
- With a **full-dashboard** account (what the app creates today) the tutor can log in to Stripe and create charges, invoices, voids and refunds on that account
  without Hybridtutors knowing. The platform **cannot pause the tutor's payouts** while Stripe carries the losses (Stripe's risk-management page).
- So a dishonest tutor could in principle charge a student's cloned card for an amount the platform never computed, or take a payment outside the app.
  Everything the platform checks (confirmation, delivery proof, the review window, the price) governs invoices the platform raises, not what a tutor does in
  their own dashboard.

## What the platform does about it now

| Risk | Protection | Where |
|---|---|---|
| A tutor invoices a lesson that never happened | Student confirms each lesson; both people must have joined; the lesson must run long enough; 24 hour student review; a report holds the invoice | phases 4 and 5 |
| A tutor charges a student's card directly (outside any lesson) | Every successful charge on a tutor's account for one of our students that is not a recorded Hybridtutors invoice becomes a **Payment alert** ("unexpected charge") for the owner; the owner can then pause the tutor | `charge.succeeded` events, `private.record_charge_check` |
| A tutor refunds, voids or writes off in their own dashboard and keeps the cash | Refunds, voids, write-offs and disputes are recorded in an append-only ledger and raised as alerts; a full refund marks the lesson refunded | phase 6a |
| A lost webhook leaves a payment in the wrong state | Hourly reconciliation against Stripe | phase 6b |
| A bad actor keeps operating after being caught | The owner can **pause** an account: it leaves public search and cannot start lessons or be invoiced | `admin_set_suspension_v1` |
| Card testing through "Save a payment method" | Three setups per person per 24 hours | `claim_billing_setup` |
| Cash instead of invoices | On-platform payment is a condition of the next lesson; the platform invoices a lesson the tutor does not | phases 5b and 6b |

## Owner steps in the Stripe dashboard (nothing the code can do)

1. **Webhooks.** On the Connect endpoint subscribe to `charge.succeeded` as well as the events listed in the launch guide (`charge.refunded`,
   `charge.dispute.created`, `charge.dispute.closed`, `invoice.voided`, `invoice.marked_uncollectible`). Without `charge.succeeded` the unexpected-charge alert cannot fire.
2. **Radar.** Check whether Radar applies to your platform's setup-mode Checkout and set the "only my platform" option for direct charges where your plan offers it.
   Stripe documents this under Radar risk settings.
3. **Rate limits and bots (outside the app).** Add a Cloudflare rate-limiting rule on `/v1/auth/*` and enable CAPTCHA (Turnstile) in Supabase Auth settings (Attack
   Protection). The app passes through whatever Supabase Auth demands. Neither can be switched on from the repository.
4. **Tutor account settings.** Look at what a connected tutor's dashboard allows (creating charges, refunds) in the sandbox so you know exactly what a tutor can do.

## The option to remove the hole: Express accounts where Stripe still carries the losses

The strongest fix is a tutor account type whose owner **cannot** create charges or refunds. That is the **Express** dashboard. Until recently Express required the
platform to collect losses and fees (so the platform would be liable for chargebacks, which the owner does not want). Stripe's changelog of **24 June 2026**
("Express connected accounts v2 with Stripe-owned pricing and negative balance liability") says Express accounts can now be created with `losses_collector: stripe`
(and `fees_collector` either `stripe` or `application`), in the **Accounts v2 preview API** (`2026-06-24.preview`).

What is **not** settled, and why this is not switched on:

- Stripe's own create-account reference still lists an error saying an Express dashboard needs both collectors to be `application`. The two pages contradict each other.
  Only a call against a Connect-enabled sandbox answers it.
- The app creates accounts with `dashboard: "full"` and sends tutors to `https://dashboard.stripe.com/`; Express accounts use a different login-link flow, so the
  Payouts page would need changing too.
- It is a **preview** API version.

To find out, run the probe: `node --import tsx scripts/staging/probe-express-accounts.mts` (sandbox keys only; it creates throwaway accounts and reports Stripe's answer
for each combination). If Stripe accepts `express` with `losses_collector: stripe`, the change is small (account creation plus the dashboard link), and it removes
the tutor's ability to charge or refund from a dashboard. Decide after the probe; the unexpected-charge alert and pausing are the interim controls.

## Questions only a sandbox can answer (from the review)

1. From a connected account's own API key, can an off-session PaymentIntent be created on a card cloned from the platform? (Assume yes.)
2. Does marking an invoice "paid out of band" in the tutor's dashboard fire `invoice.paid`? If yes, the app would show a lesson paid when no money moved.
3. Do the five invoice and charge events above arrive on the Connect endpoint, and does `charge.succeeded` carry the connected customer id?
4. Does the invoice-payments lookup (used to find the invoice behind a charge or a dispute) work with `Stripe-Account` on the current API version?

Sources: Stripe docs on risk and liability management with Connect (https://docs.stripe.com/connect/risk-management), disputes on Connect platforms
(https://docs.stripe.com/disputes/connect), the 24 June 2026 changelog above, and Stripe's direct-charges-with-multiple-accounts page (cloning a payment method).
