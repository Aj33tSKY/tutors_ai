import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { HandArrowUpRight as ArrowUpRight } from "./hand-icons";
import { Reveal } from "./reveal";

/**
 * "All your lessons in one place": a static snapshot of the dashboard calendar, built from
 * the same classes as the real one (src/components/dashboard/sessions-view.tsx) so it reads as the
 * product. The lessons are made up and fixed; nothing here is interactive.
 */
const FIRST_HOUR = 15, HOURS = 6, ROW = 64;
const DAYS = [["Sun", 29], ["Mon", 30], ["Tue", 1], ["Wed", 2], ["Thu", 3], ["Fri", 4], ["Sat", 5]] as const;
type Lesson = { day: number; hour: number; name: string; tutor: string; done?: boolean };
const LESSONS: Lesson[] = [
  { day: 0, hour: 16, name: "Titrations", tutor: "Sofia Marin", done: true },
  { day: 1, hour: 16, name: "Circular motion", tutor: "Priya Shah", done: true },
  { day: 2, hour: 17, name: "Quadratic equations", tutor: "Daniel Reed" },
  { day: 4, hour: 18, name: "Organic mechanisms", tutor: "Sofia Marin" },
  { day: 5, hour: 16, name: "Circular motion", tutor: "Priya Shah" },
];
const hourLabel = (h: number) => `${h - 12} PM`;
const NOW_TOP = (17.2 - FIRST_HOUR) * ROW;

export function AllLessons() {
  return (
    <section className="landing-lessons" id="all-lessons" aria-labelledby="lessons-title">
      <div className="landing-shell">
        <Reveal className="landing-section-intro">
          <p className="landing-kicker">Everything in one place</p>
          <h2 id="lessons-title">All your lessons<br />in one place.</h2>
          <p>Upcoming lessons, past recordings and notes, and your tutors, together on one calendar.</p>
        </Reveal>
        <Reveal className="landing-lessons__window" delay={0.08}>
          <div className="landing-lessons__frame" aria-hidden="true">
            <div className="landing-lessons__main">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
                <span className="inline-flex h-9 items-center rounded-md border border-border px-4 text-sm font-medium">Today</span>
                <span className="flex items-center text-muted-foreground"><ChevronLeft className="size-5" /><ChevronRight className="size-5" /></span>
                <span className="mr-auto font-heading text-lg font-semibold">December 2026</span>
                <span className="inline-flex h-9 items-center gap-2 rounded-md border border-border pl-4 pr-3 text-sm font-medium">Week<ChevronDown className="size-4 text-muted-foreground" /></span>
              </div>
              <div className="landing-lessons__scroll">
                <div className="mt-4 overflow-hidden rounded-xl border border-hairline" style={{ minWidth: 640 }}>
                  <div className="grid border-b border-hairline bg-muted" style={{ gridTemplateColumns: "3.5rem repeat(7, minmax(0, 1fr))" }}>
                    <div />
                    {DAYS.map(([name, date]) => (
                      <div key={name} className="border-l border-hairline px-2 py-2 text-center">
                        <p className="text-[0.6875rem] font-medium tracking-[0.08em] text-muted-foreground uppercase">{name}</p>
                        <span className={`mx-auto mt-1 flex size-7 items-center justify-center rounded-full text-sm ${name === "Mon" ? "bg-brand font-semibold text-white" : ""}`}>{date}</span>
                      </div>
                    ))}
                  </div>
                  <div className="grid" style={{ gridTemplateColumns: "3.5rem repeat(7, minmax(0, 1fr))" }}>
                    <div className="relative" style={{ height: HOURS * ROW }}>
                      {Array.from({ length: HOURS }, (_, i) => (
                        <div key={i} className={`absolute left-0 w-full pr-2.5 text-right text-[0.65rem] text-muted-foreground ${i === 0 ? "" : "-translate-y-2"}`} style={{ top: i * ROW }}>{hourLabel(FIRST_HOUR + i)}</div>
                      ))}
                    </div>
                    {DAYS.map(([name], d) => (
                      <div key={name} className="relative border-l border-hairline bg-card" style={{ height: HOURS * ROW }}>
                        {Array.from({ length: HOURS }, (_, i) => <div key={i} className="absolute inset-x-0 border-t border-hairline/80" style={{ top: i * ROW }} />)}
                        {d === 1 && <div className="absolute z-20 inset-x-0 border-t-2 border-red-500" style={{ top: NOW_TOP }}><span className="absolute -left-1 -top-1.5 size-2.5 rounded-full bg-red-500" /></div>}
                        {LESSONS.filter((l) => l.day === d).map((l) => (
                          <span key={l.name + l.day} className={`absolute z-10 mx-1 block overflow-hidden rounded-md px-2 py-1.5 text-left shadow-md ${l.done ? "bg-muted text-foreground" : "bg-brand text-white"}`} style={{ top: (l.hour - FIRST_HOUR) * ROW + 1, height: ROW - 3, left: 0, right: 0 }}>
                            <span className="block text-xs font-semibold leading-4">{l.name}</span>
                            <span className="block truncate text-xs">{l.tutor}</span>
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
        <Reveal className="landing-lessons__cta" delay={0.12}>
          <Link className="landing-text-link" href="/tutors">Meet your next tutor <ArrowUpRight size={15} /></Link>
        </Reveal>
      </div>
    </section>
  );
}
