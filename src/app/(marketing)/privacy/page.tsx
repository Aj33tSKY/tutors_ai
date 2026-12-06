import { ANALYTICS_ENABLED } from "@/lib/web-analytics";
import { TURNSTILE_ENABLED } from "@/lib/turnstile-config";
import { Contact, LEGAL, LegalDocument, List, P, type LegalSection } from "@/components/marketing/legal-document";

const COOKIES = [
  { name: "Sign-in session (names start with sb-)", purpose: "Keeps you signed in and protects your account. Set only when you sign in. HTTP-only and secure, so page scripts cannot read it.", type: "Cookie (ours)", duration: "Until you sign out or the session expires" },
  { name: "Google sign-in check (ends -code-verifier)", purpose: "Completes “Continue with Google” securely.", type: "Cookie (ours)", duration: "Short-lived; only while signing in with Google" },
  { name: "ht-session", purpose: "A one-word note that you are signed in on this device, so the menu can say “My dashboard” instead of “Sign in” without asking our server. It holds no personal details and is not used to identify you.", type: "Browser storage (ours)", duration: "Until you sign out or your session ends" },
  { name: "theme", purpose: "Remembers whether you chose the light or dark theme. Set only if you change it.", type: "Browser storage (ours)", duration: "Until you clear it" },
  { name: "dashboard-sidebar-collapsed", purpose: "Remembers whether you collapsed the menu in your dashboard.", type: "Browser storage (ours)", duration: "Until you clear it" },
];

const TURNSTILE_ROW = { name: "cf.turnstile.u (kept by challenges.cloudflare.com)", purpose: "Part of the security check on the sign-in, sign-up and password-reset forms, which tells a person from an automated program. It is kept by Cloudflare, not by us.", type: "Browser storage (Cloudflare)", duration: "Until you clear it" };

const SECTIONS: LegalSection[] = [
  { id: "who", title: "Who we are", body: <>
    <P>{LEGAL.company} (“{LEGAL.product}”, “we”, “us”) runs {LEGAL.product}, an online service that connects A-Level students with tutors for live lessons. We are the controller of the personal data described here: we decide why and how it is used.</P>
    <P>Questions about this policy or your data: <Contact/>.</P></> },
  { id: "collect", title: "What we collect", body: <>
    <P>Only what the service needs to work:</P>
    <List items={[
      <><strong>Account details:</strong> your name, email address, whether you are a student or a tutor, and either a password (stored only as a hash by our sign-in provider) or your Google account identifier if you sign in with Google.</>,
      <><strong>Tutor profile:</strong> profile photo, name, tagline, bio, general location, qualifications, subjects and exam boards taught, hourly rate, availability, and the identity and safeguarding evidence our team reviews before approving a profile.</>,
      <><strong>Lessons:</strong> lesson requests and bookings, times, lesson names, and messages between you and your tutor or student.</>,
      <><strong>Lesson recordings and notes:</strong> when a tutor starts a recorded lesson, the audio of the lesson and any screen the tutor shares. Cameras are never recorded. From the audio we create a written transcript and a summary of the lesson.</>,
      <><strong>Revision assistant:</strong> the questions you ask the revision assistant and its answers, which draw on your own lesson notes.</>,
      <><strong>Payments:</strong> we do not store card numbers. Our payment provider holds them; we keep a reference to your customer record, the card brand and last four digits, and the status of invoices. To take a payment for a lesson, your name, email and saved payment method are shared with your tutor’s own Stripe account, which is how the tutor is paid.</>,
      <><strong>Lesson attendance:</strong> when a student and a tutor join and leave a lesson and for how long, which we use to confirm that a lesson took place before it can be invoiced.</>,
      <><strong>Reports:</strong> if you report a problem with a lesson, what you tell us. It is seen by our team and kept with the lesson record, and is not shown to the other person.</>,
      <><strong>Payment and change records:</strong> a record of invoices, payments, refunds and disputes reported to us by our payment provider, and a permanent record of changes to lessons, prices, payment states and accounts (who changed what, and when), including the network address a change came from.</>,
      <><strong>Technical data:</strong> sign-in sessions, your IP address and device information in security and server logs, used to keep the service running and secure.</>,
    ]}/></> },
  { id: "why", title: "Why we use it", body: <>
    <List items={[
      <><strong>To provide the service you asked for</strong> (contract): creating your account, matching you with tutors, running lessons, taking and settling payments, and keeping your lesson notes.</>,
      <><strong>With your consent:</strong> recording a lesson. The tutor must confirm everyone has agreed before recording starts. You can decline, and the lesson can go ahead unrecorded.</>,
      <><strong>To keep the service safe and working</strong> (legitimate interests): preventing abuse and fraud, including keeping a record of changes to lessons and payments and the network address they came from, fixing faults, and reviewing tutors before they appear in search. We can pause an account while we look into a concern.</>,
      <><strong>To meet legal obligations</strong>, for example tax and safeguarding duties.</>,
    ]}/></> },
  { id: "who-else", title: "Who we share it with", body: <>
    <P>We use a small number of providers to run the service. They process data only on our instructions:</P>
    <List items={[
      <><strong>Supabase</strong>, for our database and sign-in. Our database is hosted in Ireland.</>,
      <><strong>Cloudflare</strong>, to host the website and API, and to store lesson recordings.</>,
      <><strong>Our own video server</strong>, hosted in Germany, which carries the live lesson using the open-source LiveKit software.</>,
      <><strong>Deepgram</strong>, which turns lesson audio into a transcript.</>,
      <><strong>OpenAI</strong>, which writes lesson summaries and powers the revision assistant.</>,
      <><strong>Stripe</strong>, which takes payments and pays tutors.</>,
      <><strong>Google</strong>, if you choose to sign in with Google.</>,
      <>An <strong>email delivery provider</strong>, which sends confirmation and password-reset emails, reminders about lesson payments and reviews, and notifies us when a problem is reported.</>,
    ]}/>
    <P>Within {LEGAL.product}, your tutor or student, and the administrators who run the service, can see the lesson information relevant to them. Your email address is not shown to the person you have lessons with, and messages stay inside the service; the only exception is the invoicing details shared with the tutor’s Stripe account, described above. Other users cannot see your messages, recordings, transcripts or revision chats. We do not sell personal data and do not use it for advertising.</P></> },
  { id: "abroad", title: "Transfers outside the UK", body: <>
    <P>Some providers above, such as Deepgram, OpenAI, Stripe and Google, may process data outside the UK. Where they do, we rely on the safeguards UK data protection law requires for international transfers.</P></> },
  { id: "keep", title: "How long we keep it", body: <>
    <List items={[
      <><strong>Lesson recordings</strong> (audio and screen shares) are deleted automatically 90 days after the lesson.</>,
      <><strong>Transcripts, summaries and lesson notes</strong> are kept so you can revisit past lessons, until you ask us to delete them or close your account.</>,
      <><strong>Account and booking records</strong> are kept while your account is open, and for as long afterwards as the law requires us to keep financial records. This includes payment records and the record of changes to lessons and payments, which are kept so that a payment dispute can be looked into later.</>,
      <><strong>Security logs</strong> are kept for a short period for troubleshooting and abuse prevention.</>,
    ]}/></> },
  { id: "young", title: "Young people", body: <>
    <P>{LEGAL.product} is aimed at A-Level students, who are usually 16 to 18. You must be at least 13 to have an account. We would like a parent or guardian to set up the account and pay for a student under 18; a payment card is only needed to pay for lessons. We apply the same protections to everyone and keep young people’s lesson recordings, transcripts and chats visible only to the people involved in them and to our administrators.</P></> },
  { id: "rights", title: "Your rights", body: <>
    <P>You can ask us to access, correct or delete your personal data, to restrict or stop how we use it, or to give you a copy you can take elsewhere. Where we rely on your consent, you can withdraw it at any time. To use any of these rights, contact us at <Contact/>.</P>
    <P>If you are unhappy with how we have handled your data, you can complain to the Information Commissioner’s Office at ico.org.uk.</P></> },
  { id: "cookies", title: "Cookies and similar technologies", body: <>
    <P>We only store what is strictly necessary to run the service, so we do not show a cookie banner. We do not use advertising cookies, tracking pixels or analytics cookies, and we do not record your sessions. This is everything we store on your device:</P>
    <div className="mt-4 overflow-x-auto rounded-xl border border-hairline">
      <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
        <thead className="bg-muted/50 text-xs tracking-[0.06em] text-muted-foreground uppercase"><tr><th className="px-4 py-3 font-medium">What</th><th className="px-4 py-3 font-medium">What it is for</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 font-medium">How long</th></tr></thead>
        <tbody className="divide-y divide-hairline align-top text-muted-foreground">
          {[...COOKIES, ...(TURNSTILE_ENABLED ? [TURNSTILE_ROW] : [])].map((row) => <tr key={row.name}><td className="px-4 py-3 font-medium text-foreground">{row.name}</td><td className="px-4 py-3">{row.purpose}</td><td className="px-4 py-3">{row.type}</td><td className="px-4 py-3">{row.duration}</td></tr>)}
        </tbody>
      </table>
    </div>
    <P>None of these is set for a visitor who only browses the public pages. When you add a card or pay an invoice you are taken to Stripe’s own pages, which set their own cookies under Stripe’s policy.</P>
    {TURNSTILE_ENABLED && <P><strong>Security check.</strong> The sign-in, sign-up and password-reset forms run Cloudflare Turnstile to keep out automated sign-ups and password guessing. Your browser loads it from Cloudflare, which processes technical information such as your IP address to decide whether you are a person. It is not used on pages you only browse. Our basis is our legitimate interest in keeping accounts, and the young people who use them, safe.</P>}
    {ANALYTICS_ENABLED && <P><strong>Visitor statistics.</strong> We count visits with Cloudflare Web Analytics. It sets no cookies and uses no browser storage, and it does not follow you from one visit or site to another. We see which pages are viewed, which site sent the visitor, the visitor’s country and how quickly pages load, but not who you are. We do not measure visitors whose browser sends “Do Not Track” or Global Privacy Control. Our basis is our legitimate interest in understanding and improving the service; Cloudflare acts for us as a processor.</P>}
    <P>You can clear or block these in your browser settings. Blocking the sign-in cookies means you will not be able to stay signed in.</P></> },
  { id: "changes", title: "Changes to this policy", body: <>
    <P>If we change how we use personal data we will update this page and the date at the top, and tell you in the service if the change is significant.</P></> },
];

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return <LegalDocument title="Privacy policy" sections={SECTIONS}
    intro={<>This policy explains what personal data {LEGAL.product} collects, why, who sees it, and your choices. It is written to be read, not skimmed past.</>}/>;
}
