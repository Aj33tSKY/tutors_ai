import Link from "next/link";
import { Contact, LEGAL, LegalDocument, List, P, type LegalSection } from "@/components/marketing/legal-document";

const SECTIONS: LegalSection[] = [
  { id: "who", title: "Who this covers", body: <>
    <P>Lessons are sold by the tutor, not by {LEGAL.product}. This is the default policy that applies to every lesson booked through {LEGAL.product}, and every tutor agrees to it when they join. A tutor may offer you better terms, never worse. It sits alongside our <Link href="/terms" className="underline underline-offset-4">Terms of service</Link>.</P></> },
  { id: "first", title: "Your free first lesson", body: <>
    <P>Your first lesson with each tutor is free. You can cancel it at any time without charge, but please tell your tutor as early as you can so they can offer the time to someone else.</P></> },
  { id: "cancel", title: "Cancelling a lesson", body: <>
    <P>To cancel or move a lesson, message your tutor in {LEGAL.product}. They will update the lesson for you.</P>
    <List items={[
      <><strong>24 hours or more before the lesson:</strong> no charge.</>,
      <><strong>Less than 24 hours before:</strong> the tutor may charge up to the full lesson price, because the time was held for you. Tutors are encouraged to be flexible when there is a good reason, such as illness.</>,
      <><strong>No-show:</strong> if you do not join within 15 minutes of the start time and have not told the tutor, the tutor may charge the full lesson price.</>,
    ]}/></> },
  { id: "tutor", title: "If your tutor cancels or cannot deliver", body: <>
    <P>If the tutor cancels, is late by more than 15 minutes without a good reason, or the lesson cannot go ahead because of a technical fault on the tutor’s side or with {LEGAL.product}, you are not charged. If you have already paid, the tutor refunds you in full. A tutor who cancels repeatedly at short notice may be removed from {LEGAL.product}.</P></> },
  { id: "quality", title: "If a lesson was not as agreed", body: <>
    <P>Tutors must deliver lessons with reasonable care and skill. If a lesson was materially different from what was agreed, or it was cut short, tell your tutor within 7 days. The tutor will offer a fair remedy, which can be a free make-up lesson or a full or partial refund. If you cannot agree, contact us at <Contact/> and we will look into it. We cannot take money from a tutor’s account ourselves, but we can act on the tutor’s profile, including removing it.</P></> },
  { id: "how", title: "How refunds are paid", body: <>
    <P>Refunds are issued by the tutor, through Stripe, to the card you paid with. They normally reach your account in 5 to 10 working days, depending on your bank. If you were never charged, there is nothing to refund.</P></> },
  { id: "disputes", title: "Card disputes", body: <>
    <P>Please contact your tutor, or us, before asking your bank to reverse a payment, because that is almost always quicker. If you do raise a dispute with your bank, it is handled between the tutor and Stripe, since the tutor is the seller. Disputes raised in bad faith, for lessons that took place as agreed, may lead to your account being closed.</P></> },
  { id: "rights", title: "Your legal rights", body: <>
    <P>Nothing in this policy limits your legal rights as a consumer, including your right to services carried out with reasonable care and skill.</P></> },
];

export const metadata = { title: "Cancellation and refund policy" };

export default function RefundsPage() {
  return <LegalDocument title="Cancellation and refund policy" sections={SECTIONS}
    intro={<>The simple rules for cancelling a lesson and getting your money back, and who does what, so you know where you stand before you book.</>}/>;
}
