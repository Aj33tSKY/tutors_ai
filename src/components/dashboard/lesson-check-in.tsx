"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReportProblemButton, type SubmitReport } from "./report-problem";
import type { CalendarSession } from "../../../packages/contracts/src/models";

const REVIEW_HOURS = 24;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** Completed lessons still inside the student's 24 hour review window that they have not yet confirmed. */
export function lessonsToCheck(sessions: CalendarSession[], now = Date.now()) {
  return sessions.filter((s) => s.status === "completed" && !s.is_trial && !s.stripe_invoice_id && !s.student_confirmed_at && s.amount_gbp_pence
    && now < Date.parse(s.completed_at ?? s.end_time) + REVIEW_HOURS * 3_600_000)
    .sort((a, b) => b.start_time.localeCompare(a.start_time));
}

/** "How was your lesson?" for the student: say it went as agreed (the tutor can then invoice) or report a problem (the invoice is held). */
export function LessonCheckIn({ lessons, confirm, report }: { lessons: CalendarSession[]; confirm: (id: string) => Promise<{ error?: string }>; report: (id: string) => SubmitReport }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (!lessons.length) return null;
  return <section aria-labelledby="checkin-title" className="rounded-3xl border border-border bg-card p-6">
    <h2 id="checkin-title" className="font-heading text-lg font-semibold">How was your lesson?</h2>
    <p className="mt-1 text-sm text-muted-foreground">Your tutor can invoice a lesson 24 hours after it ends, or sooner once you confirm it went as agreed. If something was wrong, tell us and the invoice will be held while we look into it.</p>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    <ul className="mt-4 divide-y divide-border">
      {lessons.map((lesson) => <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0">
          <p className="font-medium">{lesson.lesson_name || "Lesson"} <span className="font-normal text-muted-foreground">with {lesson.counterpartName}</span></p>
          <p className="text-sm text-muted-foreground">{when(lesson.start_time)} · <strong className="font-semibold text-foreground">£{((lesson.amount_gbp_pence ?? 0) / 100).toFixed((lesson.amount_gbp_pence ?? 0) % 100 ? 2 : 0)}</strong></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy !== null} onClick={async () => { setBusy(lesson.id); setError(""); const result = await confirm(lesson.id); if (result.error) setError(result.error); setBusy(null); }}>
            {busy === lesson.id ? <Loader2 className="size-4 animate-spin" /> : "It went well"}
          </Button>
          <ReportProblemButton onSubmit={report(lesson.id)} />
        </div>
      </li>)}
    </ul>
  </section>;
}
