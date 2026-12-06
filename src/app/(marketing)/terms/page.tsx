import Link from "next/link";
import { Contact, LEGAL, LegalDocument, List, P, type LegalSection } from "@/components/marketing/legal-document";

const SECTIONS: LegalSection[] = [
  { id: "service", title: "The service", body: <>
    <P>{LEGAL.product} is an online platform run by {LEGAL.company}. It lets students find and book live lessons with tutors, and gives them lesson notes and a revision assistant based on their own lessons. By creating an account or using the service you agree to these terms and acknowledge our <Link href="/privacy" className="underline underline-offset-4">Privacy policy</Link>.</P>
    <P>Tutors on {LEGAL.product} are independent. They are not employees or agents of {LEGAL.company}. We provide the platform; each lesson is between the student and the tutor.</P></> },
  { id: "accounts", title: "Accounts", body: <>
    <List items={[
      "You must be at least 13 to have an account. We would like a parent or guardian to set up the account and be the payer for any student under 18, and we ask every student under 18 to make sure a parent or guardian knows they are using the service. Anyone can pay with a card they are allowed to use; if you are under 18, the card must belong to someone who has agreed to pay.",
      "Give accurate information and keep your sign-in details to yourself. You are responsible for what happens under your account.",
      "You choose whether you are a student or a tutor when you sign up. This cannot be changed afterwards.",
      "One person, one account.",
    ]}/></> },
  { id: "tutors", title: "Tutors", body: <>
    <P>A tutor’s profile appears in search only after our team has approved it, which includes reviewing their identity and safeguarding evidence. Approval is not a guarantee of any outcome and does not make the tutor our employee. Tutors set their own hourly rates and availability, must be honest about their qualifications, and must follow the lesson rules below. Tutors are the sellers of their lessons: they are responsible for refunds for the quality of their lessons, and for their own tax.</P></> },
  { id: "lessons", title: "Booking and lessons", body: <>
    <List items={[
      "Prices are set by tutors and shown before you request a lesson. A lesson costs the tutor’s hourly rate for its length: a two hour lesson costs twice the hourly rate.",
      "Your first lesson with each tutor is free. It is used up by a lesson that is held; a lesson that is cancelled before it takes place does not use it.",
      "A lesson you request is confirmed when the tutor schedules it. Any other lesson a tutor proposes, such as the later weeks of a weekly series, shows its price and waits for you to confirm it. It cannot start until you do, and it needs your confirmation again if the tutor moves it.",
      "Lessons take place in your browser. A tutor can start a lesson from 15 minutes before its time.",
      "Be on time, be respectful, and use lesson time for learning.",
      "Do not share sign-in details, record lessons yourself, or share lesson content outside the platform without everyone’s agreement.",
    ]}/></> },
  { id: "cancelling", title: "Cancelling, no-shows and when a lesson counts", body: <>
    <List items={[
      "A student can cancel a confirmed lesson in the service up to 24 hours before it starts, at no cost, and can decline a proposed lesson they have not confirmed at any time. A tutor can cancel a lesson that has not started at any time. A cancelled lesson is never charged.",
      "A lesson counts as delivered only when both the tutor and the student have joined it and it has run for at least 10 minutes (or half of a lesson shorter than 20 minutes). Only a delivered lesson can be invoiced.",
      "If a student does not turn up, the tutor can cancel the lesson, and a cancelled lesson is not charged. If a tutor does not turn up, the lesson is not delivered and cannot be invoiced.",
      "There is no separate cancellation fee in the service. If a student cancels or misses a lesson at short notice, that is something to settle with the tutor, who is free to decide whether to offer another time.",
    ]}/></> },
  { id: "recording", title: "Recording and notes", body: <>
    <P>A tutor may record a lesson’s audio and any screen they share, but only after confirming that everyone present has agreed. Cameras are never recorded. Recordings are deleted automatically after 90 days. We create a transcript and a summary from the audio, which stay available to the student and tutor involved. Details are in the <Link href="/privacy" className="underline underline-offset-4">Privacy policy</Link>.</P></> },
  { id: "payments", title: "Payments", body: <>
    <P>Lessons are sold by the tutor, not by {LEGAL.product}. After your free first lesson with a tutor, each delivered lesson is invoiced through Stripe and you pay the tutor, either by paying the invoice or, if you turn on automatic payment, from the card you saved. The invoice, receipt and card statement show the tutor as the seller, and {LEGAL.company} takes a platform fee from the tutor’s payment.</P>
    <List items={[
      "After a lesson, the student has 24 hours to say it went as agreed, or to report a problem. The tutor can invoice once those 24 hours have passed, or as soon as the student confirms. A report holds the invoice until we have looked at it.",
      "If a tutor has not invoiced a delivered lesson 48 hours after it ended, we send the invoice for them, in the same way, on their Stripe account. A tutor must have connected their payout account for this to work.",
      "We email you if an invoice is still unpaid after 3 days, and again at 7 days. While an invoice is more than 7 days unpaid, your tutor cannot start a new lesson with you. Pay it, or tell us if something is wrong, and lessons can go ahead again.",
      "Likewise, a tutor who has not invoiced a delivered lesson 3 days after it ended cannot start or schedule new lessons with that student until they do.",
      "Lessons are paid for through Hybridtutors. Please do not pay a tutor outside the platform for a lesson arranged here, and do not ask for it. Paying on the platform is what keeps lessons safe, recorded and protected by these terms, and we may pause accounts that arrange payments elsewhere.",
    ]}/>
    <P>By saving a payment method you authorise charges for lessons you have had. Tutors are paid through their own Stripe account and must complete Stripe’s checks. We do not store card numbers, and we limit how often a card can be added in a day to keep stolen cards out.</P>
    <P>Because the tutor is the seller, a refund is a matter between you and the tutor, handled through Stripe. We cannot issue refunds ourselves, but if a lesson was not delivered or you were charged wrongly, tell us (see below) and we will hold the invoice, look into it, and where the tutor has done something wrong we can ask them to refund you and pause their account.</P></> },
  { id: "problems", title: "Reporting a problem", body: <>
    <P>Students and tutors can report a problem with a lesson from their dashboard, choosing what went wrong and describing it. Our team reads every report, which we keep along with the lesson record. The other person is not shown what you wrote, and we may ask both of you for more. While a report is open the lesson is not invoiced. If anyone is in danger, contact the emergency services first.</P>
    <P>We may pause an account while we look into a concern. A paused tutor does not appear in search and cannot start lessons or be invoiced; a paused student cannot request or start lessons. Anyone whose account is paused can still sign in and see their own lessons and messages, and we will tell them why we can. Contact us at <Contact/>.</P></> },
  { id: "ai", title: "The revision assistant", body: <>
    <P>The revision assistant uses artificial intelligence and works from your own lesson notes. It can be wrong or incomplete. Check important facts against your tutor, your exam board’s specification, or your textbook. It is a study aid, not a substitute for a tutor or for official guidance.</P></> },
  { id: "conduct", title: "Acceptable use", body: <>
    <P>You must not:</P>
    <List items={[
      "harass, abuse or discriminate against anyone, or behave in a way that puts a young person at risk;",
      "arrange lessons or payments off the platform to avoid these terms or the platform fee, or ask someone else to;",
      "upload anything unlawful, or that infringes someone else’s rights;",
      "interfere with, probe or overload the service, or try to access other people’s data.",
    ]}/>
    <P>We may suspend or remove accounts that break these rules, and we may report serious concerns, including safeguarding concerns, to the appropriate authorities.</P></> },
  { id: "ip", title: "Content and ownership", body: <>
    <P>You keep ownership of what you create and upload. You give {LEGAL.company} the limited permission needed to store, process and display it to provide the service to you and the people you are in lessons with. We and our licensors own the platform itself.</P></> },
  { id: "liability", title: "Our responsibility", body: <>
    <P>We take reasonable care to provide the service, but we cannot promise it will always be available or error-free, or that any lesson will lead to a particular exam result. Nothing in these terms limits liability that cannot be limited by law, including for death or personal injury caused by negligence, fraud, or your rights as a consumer. Subject to that, we are not liable for losses that were not a foreseeable result of our breach, or for business losses, and our total liability for any claim is limited to the amount you paid through the service in the previous 12 months.</P></> },
  { id: "ending", title: "Ending your account", body: <>
    <P>You can stop using {LEGAL.product} at any time and ask us to close your account at <Contact/>. We may suspend or end access if you break these terms or if the law requires it. Anything you already owe remains payable.</P></> },
  { id: "changes", title: "Changes and governing law", body: <>
    <P>We may update these terms. If a change is significant we will tell you in the service before it applies, and continuing to use {LEGAL.product} afterwards means you accept it. These terms are governed by the law of England and Wales, and the courts of England and Wales can decide disputes, although consumers keep any right to bring a claim where they live.</P>
    <P>Questions about these terms: <Contact/>.</P></> },
];

export const metadata = { title: "Terms of service" };

export default function TermsPage() {
  return <LegalDocument title="Terms of service" sections={SECTIONS}
    intro={<>These are the rules for using {LEGAL.product}. They are meant to be fair and plain: please read them before you create an account.</>}/>;
}
