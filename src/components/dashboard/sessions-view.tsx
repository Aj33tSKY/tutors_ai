"use client";

import { AppLink as Link } from "@/components/navigation";
import { createContext, useContext, useActionState, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { HandPencil as Pencil } from "@/components/marketing/hand-icons";
import { HandCalendarPlus as CalendarPlus, HandChevronDown as ChevronDown, HandChevronLeft as ChevronLeft, HandChevronRight as ChevronRight, HandSearch as Search } from "@/components/marketing/hand-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { subjectLabel } from "@/lib/subjects";
import { calendarWindow, type CalendarWindow } from "@/lib/calendar-window";
import type { CalendarSession } from "@/lib/types";

type ActionState = { error?: string; success?: boolean };
type StateAction = (previous: ActionState, data: FormData) => Promise<ActionState>;
export type SessionsOperations = {
  cancelSessionAction: StateAction; markSessionCompleteAction: StateAction;
  sendSessionInvoiceAction: StateAction; updateSessionDetailsAction: StateAction;
  createTutorSessionAction: StateAction; markSessionUpcomingAction: (data: FormData) => Promise<void>;
  loadCalendarSessions: (from: string, to: string) => Promise<CalendarSession[]>;
};
const Operations = createContext<SessionsOperations | null>(null);
export const SessionsOperationsProvider = Operations.Provider;
function useOperations() {
  const value = useContext(Operations);
  if (!value) throw new Error("Calendar operations are not configured");
  return value;
}

type SessionRow = CalendarSession;
type CalendarView = "day" | "week" | "month";
const VIEWS: CalendarView[] = ["day", "week", "month"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FIRST_HOUR = 6;
const LAST_HOUR = 21;
const HOUR_HEIGHT = 64;
const QUARTER_HOUR_OPTIONS = Array.from({ length: 96 }, (_, index) => {
  const hours = Math.floor(index / 4);
  const minutes = (index % 4) * 15;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
});
const MOBILE_QUERY = "(max-width: 649px)";
function subscribeToViewport(change: () => void) {
  const query = window.matchMedia(MOBILE_QUERY);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
function isNarrowViewport() { return window.matchMedia(MOBILE_QUERY).matches; }
function isNarrowOnServer() { return false; }

function dateKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
function monthCells(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(month.getFullYear(), month.getMonth(), 1 - first.getDay());
  return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
}
// 12-hour with AM/PM, like Google Calendar — minutes only when they aren't
// zero, so a compact chip reads "8 AM" rather than "8:00 AM".
function timeLabel(value: string) {
  const date = new Date(value);
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: date.getMinutes() === 0 ? undefined : "2-digit", hour12: true });
}
function hourLabel(hour: number) {
  return new Date(2000, 0, 1, hour).toLocaleTimeString("en-US", { hour: "numeric", hour12: true });
}
function quarterHourLabel(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}
function addDays(date: Date, count: number) { return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count); }
function startOfWeek(date: Date) { return addDays(date, -date.getDay()); }
function dateTimeLocalValue(date: Date, time = "09:00") {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}T${time}`;
}
function localDateTimeValue(value: string) {
  const date = new Date(value);
  return dateTimeLocalValue(date, `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`);
}
function nextQuarterHour() {
  const next = new Date();
  next.setSeconds(0, 0);
  next.setMinutes(next.getMinutes() + (15 - (next.getMinutes() % 15)));
  return { date: next, time: `${String(next.getHours()).padStart(2, "0")}:${String(next.getMinutes()).padStart(2, "0")}` };
}
function rangeLabel(anchor: Date, view: CalendarView) {
  if (view === "month") return anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  if (view === "day") return anchor.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  // The week itself is obvious from the grid's own date headers, same as
  // Google Calendar's week view — the title only needs to say which month(s).
  const start = startOfWeek(anchor);
  const end = addDays(start, 6);
  if (start.getMonth() === end.getMonth()) return start.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const sameYear = start.getFullYear() === end.getFullYear();
  return `${start.toLocaleDateString("en-GB", { month: "long", year: sameYear ? undefined : "numeric" })} – ${end.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}`;
}

export function SessionsView({ sessions, initialRange, counterpartLabel = "Tutor", canMarkComplete = false, canSendInvoice = false, canCreateSession = false, students = [] }: { sessions: SessionRow[]; initialRange: CalendarWindow; counterpartLabel?: string; canMarkComplete?: boolean; canSendInvoice?: boolean; canCreateSession?: boolean; students?: { id: string; fullName: string }[] }) {
  const { loadCalendarSessions } = useOperations();
  const [query, setQuery] = useState("");
  const narrowViewport = useSyncExternalStore(subscribeToViewport, isNarrowViewport, isNarrowOnServer);
  const [chosenView, setView] = useState<CalendarView | null>(null);
  const view = chosenView ?? (narrowViewport ? "day" : "week");
  const [anchor, setAnchor] = useState(() => new Date());
  const [remote, setRemote] = useState<{ baseSessions: SessionRow[]; range: CalendarWindow; sessions: SessionRow[] } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<SessionRow | null>(null);
  const [newSessionStart, setNewSessionStart] = useState<{ date: Date; time: string } | null>(null);
  const wanted = calendarWindow(anchor);
  const wantedFrom = wanted.from;
  const wantedTo = wanted.to;
  const covers = (range: CalendarWindow) => range.from <= wanted.from && range.to >= wanted.to;
  const remoteCovers = remote?.baseSessions === sessions && covers(remote.range);
  const initialCovers = covers(initialRange);
  const availableSessions = useMemo(
    () => remoteCovers ? remote!.sessions : initialCovers ? sessions : [],
    [remoteCovers, remote, initialCovers, sessions],
  );

  useEffect(() => {
    if (remoteCovers || initialCovers) return;
    let active = true;
    loadCalendarSessions(wantedFrom, wantedTo)
      .then((loaded) => {
        if (!active) return;
        setRemote({ baseSessions: sessions, range: { from: wantedFrom, to: wantedTo }, sessions: loaded });
        setLoadError(false);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => { active = false; };
  }, [wantedFrom, wantedTo, remoteCovers, initialCovers, sessions, retry, loadCalendarSessions]);

  const visible = useMemo(() => availableSessions.filter((session) => {
    // Upcoming and completed sessions share the calendar, told apart by colour.
    const matchesName = session.counterpartName.toLowerCase().includes(query.trim().toLowerCase());
    return matchesName && session.status !== "cancelled";
  }), [query, availableSessions]);
  const byDay = useMemo(() => {
    const result = new Map<string, SessionRow[]>();
    visible.forEach((session) => {
      const key = dateKey(new Date(session.start_time));
      const day = result.get(key) ?? [];
      day.push(session);
      result.set(key, day);
    });
    result.forEach((day) => day.sort((a, b) => a.start_time.localeCompare(b.start_time)));
    return result;
  }, [visible]);
  const cells = monthCells(anchor);
  const today = dateKey(new Date());

  return <>
    <Card className="border-transparent shadow-none">
      <CardContent>
        {/* Laid out like Google Calendar: Today, previous/next and the period on the left; search and the view picker on the right. */}
        <div className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-3">
          {canCreateSession && <Button type="button" className="h-9 rounded-md px-4" onClick={() => setNewSessionStart(nextQuarterHour())}><CalendarPlus className="size-4" />New session</Button>}
          <Button type="button" variant="ghost" className="h-9 rounded-md border-border px-4" onClick={() => setAnchor(new Date())}>Today</Button>
          <div className="flex items-center"><Button type="button" size="icon-lg" variant="ghost" className="size-9" onClick={() => setAnchor(view === "month" ? new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1) : addDays(anchor, view === "week" ? -7 : -1))} aria-label={`Previous ${view}`}><ChevronLeft className="size-5" /></Button><Button type="button" size="icon-lg" variant="ghost" className="size-9" onClick={() => setAnchor(view === "month" ? new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1) : addDays(anchor, view === "week" ? 7 : 1))} aria-label={`Next ${view}`}><ChevronRight className="size-5" /></Button></div>
          <h3 className="mr-auto font-heading text-lg font-semibold">{rangeLabel(anchor, view)}</h3>
          {!remoteCovers && !initialCovers && !loadError && <span role="status" className="text-xs text-muted-foreground">Loading sessions…</span>}
          {loadError && <button type="button" onClick={() => { setLoadError(false); setRetry((value) => value + 1); }} className="text-xs text-destructive underline">Couldn&apos;t load sessions. Retry</button>}
          <label className="relative block"><Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${counterpartLabel.toLowerCase()}`} aria-label={`Search by ${counterpartLabel.toLowerCase()} name`} className="h-9 w-44 rounded-md pl-8" /></label>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="ghost" className="h-9 rounded-md border-border pr-3 pl-4 capitalize">{view}<ChevronDown className="size-4 text-muted-foreground" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36"><DropdownMenuRadioGroup value={view} onValueChange={(value) => setView(value as CalendarView)}>{VIEWS.map((option) => <DropdownMenuRadioItem key={option} value={option} className="py-2 pl-3 capitalize">{option}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent>
          </DropdownMenu>
        </div>
        {view === "month" ? <div className="overflow-x-auto"><div className="min-w-[700px] overflow-hidden rounded-xl border border-hairline">
          <div className="grid grid-cols-7 border-b border-hairline bg-muted/30">{WEEKDAYS.map((day) => <div key={day} className="px-2 py-2 text-center text-[0.6875rem] font-medium tracking-[0.08em] text-muted-foreground uppercase">{day}</div>)}</div>
          <div className="grid grid-cols-7">{cells.map((day) => {
            const inMonth = day.getMonth() === anchor.getMonth(); const key = dateKey(day); const daySessions = byDay.get(key) ?? [];
            return <div key={key} onClick={(event) => { if (canCreateSession && !(event.target as Element).closest("button")) setNewSessionStart({ date: day, time: "09:00" }); }} className={`min-h-28 border-r border-b border-hairline p-1.5 last:border-r-0 ${inMonth ? "bg-card" : "bg-muted/20 text-muted-foreground"} ${canCreateSession ? "cursor-pointer hover:bg-muted/30" : ""}`}>
              <span className={`mb-1 flex size-6 items-center justify-center rounded-full text-xs ${key === today ? "bg-brand font-semibold text-white" : ""}`}>{day.getDate()}</span>
              <div className="space-y-1">{daySessions.slice(0, 3).map((session) => <button key={session.id} type="button" onClick={() => setSelected(session)} className={`block w-full truncate rounded-md px-1.5 py-1 text-left text-xs font-medium shadow-sm transition-opacity hover:opacity-80 ${session.status === "completed" ? "bg-muted text-foreground" : "bg-brand text-white"}`}><span className={session.status === "completed" ? "mr-1 text-muted-foreground" : "mr-1 text-white/80"}>{timeLabel(session.start_time)}</span>{session.lesson_name || subjectLabel(session.subject)} · {session.counterpartName}</button>)}{daySessions.length > 3 && <button type="button" className="px-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setSelected(daySessions[3])}>+{daySessions.length - 3} more</button>}</div>
            </div>;
          })}</div>
        </div></div> : <TimeCalendar view={view} anchor={anchor} byDay={byDay} onSelect={setSelected} onEmptySlot={canCreateSession ? (date, time) => setNewSessionStart({ date, time }) : undefined} />}
        {visible.length === 0 && query && <p className="mt-4 text-center text-sm text-muted-foreground">No sessions match that {counterpartLabel.toLowerCase()}.</p>}
      </CardContent>
    </Card>
    <SessionDialog key={selected?.id ?? "none"} session={selected} open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)} counterpartLabel={counterpartLabel} canMarkComplete={canMarkComplete} canSendInvoice={canSendInvoice} />
    {canCreateSession && <NewSessionDialog key={newSessionStart ? dateTimeLocalValue(newSessionStart.date, newSessionStart.time) : "new-session"} open={Boolean(newSessionStart)} onOpenChange={(open) => !open && setNewSessionStart(null)} start={newSessionStart} students={students} />}
  </>;
}

/** How much of the day is visible without scrolling, matching Google Calendar's own fold. */
const VISIBLE_HOURS = 9;

function TimeCalendar({ view, anchor, byDay, onSelect, onEmptySlot }: { view: "day" | "week"; anchor: Date; byDay: Map<string, SessionRow[]>; onSelect: (session: SessionRow) => void; onEmptySlot?: (date: Date, time: string) => void }) {
  const [now, setNow] = useState(() => new Date());
  const scrollRef = useRef<HTMLDivElement>(null);
  // The header is a sibling above the scrolling grid, not a sticky element
  // inside it — simpler and avoids the sliver of the scrolled-away content
  // that sticky-over-rounded-corners can show for an instant while scrolling.
  // Its own vertical scrollbar narrows the grid by this many pixels, so the
  // header needs the same reserved width or its day columns drift out of
  // alignment with the grid's. 0 on the overlay scrollbars most of our users
  // have (macOS, touch), measured on the rest.
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const measure = () => setScrollbarWidth(container.offsetWidth - container.clientWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  // Open already scrolled to the current time, the way Google Calendar does,
  // instead of always starting at the first hour of the day.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const nowTop = ((now.getHours() * 60 + now.getMinutes() - FIRST_HOUR * 60) / 60) * HOUR_HEIGHT;
    container.scrollTop = Math.max(0, nowTop - HOUR_HEIGHT);
    // Only on mount: a user who has scrolled the grid themselves keeps that position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const days = view === "week" ? Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(anchor), index)) : [anchor];
  const totalHeight = (LAST_HOUR - FIRST_HOUR) * HOUR_HEIGHT;
  const nowDay = dateKey(now);
  const nowTop = ((now.getHours() * 60 + now.getMinutes() - FIRST_HOUR * 60) / 60) * HOUR_HEIGHT;
  const activeNow = nowTop >= 0 && nowTop <= totalHeight;
  const gridColumns = `3.5rem repeat(${days.length}, minmax(0, 1fr))`;
  return <div className="overflow-x-auto"><div className="overflow-hidden rounded-xl border border-hairline" style={{ minWidth: view === "week" ? 760 : undefined }}>
    {/* The day-of-week header is a plain sibling above the scrolling grid,
        not a sticky element inside it, so it is genuinely fixed rather than
        occasionally showing a sliver of whatever just scrolled past it. */}
    <div className="grid border-b border-hairline bg-muted" style={{ gridTemplateColumns: gridColumns, paddingRight: scrollbarWidth }}><div />{days.map((day) => <div key={dateKey(day)} className="border-l border-hairline px-2 py-2 text-center"><p className="text-[0.6875rem] font-medium tracking-[0.08em] text-muted-foreground uppercase">{day.toLocaleDateString("en-GB", { weekday: "short" })}</p><span className={`mx-auto mt-1 flex size-7 items-center justify-center rounded-full text-sm ${dateKey(day) === nowDay ? "bg-brand font-semibold text-white" : ""}`}>{day.getDate()}</span></div>)}</div>
    <div ref={scrollRef} className="overflow-y-auto" style={{ maxHeight: VISIBLE_HOURS * HOUR_HEIGHT }}>
      <div className="grid" style={{ gridTemplateColumns: gridColumns }}><div className="relative" style={{ height: totalHeight }}>{Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, index) => <div key={index} className={`absolute left-0 w-full pr-2.5 text-right text-[0.65rem] text-muted-foreground ${index === 0 ? "" : "-translate-y-2"}`} style={{ top: index * HOUR_HEIGHT }}>{hourLabel(FIRST_HOUR + index)}</div>)}</div>{days.map((day) => <div key={dateKey(day)} onClick={(event) => { if (!onEmptySlot || (event.target as Element).closest("button")) return; const offset = event.clientY - event.currentTarget.getBoundingClientRect().top; const minutes = Math.max(FIRST_HOUR * 60, Math.min(LAST_HOUR * 60 - 15, FIRST_HOUR * 60 + Math.round((offset / HOUR_HEIGHT) * 4) * 15)); onEmptySlot(day, `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`); }} className={`relative border-l border-hairline bg-card ${onEmptySlot ? "cursor-pointer" : ""}`} style={{ height: totalHeight }}>
        {Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, index) => <div key={index} className="absolute inset-x-0 border-t border-hairline/80" style={{ top: index * HOUR_HEIGHT }} />)}
        {dateKey(day) === nowDay && activeNow && <div className="pointer-events-none absolute z-20 inset-x-0 border-t-2 border-red-500" style={{ top: nowTop }}><span className="absolute -left-1 -top-1.5 size-2.5 rounded-full bg-red-500" /></div>}
        {(byDay.get(dateKey(day)) ?? []).map((session) => { const start = new Date(session.start_time); const end = new Date(session.end_time); const top = ((start.getHours() * 60 + start.getMinutes() - FIRST_HOUR * 60) / 60) * HOUR_HEIGHT; const height = Math.max(HOUR_HEIGHT - 3, ((end.getTime() - start.getTime()) / (60 * 60 * 1000)) * HOUR_HEIGHT - 3); if (top < -HOUR_HEIGHT || top > totalHeight) return null; return <button key={session.id} type="button" onClick={() => onSelect(session)} className={`absolute z-10 mx-1 block overflow-hidden rounded-md px-2 py-1.5 text-left shadow-md transition-opacity hover:opacity-80 ${session.status === "completed" ? "bg-muted text-foreground" : "bg-brand text-white"}`} style={{ top: Math.max(0, top + 1), height: Math.min(height, totalHeight - Math.max(0, top) - 2), left: 0, right: 0 }}><span className="block truncate text-xs font-semibold">{session.lesson_name || subjectLabel(session.subject)}</span><span className="block truncate text-xs">{session.counterpartName}</span><span className={`block text-[0.65rem] ${session.status === "completed" ? "text-muted-foreground" : "text-white/80"}`}>{timeLabel(session.start_time)}</span></button>; })}
      </div>)}</div>
    </div>
  </div></div>;
}

function NewSessionDialog({ open, onOpenChange, start, students }: { open: boolean; onOpenChange: (open: boolean) => void; start: { date: Date; time: string } | null; students: { id: string; fullName: string }[] }) {
  const { createTutorSessionAction } = useOperations();
  const [state, action, pending] = useActionState(createTutorSessionAction, {});
  const defaultStart = start ? dateTimeLocalValue(start.date, start.time) : dateTimeLocalValue(new Date());
  const [selectedDate, setSelectedDate] = useState(defaultStart.slice(0, 10));
  const [selectedTime, setSelectedTime] = useState(defaultStart.slice(11, 16));
  const selectedDateTime = `${selectedDate}T${selectedTime}`;
  const utcOffsetMinutes = -new Date(selectedDateTime).getTimezoneOffset();
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<{ id: string; fullName: string } | null>(null);
  const [scheduleType, setScheduleType] = useState<"single" | "weekly">("single");
  const matchingStudents = useMemo(() => students.filter((student) => student.fullName.toLocaleLowerCase().includes(studentSearch.trim().toLocaleLowerCase())).slice(0, 6), [studentSearch, students]);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-lg p-6"><DialogHeader><DialogTitle>New session</DialogTitle><DialogDescription>Give the session a clear name so it is easy to find later.</DialogDescription></DialogHeader>
    {students.length ? <form action={action} className="grid gap-4">
      <div className="relative grid gap-1.5 text-sm font-medium"><label htmlFor="session-student">Student</label><Input id="session-student" value={selectedStudent?.fullName ?? studentSearch} onChange={(event) => { setSelectedStudent(null); setStudentSearch(event.target.value); }} placeholder="Type a student’s name" autoComplete="off" />
        <input type="hidden" name="student_id" value={selectedStudent?.id ?? ""} />
        {!selectedStudent && studentSearch.trim() && <div className="absolute top-full z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-lg">{matchingStudents.length ? matchingStudents.map((student) => <button key={student.id} type="button" onClick={() => { setSelectedStudent(student); setStudentSearch(""); }} className="block w-full rounded-sm px-3 py-2 text-left text-sm font-normal hover:bg-muted">{student.fullName}</button>) : <p className="px-3 py-2 text-sm font-normal text-muted-foreground">No matching students.</p>}</div>}
      </div>
      <label className="grid gap-1.5 text-sm font-medium">Session name<Input name="lesson_name" required maxLength={120} placeholder="e.g. Algebra: quadratic equations practice" /></label>
      <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Date<Input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} required /></label><label className="grid gap-1.5 text-sm font-medium">Start time<select value={selectedTime} onChange={(event) => setSelectedTime(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">{QUARTER_HOUR_OPTIONS.map((time) => <option key={time} value={time}>{quarterHourLabel(time)}</option>)}</select><input type="hidden" name="start_time" value={selectedDateTime} /><input type="hidden" name="utc_offset_minutes" value={utcOffsetMinutes} /></label></div>
      <label className="grid gap-1.5 text-sm font-medium">Duration<select name="duration_hours" defaultValue="1" className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"><option value="1">1 hour</option><option value="2">2 hours</option><option value="3">3 hours</option></select></label>
      <div className="grid gap-1.5"><span className="text-sm font-medium">Schedule</span><div className="flex rounded-md border border-hairline p-0.5"><button type="button" onClick={() => setScheduleType("single")} className={`flex-1 rounded-sm px-3 py-2 text-sm ${scheduleType === "single" ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}>Single session</button><button type="button" onClick={() => setScheduleType("weekly")} className={`flex-1 rounded-sm px-3 py-2 text-sm ${scheduleType === "weekly" ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}>Weekly recurring</button></div><input type="hidden" name="schedule_type" value={scheduleType} />
        {scheduleType === "weekly" && <label className="mt-1 grid gap-1.5 text-sm font-medium">Repeat weekly for<select name="recurrence_count" defaultValue="4" className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">{Array.from({ length: 11 }, (_, index) => index + 2).map((count) => <option key={count} value={count}>{count} sessions</option>)}</select></label>}
        {scheduleType === "single" && <input type="hidden" name="recurrence_count" value="2" />}
      </div>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.success ? <p className="text-sm text-emerald-700">Session created — it is now on both calendars.</p> : <Button type="submit" size="md" disabled={pending || !selectedStudent}>{pending ? "Creating…" : "Create session"}</Button>}
    </form> : <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">You can create a session once you have a student.</p>}
  </DialogContent></Dialog>;
}

function SessionDialog({ session, open, onOpenChange, counterpartLabel, canMarkComplete, canSendInvoice }: { session: SessionRow | null; open: boolean; onOpenChange: (open: boolean) => void; counterpartLabel: string; canMarkComplete: boolean; canSendInvoice: boolean }) {
  const { updateSessionDetailsAction, sendSessionInvoiceAction } = useOperations();
  const [editing, setEditing] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [confirmingComplete, setConfirmingComplete] = useState(false);
  const [confirmingMoveToUpcoming, setConfirmingMoveToUpcoming] = useState(false);
  const [detailsState, detailsAction, detailsPending] = useActionState(updateSessionDetailsAction, {});
  const [invoiceState, invoiceAction, invoicePending] = useActionState(sendSessionInvoiceAction, {});
  const initialEditDateTime = localDateTimeValue(session?.start_time ?? new Date().toISOString());
  const [editedDate, setEditedDate] = useState(initialEditDateTime.slice(0, 10));
  const [editedTime, setEditedTime] = useState(initialEditDateTime.slice(11, 16));
  const editedDateTime = `${editedDate}T${editedTime}`;
  const utcOffsetMinutes = -new Date(editedDateTime).getTimezoneOffset();
  useEffect(() => {
    if (detailsState.success) onOpenChange(false);
  }, [detailsState.success, onOpenChange]);
  if (!session) return null;
  const completed = session.status === "completed";
  const name = session.lesson_name || subjectLabel(session.subject);
  const canEdit = canMarkComplete && !completed;
  return <><Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-md p-6"><DialogHeader><div className="flex items-center gap-2"><DialogTitle>{name}</DialogTitle>{canEdit && !editing && <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={() => setEditing(true)}><Pencil className="size-3.5" /> Edit</Button>}</div><DialogDescription>{new Date(session.start_time).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true }).replace(/am|pm/, (period) => period.toUpperCase())} · {counterpartLabel}: <Link href={`/dashboard/messages/${session.counterpartId}`} className="font-medium text-foreground hover:underline">{session.counterpartName}</Link></DialogDescription></DialogHeader>
    <div className="flex items-center gap-2"><Badge variant={completed ? "secondary" : "default"} className="capitalize">{session.status}</Badge>{session.is_trial && <Badge variant="outline">Free trial</Badge>}{session.stripe_invoice_id && <Badge variant="outline">Invoice sent</Badge>}</div>
    {editing && <form action={detailsAction} className="grid gap-3 rounded-lg border border-hairline p-3"><input type="hidden" name="booking_id" value={session.id} /><label className="grid gap-1.5 text-sm font-medium">Session name<Input name="lesson_name" defaultValue={session.lesson_name ?? ""} placeholder={subjectLabel(session.subject)} autoFocus required /></label><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Date<Input type="date" value={editedDate} onChange={(event) => setEditedDate(event.target.value)} required /></label><label className="grid gap-1.5 text-sm font-medium">Start time<select value={editedTime} onChange={(event) => setEditedTime(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">{QUARTER_HOUR_OPTIONS.map((time) => <option key={time} value={time}>{quarterHourLabel(time)}</option>)}</select><input type="hidden" name="start_time" value={editedDateTime} /><input type="hidden" name="utc_offset_minutes" value={utcOffsetMinutes} /></label></div>{session.started_at && <p className="text-xs text-muted-foreground">This changes the planned resume time only; the original start, recording, and transcript stay intact.</p>}<div className="flex gap-2"><Button type="submit" size="sm" disabled={detailsPending}>{detailsPending ? "Saving…" : "Save changes"}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button></div>{detailsState.error && <p className="text-xs text-destructive">{detailsState.error}</p>}{detailsState.success && <p className="text-xs text-emerald-700">Saved.</p>}</form>}
    <div className="grid gap-2 border-t border-hairline pt-4"><Button asChild><Link href={completed ? `/dashboard/student/bookings/${session.id}` : `/session/${session.id}`}>{completed ? "View session" : session.started_at ? "Resume session" : "Start session"}</Link></Button>{canMarkComplete && !completed && Boolean(session.started_at) && <Button type="button" className="w-full" variant="secondary" onClick={() => setConfirmingComplete(true)}>Mark complete</Button>}{canMarkComplete && !completed && !session.started_at && <Button type="button" className="w-full" variant="destructive" onClick={() => setConfirmingCancel(true)}>Cancel session</Button>}{canMarkComplete && completed && <Button type="button" className="w-full" variant="outline" onClick={() => setConfirmingMoveToUpcoming(true)}>Move to upcoming</Button>}{canSendInvoice && completed && !session.is_trial && !session.stripe_invoice_id && (session.amount_gbp_pence ? <form action={invoiceAction}><input type="hidden" name="booking_id" value={session.id} /><Button type="submit" className="w-full" variant="secondary" disabled={invoicePending}>{invoicePending ? "Sending…" : "Send invoice"}</Button>{invoiceState.error && <p role="alert" className="mt-1 text-xs text-destructive">{invoiceState.error}</p>}</form> : <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">This session has no price recorded, so it cannot be invoiced.</p>)}</div>
  </DialogContent></Dialog>
  <CancelSessionDialog session={session} open={confirmingCancel} onOpenChange={setConfirmingCancel} />
  <MarkCompleteDialog session={session} open={confirmingComplete} onOpenChange={setConfirmingComplete} onCompleted={() => onOpenChange(false)} />
  <MoveToUpcomingDialog session={session} open={confirmingMoveToUpcoming} onOpenChange={setConfirmingMoveToUpcoming} /></>;
}

function CancelSessionDialog({ session, open, onOpenChange }: { session: SessionRow; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { cancelSessionAction } = useOperations();
  const [state, action, pending] = useActionState(cancelSessionAction, {});
  const isRecurring = Boolean(session.recurrence_rule);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-md p-6"><DialogHeader><DialogTitle>Cancel this session?</DialogTitle><DialogDescription>This cannot be undone. The student will no longer see the cancelled session on their calendar.</DialogDescription></DialogHeader><form action={action} className="grid gap-4"><input type="hidden" name="booking_id" value={session.id} />{isRecurring && <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="cancel_series" className="mt-0.5 size-4 accent-foreground" /><span>Cancel this and all future sessions in this recurring series.</span></label>}{state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}{state.success ? <p className="text-sm text-emerald-700">Session cancelled.</p> : <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Keep session</Button><Button type="submit" variant="destructive" disabled={pending}>{pending ? "Cancelling…" : "Cancel session"}</Button></div>}</form></DialogContent></Dialog>;
}

function MarkCompleteDialog({ session, open, onOpenChange, onCompleted }: { session: SessionRow; open: boolean; onOpenChange: (open: boolean) => void; onCompleted: () => void }) {
  const { markSessionCompleteAction } = useOperations();
  const [state, action, pending] = useActionState(markSessionCompleteAction, {});
  useEffect(() => {
    if (state.success) onCompleted();
    // onCompleted is a fresh closure each render (it calls the parent's
    // setState); only state.success marks an actual new result to react to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.success]);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-md p-6"><DialogHeader><DialogTitle>Mark this session complete?</DialogTitle><DialogDescription>The student will be able to review and play back the recording right away. Once it finishes processing, this also kicks off the AI session notes and transcript — that can take a few minutes.</DialogDescription></DialogHeader><form action={action} className="grid gap-4"><input type="hidden" name="booking_id" value={session.id} />{state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}<div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Not yet</Button><Button type="submit" disabled={pending}>{pending ? "Completing…" : "Mark complete"}</Button></div></form></DialogContent></Dialog>;
}

function MoveToUpcomingDialog({ session, open, onOpenChange }: { session: SessionRow; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { markSessionUpcomingAction } = useOperations();
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-md p-6"><DialogHeader><DialogTitle>Move this session back to upcoming?</DialogTitle><DialogDescription>This clears its AI-generated session notes and talk-time stats, including any edits you’ve saved to them — they’ll be regenerated from the recording the next time this session is marked complete. The recording and transcript themselves are kept.</DialogDescription></DialogHeader><form action={markSessionUpcomingAction} className="grid gap-4"><input type="hidden" name="booking_id" value={session.id} /><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Keep as completed</Button><Button type="submit" variant="destructive">Move to upcoming</Button></div></form></DialogContent></Dialog>;
}
