# Policy wording: what was written, and what still needs a professional

Written 6 December 2026 (phase 8 of `docs/payments-hardening-plan.md`). The **Terms of service** and **Privacy policy** pages now describe what the system actually does:
nothing in them promises more than the code enforces. They are **not legal advice**. This page lists what the text says, the decisions the owner made or still has to
make, and what a solicitor or accountant should read before real students and parents rely on it.

## What the terms now say (and the code that makes it true)

| Topic | Text | Enforced by |
|---|---|---|
| Price | Hourly rate x length; a 2 hour lesson costs twice the rate | `schedule_lessons_v1` (phase 4) |
| Student consent | A requested lesson is confirmed when scheduled; later weeks and extra lessons wait for the student's confirmation, with the price shown | `accepted_at`, `student_change_lesson_v1` (phase 4) |
| Free first lesson | Per tutor and student; used by a held lesson, not a cancelled one | `schedule_lessons_v1` (phase 4) |
| Starting | From 15 minutes before; both must have joined; at least 10 minutes (or half of a short lesson) to count as delivered | `start_booking_lesson_v1`, `tutor_change_lesson_v1` (phase 4) |
| Cancelling | Student up to 24 hours before, free; tutor any time before it starts; a cancelled lesson is never charged | `student_change_lesson_v1`, `tutor_change_lesson_v1` |
| Review window | 24 hours for the student to confirm or report; invoice after that or when confirmed; a report holds the invoice | `invoice_blocker` (phase 5) |
| Automatic invoicing | 48 hours after the lesson, on the tutor's own Stripe account | worker, `auto_invoice_candidates` (phase 6b) |
| Reminders and holds | Email at 3 and 7 days unpaid; a new lesson cannot start while an invoice is more than 7 days unpaid, or a lesson is more than 3 days un-invoiced | `payment_gate` (phase 5b), reminders (6b) |
| Refunds | Between student and tutor through Stripe; the platform cannot refund but holds the invoice, investigates, can ask the tutor to refund and can pause accounts | direct charges |
| Reports | Categories, description, seen by our team and not by the other person | `lesson_reports` (phase 5) |
| Pausing | Tutor leaves search and cannot start lessons or be invoiced; student cannot request or start lessons; the person is told | phase 7 |
| Off-platform payment | Asked not to, may lead to a pause | phase 5b gates and phase 7 pause |
| Parents | A parent or guardian is encouraged to be the account holder and payer for under 18s; anyone may pay with a card they are allowed to use | owner decision 3 |

## Decisions the owner made that are now in the text

- Keep direct charges (the tutor is the seller). One strong default policy for every tutor. A parent is encouraged as payer but is not required.
- Student cancellation is free up to **24 hours** before a lesson. **Please confirm the 24 hours.**
- The numbers: 24 hours of review, 48 hours before the platform invoices, 3 days for a tutor to invoice, 3 and 7 days for payment reminders. They are the one default policy and live in
  the database functions named in `docs/launch-guide.md`; changing a number means changing it in the function **and** in the terms.

## Gaps that are the owner's to decide

1. **Late cancellations and no-shows by a student are free in effect.** A student cannot cancel inside 24 hours in the service, but a lesson they miss is cancelled by the tutor
   and not charged. If you want a late-cancellation fee (for example 50 per cent inside 24 hours), that needs code (a chargeable cancelled lesson) as well as terms. The terms
   currently say there is no separate cancellation fee.
2. **A fee when a student and tutor meet through Hybridtutors and then leave.** The terms ask people not to pay outside the platform and allow a pause, but there is no
   contractual "introduction fee" clause. That is a solicitor's drafting job (and affects the tutors' own terms).
3. **Whether the platform should ever refund on the tutor's behalf.** Under direct charges it cannot; the text says so.

## For a solicitor to read

- **Consumer Contracts Regulations 2013 (UK).** Services bought online carry a 14 day right to cancel. Lessons are paid for after they are delivered and a student can cancel up to
  24 hours before, but the terms contain **no express "start now" request and acknowledgement**, and the free first lesson and the tutor-as-seller structure need the pre-contract
  information the Regulations require (who the trader is, price, cancellation rights). The text should be checked against regulations 29 to 36. I could not read them in full.
- **Who the consumer contracts with.** The terms say the tutor is the seller and the platform provides the service and takes a fee. Check this is accurate and that tutors' own obligations
  (including their obligations to students) are in tutor terms the tutor accepts.
- **Under-18s.** A contract with a minor can be voidable. The text encourages a parent as payer but does not require one. Decide whether a parent must hold the card for under-16s and
  whether the ICO Children's Code needs a data protection impact assessment (age appropriate design, 15 standards). Messages and recordings involving under-18s were already restricted.
- **Recording the network address (and keeping audit records).** The privacy policy now says changes to lessons and payments are recorded permanently with the network address, under
  legitimate interests (fraud prevention). Confirm the basis, the retention period (it currently says "as long as the law requires for financial records"), and whether a legitimate-interests
  assessment should be on file.
- **Report content.** What a person writes in a report is seen by the owner's team and kept with the lesson record. Confirm the retention period and whether the person reported about may
  ask to see it (subject access).
- **Safeguarding link.** A paused tutor stops being bookable and payable; confirm this fits the safeguarding policy (designated lead, referral routes, DBS checks and renewal).
- **Complaints and dispute process.** The terms point people to the report button and the contact address; check whether an alternative dispute resolution statement is required.

## For an accountant

- Whether revenue is the 15 per cent fee only (the tutor is the seller) or the gross lesson price, VAT on the fee, and the VAT threshold.
- Record keeping: the payments ledger and the audit trail are kept without deletion; confirm the period (the review suggested six years) and treatment of chargeback losses.

## For Stripe or an insurer

- Written confirmation that a sole trader may run a UK Connect platform, who bears refund and dispute losses under the account type you use, and whether a child's use of a parent's card is
  acceptable in your category. Cyber, public liability and professional indemnity cover for a platform that handles minors' data and third-party payments.
