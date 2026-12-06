# Payments hardening plan (before go-live)

Source: a read-only review on 5 December 2026 of how a student or tutor could commit financial misconduct, and how legitimately delivered lessons could go
unpaid. Findings are numbered F-01 to F-25. This page records the owner's decisions and the order of work. It is a plan, not a record of what is done:
update the status column as phases merge.

## Decisions (5 December 2026)

1. **Keep direct charges** (the student pays the tutor's own Stripe account; the platform takes its fee) and harden them as far as possible. The residual
   risk, to be tested in the Stripe sandbox before launch, is that the tutor controls the account that holds the student's cloned card, and the platform
   cannot pause payouts while Stripe carries the losses. Options to evaluate: tutor accounts with the Express dashboard (no tutor-side charges), Radar
   rules for direct charges, and never letting a tutor create a charge for an amount the platform did not compute.
2. **One strong default policy** for cancellation, refunds and no-shows, the same for every tutor. A clear **Report a problem** button that emails the
   owner, with a category and a validated description.
3. **A parent should ideally be the account holder and payer**, but anyone with a card may be eligible; the policy says so.
4. **No fee leakage.** Paying on the platform is a condition of the next lesson with the same student.
5. **Launch gates**: F-01, F-02, F-03 (hardened), F-07, plus the audit trail (F-05), refund and dispute handling (F-04) and payment follow-up (F-06).

## Order of work

| Phase | What | Findings | Status |
|---|---|---|---|
| 1 | Lock a lesson's status, times and billing against direct writes; a paid or invoiced lesson cannot be reopened | F-01 | in review |
| 2 | Restrict who can read other people's profile rows and private columns (email, billing ids) | F-07 | next |
| 3 | Append-only audit trail for status, rate and money changes | F-05 | planned |
| 4 | Student accepts each lesson and its price; delivery proof (both joined, within the window) before a lesson can complete; price = rate x duration; rate bounds in the database | F-02, F-11, F-12, F-15, F-20, F-21 | merged (#132) |
| 5 | Review window and report button (email to the owner); the platform creates the invoice from verified delivery; next lesson blocked until the last is paid | F-02, F-06, F-08 | merged (#133, #134) |
| 6 | Stripe events for refunds, disputes, voids; payments ledger; follow-up emails, a nightly reconciliation job and a dead-letter alert | F-04, F-06, F-10, F-16, F-24 | merged (#135, #136) |
| 7 | Hardened direct-charge setup (sandbox tests, Express evaluation, Radar), suspension flag, admin payment views | F-03, F-13, F-14, F-23 | merged (#137): pause accounts, unexpected-charge alerts, card-setup limit, Stripe analysis (docs/stripe-hardening.md); Express decision awaits a sandbox probe |
| 8 | Policy text (refunds, cancellation, no-shows, parent payer, fee on introductions), minors, solicitor and accountant review | F-09, F-22 | text written (terms and privacy updated, `docs/policy-review-checklist.md`); a solicitor and accountant still need to read it |

Things only the owner or a professional can settle: terms and privacy wording, consumer cancellation rights, contracts with minors, who bears chargeback
losses, and whether the sole-trader structure is acceptable for taking real students' money.
