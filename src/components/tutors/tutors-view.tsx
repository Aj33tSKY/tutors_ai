"use client";

import { HandShield } from "@/components/marketing/hand-icons";
import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { HandCalendarPlus as CalendarPlus } from "@/components/marketing/hand-icons";
import { AppLink } from "@/components/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { boardLabel, subjectLabel, SUBJECTS, EXAM_BOARDS } from "../../../packages/contracts/src/subjects";
import { PRICE_BANDS, type PublicTutor, type TutorCatalogue, type TutorQuery } from "../../../packages/contracts/src/tutors";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Subject pills are the brand violet; exam boards are quieter outlined pills, so the two read as different things at a glance. */
const subjectPill = "rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary";
const boardPill = "rounded-full border border-border px-2.5 py-0.5 text-[0.6875rem] font-medium text-muted-foreground";
const pounds = (pence: number) => `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;

/** Builds a filter href without dropping the other active filters. */
function filterHref(next: TutorQuery) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) if (value !== undefined) q.set(key, String(value));
  const s = q.toString();
  return s ? `/tutors?${s}` : "/tutors";
}
const initial = (tutor: PublicTutor) => tutor.fullName.charAt(0) || "T";

export function TutorCatalogueView({ catalogue, query }: { catalogue: TutorCatalogue; query: TutorQuery }) {
  const { tutors, total, approved } = catalogue;
  const active = Object.values(query).some((value) => value !== undefined);
  return <div className="shell py-12 md:py-16">
    <div className="paper-header">
      <h1 className="display-lg max-w-[13ch]">Find your <span className="whitespace-nowrap">A-Level</span> tutor</h1>
      <p className="mt-3 text-sm text-muted-foreground">{total} {total === 1 ? "tutor" : "tutors"} available</p>
    </div>
    <div className="mt-8 grid grid-cols-1 gap-6 md:mt-12 lg:grid-cols-[13rem_1fr] lg:gap-12">
      <details className="rounded-2xl border border-border bg-card p-4 lg:hidden"><summary className="cursor-pointer font-medium">Filters {active ? "· Active" : ""}</summary><div className="mt-6"><Filters query={query}/></div></details>
      <aside className="hidden space-y-8 lg:sticky lg:top-24 lg:block lg:self-start"><Filters query={query}/></aside>
      {total === 0 ? <div className="rounded-2xl border border-dashed border-border p-12">
        <h2 className="display-md">{approved === 0 ? "More specialists are coming" : "No tutors match those filters"}</h2>
        <p className="mt-4 text-muted-foreground">{approved === 0 ? "We're onboarding approved specialists. Check back soon." : "Try widening your search, or "}{approved > 0 && <AppLink href="/tutors" className="link-draw text-brand-strong">clear all filters</AppLink>}</p>
      </div> : <ul className="grid grid-cols-1 content-start gap-px self-start overflow-hidden rounded-2xl border border-border bg-border shadow-sm sm:grid-cols-2">
        {tutors.map((t) => <li key={t.id} className="bg-card"><AppLink href={`/tutors/${t.id}`} className="flex h-full flex-col p-7 transition-colors duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] hover:bg-secondary/50">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {t.avatarUrl ? <img src={t.avatarUrl} alt="" className="size-14 shrink-0 rounded-full object-cover"/> : <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full bg-secondary text-lg font-semibold">{initial(t)}</span>}
            <h2 className="display-md">{t.fullName}</h2>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{t.headline || t.subjects.map(subjectLabel).join(" & ")}</p>
          <dl className="mt-5 mb-6 space-y-2">
            <div className="flex flex-wrap gap-1.5"><dt className="sr-only">Subjects</dt>{t.subjects.map((subject) => <dd key={subject} className={subjectPill}>{subjectLabel(subject)}</dd>)}</div>
            <div className="flex flex-wrap gap-1.5"><dt className="sr-only">Exam boards</dt>{t.boards.map((board) => <dd key={board} className={boardPill}>{boardLabel(board)}</dd>)}</div>
          </dl>
          <div className="mt-auto flex items-baseline justify-between border-t border-hairline pt-5"><span className="text-xs font-medium text-muted-foreground">Approved tutor · {!t.acceptingEnquiries ? "Not accepting enquiries" : t.availableDays.length ? "Weekly slots available" : "Ask about availability"}</span>
            <span className="font-heading text-2xl text-brand-strong tabular-nums">{pounds(t.hourlyRatePence)}<span className="font-mono text-xs text-muted-foreground">/hr</span></span></div>
          <span className="mt-4 text-sm font-medium text-brand-strong">{t.acceptingEnquiries ? "View profile and request a free first lesson →" : "View profile →"}</span>
        </AppLink></li>)}
      </ul>}
    </div>
  </div>;
}

function Filters({ query }: { query: TutorQuery }) {
  return <div className="space-y-8">
    <FilterGroup label="Subject"><FilterLink label="All subjects" active={!query.subject} href={filterHref({ ...query, subject: undefined })}/>{SUBJECTS.map((item) => <FilterLink key={item.value} label={item.label} active={query.subject === item.value} href={filterHref({ ...query, subject: item.value })}/>)}</FilterGroup>
    <FilterGroup label="Exam board"><FilterLink label="All boards" active={!query.board} href={filterHref({ ...query, board: undefined })}/>{EXAM_BOARDS.map((item) => <FilterLink key={item.value} label={item.label} active={query.board === item.value} href={filterHref({ ...query, board: item.value })}/>)}</FilterGroup>
    <FilterGroup label="Hourly rate"><FilterLink label="Any rate" active={!query.maxPrice} href={filterHref({ ...query, maxPrice: undefined })}/>{PRICE_BANDS.map((price) => <FilterLink key={price} label={`Up to £${price}`} active={query.maxPrice === price} href={filterHref({ ...query, maxPrice: price })}/>)}</FilterGroup>
    <FilterGroup label="Weekly availability"><FilterLink label="Any day" active={query.day === undefined} href={filterHref({ ...query, day: undefined })}/>{weekdays.map((label, index) => <FilterLink key={label} label={label} active={query.day === index} href={filterHref({ ...query, day: index })}/>)}</FilterGroup>
  </div>;
}
function FilterGroup({ label, children }: { label: string; children: ReactNode }) { return <div><h2 className="font-heading text-base font-semibold tracking-tight text-foreground">{label}</h2><div className="mt-5 flex flex-col items-start gap-3">{children}</div></div>; }
function FilterLink({ label, href, active }: { label: string; href: string; active: boolean }) {
  return <AppLink href={href} aria-current={active ? "true" : undefined} className={cn("text-sm transition-colors duration-500 ease-[cubic-bezier(0.19,1,0.22,1)]", active ? "text-brand-strong" : "link-draw text-muted-foreground hover:text-foreground")}>{active && <span aria-hidden className="mr-2 text-brand-strong">—</span>}{label}</AppLink>;
}

export type LessonRequestSubmit = (input: { subject: string; examBoard: string; startTime: string }) => Promise<{ error?: string; success?: string }>;
const ukSlot = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** Slots arrive as exact instants computed in UK time by the server; this only displays them. */
export function LessonRequestForm({ tutor, slots, submit }: { tutor: PublicTutor; slots: string[]; submit: LessonRequestSubmit }) {
  const [state, setState] = useState<{ error?: string; success?: string }>({});
  const [pending, setPending] = useState(false);
  return <form className="space-y-4" onSubmit={async (event) => {
    event.preventDefault(); setPending(true); setState({});
    const form = new FormData(event.currentTarget);
    try { setState(await submit({ subject: String(form.get("subject")), examBoard: String(form.get("exam_board")), startTime: String(form.get("requested_start")) })); }
    catch { setState({ error: "We couldn't send that request. Please try again." }); }
    finally { setPending(false); }
  }}>
    <div className="space-y-1.5"><Label htmlFor="subject">Subject</Label><Select name="subject" required><SelectTrigger id="subject" className="w-full"><SelectValue placeholder="Choose a subject"/></SelectTrigger><SelectContent>{tutor.subjects.map((s) => <SelectItem key={s} value={s}>{subjectLabel(s)}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-1.5"><Label htmlFor="exam_board">Exam board</Label><Select name="exam_board" required><SelectTrigger id="exam_board" className="w-full"><SelectValue placeholder="Choose an exam board"/></SelectTrigger><SelectContent>{tutor.boards.map((b) => <SelectItem key={b} value={b}>{boardLabel(b)}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-1.5"><Label htmlFor="requested_start">Available slot (UK time)</Label><Select name="requested_start" required disabled={!slots.length}><SelectTrigger id="requested_start" className="w-full"><SelectValue placeholder={slots.length ? "Choose an available slot" : "No availability set"}/></SelectTrigger><SelectContent>{slots.map((slot) => <SelectItem key={slot} value={slot}>{ukSlot.format(new Date(slot))}</SelectItem>)}</SelectContent></Select></div>
    {state.error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
    {state.success && <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">{state.success}</p>}
    <Button type="submit" disabled={pending || !slots.length} className="w-full" size="lg" aria-busy={pending}>{pending ? <Loader2 className="size-4 animate-spin"/> : <CalendarPlus className="size-4"/>} Send free trial request</Button>
    <p className="text-center text-xs text-muted-foreground">Your first session with this tutor is free. They’ll confirm the final time and any recurring lessons in messages.</p>
  </form>;
}

export function TutorProfileView({ tutor, request }: { tutor: PublicTutor; request: ReactNode }) {
  // Only approved tutors are public, so "Verified" is true for everyone on this page; availability is the tutor's own switch.
  const experience = tutor.yearsExperience ? `${tutor.yearsExperience} ${tutor.yearsExperience === 1 ? "year" : "years"} of tutoring experience` : null;
  const section = "grid gap-4 border-t border-hairline pt-8 sm:grid-cols-[10rem_1fr] sm:gap-10";
  const heading = "font-heading text-lg font-semibold tracking-tight text-foreground";
  const chip = "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium";
  return <div className="shell py-14 sm:py-20"><div className="grid grid-cols-1 gap-12 lg:grid-cols-[1fr_22rem] lg:gap-20"><div className="space-y-10">
    <header className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {tutor.avatarUrl ? <img src={tutor.avatarUrl} alt="" className="size-28 shrink-0 rounded-full object-cover sm:size-36"/> : <span aria-hidden className="flex size-28 shrink-0 items-center justify-center rounded-full bg-secondary text-4xl font-semibold sm:size-36">{initial(tutor)}</span>}
      <div className="min-w-0">
        <h1 className="display-lg">{tutor.fullName}</h1>
        {tutor.headline && <p className="mt-2 text-lg leading-snug text-muted-foreground">{tutor.headline}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className={`${chip} bg-primary/10 text-primary`}><HandShield size={14}/>Verified</span>
          <span className={`${chip} ${tutor.acceptingEnquiries ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}><span aria-hidden className={`size-1.5 rounded-full ${tutor.acceptingEnquiries ? "bg-emerald-500" : "bg-muted-foreground/60"}`}/>{tutor.acceptingEnquiries ? "Accepting enquiries" : "Not accepting enquiries"}</span>
          {tutor.location && <span className="text-sm text-muted-foreground">{tutor.location}</span>}
        </div>
      </div>
    </header>
    <div className={section}><h2 className={heading}>Teaches</h2><div className="space-y-4">
      <div className="space-y-2"><p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">Subjects</p>
        <ul className="flex flex-wrap gap-2">{tutor.subjects.map((subject) => <li key={subject} className="rounded-full bg-primary/10 px-4 py-1.5 text-sm font-semibold text-primary">{subjectLabel(subject)}</li>)}</ul></div>
      {tutor.boards.length > 0 && <div className="space-y-2"><p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">Exam boards</p>
        <ul className="flex flex-wrap gap-2">{tutor.boards.map((board) => <li key={board} className="rounded-full border border-border px-3.5 py-1 text-sm font-medium text-foreground/80">{boardLabel(board)}</li>)}</ul></div>}
    </div></div>
    {(tutor.qualifications || experience) && <div className={section}><h2 className={heading}>Education &amp; experience</h2><div className="space-y-3">{experience && <p className="font-medium">{experience}</p>}{tutor.qualifications && <p className="max-w-prose whitespace-pre-line leading-relaxed text-muted-foreground">{tutor.qualifications}</p>}</div></div>}
    {tutor.bio && <div className={section}><h2 className={heading}>About</h2><p className="max-w-prose whitespace-pre-line leading-relaxed text-muted-foreground">{tutor.bio}</p></div>}
  </div><aside className="h-fit rounded-3xl border border-border/70 bg-card p-7 shadow-md lg:sticky lg:top-24">
    <p className="font-heading text-3xl font-semibold tabular-nums">{pounds(tutor.hourlyRatePence)}<span className="text-base font-normal text-muted-foreground"> / hour</span></p>
    <p className="mt-1 text-sm text-muted-foreground">First lesson free</p>
    <h2 className="mt-6 font-heading text-lg font-semibold tracking-tight">Request a lesson</h2>
    {tutor.acceptingEnquiries
      ? <><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Later lessons are invoiced after completion.</p><div className="mt-5">{request}</div></>
      : <p className="mt-3 rounded-xl bg-muted p-4 text-sm leading-relaxed text-muted-foreground">{tutor.fullName.split(" ")[0]} isn’t accepting new enquiries right now. You can browse other tutors in the meantime.</p>}
  </aside></div></div>;
}
