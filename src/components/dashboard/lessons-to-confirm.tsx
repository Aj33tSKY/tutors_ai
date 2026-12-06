"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UnconfirmedLesson } from "../../../packages/contracts/src/scheduling";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const hours = (lesson: UnconfirmedLesson) => Math.max(1, Math.round((Date.parse(lesson.endTime) - Date.parse(lesson.startTime)) / 3_600_000));
const pounds = (pence: number) => `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;

export type LessonDecision = (id: string, kind: "accept" | "decline", series: boolean) => Promise<{ error?: string }>;

/**
 * Lessons a tutor has proposed that the student has not yet agreed to. A lesson cannot start until it is confirmed, and the price shown here is the price
 * that will be invoiced after the lesson. A weekly series can be confirmed (or declined) in one go.
 */
export function LessonsToConfirm({ lessons, decide }: { lessons: UnconfirmedLesson[]; decide: LessonDecision }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (!lessons.length) return null;
  const inSeries = (lesson: UnconfirmedLesson) => lesson.seriesId ? lessons.filter((other) => other.seriesId === lesson.seriesId).length : 0;
  const act = async (lesson: UnconfirmedLesson, kind: "accept" | "decline", series: boolean) => {
    setBusy(`${lesson.id}:${kind}:${series}`); setError("");
    const result = await decide(lesson.id, kind, series);
    if (result.error) setError(result.error);
    setBusy(null);
  };
  return <section aria-labelledby="confirm-title" className="rounded-3xl border border-primary/25 bg-primary/5 p-6">
    <h2 id="confirm-title" className="font-heading text-lg font-semibold">Confirm your lessons</h2>
    <p className="mt-1 text-sm text-muted-foreground">Your tutor has proposed {lessons.length === 1 ? "this lesson" : "these lessons"}. A lesson cannot start until you confirm it. You will be invoiced the price shown after it takes place, and you can cancel a confirmed lesson up to 24 hours before it starts.</p>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    <ul className="mt-4 divide-y divide-border">
      {lessons.map((lesson) => {
        const weeks = inSeries(lesson);
        return <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="font-medium">{lesson.lessonName || lesson.subject || "Lesson"} <span className="font-normal text-muted-foreground">with {lesson.tutorName}</span></p>
            <p className="text-sm text-muted-foreground">{when(lesson.startTime)} · {hours(lesson)} {hours(lesson) === 1 ? "hour" : "hours"} · <strong className="font-semibold text-foreground">{pounds(lesson.amountPence)}</strong></p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy !== null} onClick={() => act(lesson, "accept", false)}>{busy === `${lesson.id}:accept:false` ? <Loader2 className="size-4 animate-spin" /> : "Confirm"}</Button>
            {weeks > 1 && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => act(lesson, "accept", true)}>Confirm all {weeks} weeks</Button>}
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => act(lesson, "decline", false)}>Decline</Button>
          </div>
        </li>;
      })}
    </ul>
  </section>;
}
