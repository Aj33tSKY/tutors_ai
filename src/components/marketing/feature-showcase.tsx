"use client";

import { useState } from "react";
import { ArrowUpRight, FileText, Maximize, Pause, Pencil, Send, SkipForward, Sparkles, Video, Volume2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Reveal } from "./reveal";

const CHAPTERS = [
  { label: "In the lesson", title: "A moment of understanding.", body: "A good explanation makes a difficult idea feel simple. Your lesson recording gives you a way back to the tutor’s own words." },
  { label: "After the lesson", title: "The useful parts, kept together.", body: "A lesson recap gathers what you covered, the things that clicked, and what needs another look. Your tutor can edit the notes." },
  { label: "When you revise", title: "Pick up where you left off.", body: "Ask a follow-up question. When your lesson transcripts are available, Revision AI can draw on your tutor’s explanations and methods." },
];

export function FeatureShowcase() {
  const [chapter, setChapter] = useState(0);
  return (
    <section className="landing-memory" id="lesson-memory" aria-labelledby="memory-title">
      <div className="landing-shell">
        <Reveal className="landing-section-intro">
          <p className="landing-kicker">A spark worth keeping</p>
          <h2 id="memory-title">A great lesson shouldn’t<br />end when the call does.</h2>
          <p>From the first explanation to the night before your exam.<br className="landing-desktop-break" /> The same lesson, still working for you.</p>
        </Reveal>
        <div className="landing-memory__layout">
          <div className="landing-memory__chapters" role="tablist" aria-label="Follow a lesson through time" aria-orientation="vertical">
            {CHAPTERS.map((item, index) => (
              <button type="button" key={item.label} role="tab" id={`memory-tab-${index}`} aria-controls="memory-example" aria-selected={chapter === index} onClick={() => setChapter(index)} onKeyDown={event => {
                if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === "Home" ? 0 : event.key === "End" ? CHAPTERS.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + CHAPTERS.length) % CHAPTERS.length;
                setChapter(next);
                document.getElementById(`memory-tab-${next}`)?.focus();
              }} tabIndex={chapter === index ? 0 : -1}>
                <span className="landing-memory__number">0{index + 1}</span>
                <span><small>{item.label}</small><strong>{item.title}</strong><span className="landing-memory__chapter-body">{item.body}</span></span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div id="memory-example" role="tabpanel" aria-labelledby={`memory-tab-${chapter}`} className="landing-memory__stage" tabIndex={0}>
            <div className="landing-memory__context"><span><span className="landing-memory__dot" /> A-Level Physics</span><span>One lesson. Three useful moments.</span></div>
            <div className="landing-memory__artifact landing-memory__artifact--app" key={chapter}>
              {chapter < 2 && (
                <header className="mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-heading text-xl font-semibold tracking-tight">Circular motion</h3>
                    <Badge variant="secondary">Completed</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">Tuesday 18 November 2025, 17:00 · A-Level Physics</p>
                </header>
              )}
              {chapter === 0 && <>
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Video className="size-4 text-brand-strong" /> Session recording</CardTitle>
                    <CardAction><span className="inline-flex h-7 items-center rounded-md px-2.5 text-muted-foreground"><Maximize className="size-4" /></span></CardAction>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black" aria-hidden="true">
                      <svg viewBox="0 0 320 180" className="h-full w-full">
                        <circle cx="160" cy="92" r="52" fill="none" stroke="#ffffff55" strokeWidth="1.5" strokeDasharray="3 4" />
                        <circle cx="160" cy="40" r="6" fill="#a98bf5" />
                        <path d="M160 40 L204 40" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" /><path d="M204 40 l-7 -4 m7 4 l-7 4" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none" />
                        <path d="M160 40 L160 76" stroke="#a98bf5" strokeWidth="2" strokeLinecap="round" /><path d="M160 76 l-4 -7 m4 7 l4 -7" stroke="#a98bf5" strokeWidth="2" strokeLinecap="round" fill="none" />
                        <text x="212" y="44" fill="#ffffffcc" fontSize="10">v</text><text x="168" y="78" fill="#cdb9ff" fontSize="10">F</text>
                      </svg>
                      <span className="absolute left-2.5 top-2.5 rounded-md bg-white/10 px-2 py-1 text-[10px] text-white/80">Screen share 1</span>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2" aria-hidden="true">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-background"><Pause className="size-4" /></span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">12:48 / 52:10</span>
                      <div className="relative min-w-0 flex-1 py-2">
                        <div className="relative h-1.5 rounded-full bg-muted">
                          <div className="absolute inset-y-0 rounded-full bg-brand/45" style={{ left: "18%", width: "30%" }} />
                          <div className="absolute inset-0" style={{ clipPath: "inset(0 75% 0 0)" }}>
                            <div className="absolute inset-0 rounded-full bg-foreground/55" />
                            <div className="absolute inset-y-0 rounded-full bg-brand" style={{ left: "18%", width: "30%" }} />
                          </div>
                          <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground shadow" style={{ left: "25%" }} />
                        </div>
                      </div>
                      <SkipForward className="size-4 shrink-0 text-muted-foreground" />
                      <span className="shrink-0 rounded-md px-1.5 py-1 text-xs tabular-nums text-muted-foreground">1×</span>
                      <Volume2 className="size-4 shrink-0 text-muted-foreground" />
                    </div>
                  </CardContent>
                </Card>
                <div className="mt-4 rounded-2xl border border-border bg-card px-5 py-4 shadow-sm">
                  <p className="font-heading text-sm font-semibold">Full transcript</p>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground"><span className="font-medium text-foreground">12:41 Tutor.</span> The magnetic force changes <mark className="rounded bg-brand/15 px-0.5 text-foreground">direction, not the particle’s speed.</mark> <span className="font-medium text-foreground">12:48 Student.</span> Oh, so it can accelerate without getting any faster!</p>
                </div>
              </>}
              {chapter === 1 && (
                <Card className="max-h-[27rem]">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2"><FileText className="size-4 text-brand-strong" /> Session notes</CardTitle>
                    <CardAction><span className="inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[0.8rem] font-medium"><Pencil className="size-3.5" /> Edit</span></CardAction>
                  </CardHeader>
                  <CardContent className="min-h-0 flex-1 overflow-hidden">
                    <h3 className="font-heading text-base font-semibold">Session Goals</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">Understand why a particle moving at constant speed in a circle is still accelerating.</p>
                    <h3 className="mt-6 font-heading text-base font-semibold">What We Covered</h3>
                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-muted-foreground">
                      <li>Speed is a scalar; velocity includes direction.</li>
                      <li>The magnetic force acts at right angles to the motion, so it only changes direction.</li>
                    </ul>
                    <h3 className="mt-6 font-heading text-base font-semibold">Key Breakthrough</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">You explained in your own words that <strong className="font-semibold text-foreground">acceleration can mean a change in direction</strong>, even when speed stays the same.</p>
                    <h3 className="mt-6 font-heading text-base font-semibold">Next Steps</h3>
                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-muted-foreground">
                      <li>Explain why the speed of the particle does not change.</li>
                    </ul>
                  </CardContent>
                </Card>
              )}
              {chapter === 2 && (
                <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
                  <div className="flex items-center gap-3 border-b border-border/70 pb-4">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand-strong"><Sparkles className="size-4" /></span>
                    <div><h3 className="font-heading text-lg font-semibold">Revision Assistant</h3><p className="eyebrow mt-1">Grounded in your own session transcripts</p></div>
                  </div>
                  <div className="space-y-4 py-6">
                    <div className="flex justify-end"><div className="max-w-[80%] rounded-2xl bg-secondary px-4 py-2.5 text-sm leading-relaxed text-foreground">Why is there acceleration if the speed is constant?</div></div>
                    <div className="flex gap-3">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand-strong"><Sparkles className="size-3.5" /></span>
                      <div className="max-w-[85%] pt-0.5 text-sm leading-relaxed text-foreground">In your circular motion lesson, your tutor separated speed from velocity. Speed tells you how fast; velocity includes direction. The direction keeps changing, so the velocity changes too, and that change is acceleration.</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 border-t border-border/70 pt-4" aria-hidden="true">
                    <span className="flex min-h-12 flex-1 items-center rounded-2xl border border-input bg-background px-4 text-sm text-muted-foreground">Ask about your lessons…</span>
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Send className="size-4" /></span>
                  </div>
                </div>
              )}
            </div>
            <p className="landing-memory__example-label">An example of how one lesson can support your revision.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
