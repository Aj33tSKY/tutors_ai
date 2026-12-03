"use client";

import { useRef, useState, type ReactNode } from "react";
import { AppLink } from "@/components/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { HandCheck, HandShield } from "@/components/marketing/hand-icons";
import { EXAM_BOARDS, SUBJECTS } from "../../../packages/contracts/src/subjects";
import type { ExamBoard, StemSubject } from "../../../packages/contracts/src/models";
import type { OwnTutorProfile, TutorProfileInput } from "../../../packages/contracts/src/tutors";
import { AvatarCropper, type CropResult } from "./avatar-cropper";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RATE_MAX_PENCE, RATE_MIN_PENCE } from "../../../packages/contracts/src/tutors";

type Props = {
  profile: OwnTutorProfile; tutorId: string;
  onSave: (input: TutorProfileInput) => Promise<void>;
  onPhoto: (photo: CropResult) => Promise<void>;
  /** The weekly availability section, rendered by the host so it keeps its own data and actions. */
  availability: ReactNode;
};

function Counter({ value, max }: { value: string; max: number }) {
  return <span className={`text-xs tabular-nums ${value.length > max * 0.95 ? "text-destructive" : "text-muted-foreground"}`}>{value.length}/{max}</span>;
}

/** A tutor's own public profile: photo, words, what they teach and when. Verification is shown but can only be changed by the platform. */
const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

export function TutorProfileEditor({ profile, tutorId, onSave, onPhoto, availability }: Props) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [rate, setRate] = useState((profile.hourlyRatePence / 100).toFixed(2));
  const [confirming, setConfirming] = useState<TutorProfileInput | null>(null);
  const [reframe, setReframe] = useState(false);
  const [accepting, setAccepting] = useState(profile.acceptingEnquiries);
  const [headline, setHeadline] = useState(profile.headline ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [location, setLocation] = useState(profile.location ?? "");
  const [qualifications, setQualifications] = useState(profile.qualifications ?? "");
  const [years, setYears] = useState(profile.yearsExperience === null ? "" : String(profile.yearsExperience));
  const [subjects, setSubjects] = useState<StemSubject[]>(profile.subjects);
  const [boards, setBoards] = useState<ExamBoard[]>(profile.boards);
  const [state, setState] = useState<{ kind: "idle" | "saving" | "saved" | "error"; message?: string }>({ kind: "idle" });
  const [picked, setPicked] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [photoSaved, setPhotoSaved] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const toggle = <T,>(list: T[], value: T, set: (next: T[]) => void) => set(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  const initial = fullName.trim().charAt(0).toUpperCase() || "T";

  /** Checks the form, and asks "are you sure?" before a name or hourly-rate change is sent (the server insists on the confirmation too). */
  function save(event: React.FormEvent) {
    event.preventDefault();
    const yearsNumber = years.trim() === "" ? null : Number(years);
    if (yearsNumber !== null && (!Number.isInteger(yearsNumber) || yearsNumber < 0 || yearsNumber > 60)) { setState({ kind: "error", message: "Years of experience must be a whole number from 0 to 60." }); return; }
    const pence = Math.round(Number(rate) * 100);
    if (!Number.isFinite(pence) || rate.trim() === "" || pence < RATE_MIN_PENCE || pence > RATE_MAX_PENCE) { setState({ kind: "error", message: `Your hourly rate must be between ${pounds(RATE_MIN_PENCE)} and ${pounds(RATE_MAX_PENCE)}.` }); return; }
    if (fullName.replace(/\s+/g, " ").trim().length < 2) { setState({ kind: "error", message: "Enter your name (at least 2 characters)." }); return; }
    if (/[<>]/.test(fullName + headline + location)) { setState({ kind: "error", message: "Please remove < and > characters." }); return; }
    const input: TutorProfileInput = { fullName, headline, bio, location, qualifications, yearsExperience: yearsNumber, subjects, boards, hourlyRatePence: pence, acceptingEnquiries: accepting };
    const sensitive = fullName.replace(/\s+/g, " ").trim() !== profile.fullName || pence !== profile.hourlyRatePence;
    if (sensitive) setConfirming(input); else void send(input);
  }
  async function send(input: TutorProfileInput) {
    setState({ kind: "saving" });
    try { await onSave(input); setState({ kind: "saved" }); }
    catch (cause) { setState({ kind: "error", message: cause instanceof Error ? cause.message : "We couldn’t save your profile. Please try again." }); }
  }
  async function adjustFraming() {
    setPhotoError("");
    try {
      const response = await fetch(profile.avatarOriginalUrl!);
      if (!response.ok) throw new Error("fetch");
      const blob = await response.blob();
      setReframe(true); setPicked(new File([blob], "photo", { type: blob.type }));
    } catch { setPhotoError("We couldn’t open your saved photo. Choose it again with “Change photo”."); }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="display-md">My profile</h2>
        <p className="mt-1 text-sm text-muted-foreground">This is what students see on your public page.</p>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-6">
          {profile.avatarUrl
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={profile.avatarUrl} alt="Your profile photo" className="size-24 rounded-full object-cover" />
            : <span aria-hidden="true" className="grid size-24 place-items-center rounded-full bg-secondary text-3xl font-semibold">{initial}</span>}
          <div className="min-w-0 flex-1 space-y-2">
            <p className="font-medium">{fullName}</p>
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileInput} type="file" accept="image/*" className="sr-only" aria-label="Choose a profile photo" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setPhotoError(""); setPhotoSaved(false); setReframe(false); setPicked(file); } event.target.value = ""; }} />
              <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>{profile.avatarUrl ? "Change photo" : "Add a photo"}</Button>
              {profile.avatarOriginalUrl && <Button type="button" variant="ghost" size="sm" onClick={adjustFraming}>Adjust framing</Button>}
              {photoSaved && <span role="status" className="flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-300"><HandCheck size={16} /> Photo updated</span>}
            </div>
            <p className="text-xs text-muted-foreground">A clear, friendly head-and-shoulders photo works best. You’ll frame it in a circle first. Your full photo is kept privately so you can adjust the framing later; only the circle is shown to students.</p>
            {photoError && <p role="alert" className="text-sm text-destructive">{photoError}</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3">
          <span className="grid size-9 place-items-center rounded-full bg-primary/15 text-primary"><HandShield size={20} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Verification {profile.verified ? <Badge variant="secondary" className="ml-1">DBS checked</Badge> : <Badge variant="outline" className="ml-1">Awaiting review</Badge>}</p>
            <p className="text-xs text-muted-foreground">{profile.verified ? "Our team has checked your identity and safeguarding evidence. Only the platform can change this." : "Your profile appears in search once our team has reviewed it. Only the platform can change this."}</p>
          </div>
          {profile.verified && <Button asChild variant="outline" size="sm"><AppLink href={`/tutors/${tutorId}`}>View public profile</AppLink></Button>}
        </CardContent>
      </Card>

      <form onSubmit={save} className="space-y-6">
        <Card>
          <CardContent className="flex flex-wrap items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Enquiries from new students</p>
              <p className="text-xs text-muted-foreground">{accepting ? "Students can request a lesson with you." : "Your profile stays visible, but students can’t request new lessons. Requests you already have are unaffected."}</p>
            </div>
            <button type="button" role="switch" aria-checked={accepting} aria-label="Accepting enquiries" onClick={() => setAccepting(!accepting)}
              className="inline-flex items-center gap-3 rounded-full border border-border px-1.5 py-1.5 pr-4 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-primary/10">
              <span aria-hidden="true" className={`relative h-6 w-11 rounded-full transition-colors ${accepting ? "bg-primary" : "bg-muted-foreground/40"}`}>
                <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${accepting ? "left-[1.375rem]" : "left-0.5"}`} />
              </span>
              {accepting ? "Accepting enquiries" : "Not accepting enquiries"}
            </button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>About you</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-[1fr_11rem]">
              <div className="space-y-1.5">
                <Label htmlFor="full_name">Name</Label>
                <Input id="full_name" value={fullName} maxLength={100} autoComplete="name" onChange={(event) => setFullName(event.target.value)} />
                <p className="text-xs text-muted-foreground">Shown on your public page. We’ll ask you to confirm if you change it.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rate">Hourly rate (£)</Label>
                <Input id="rate" type="number" inputMode="decimal" min={RATE_MIN_PENCE / 100} max={RATE_MAX_PENCE / 100} step="0.5" value={rate} onChange={(event) => setRate(event.target.value)} />
                <p className="text-xs text-muted-foreground">£{RATE_MIN_PENCE / 100} to £{RATE_MAX_PENCE / 100}.</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between"><Label htmlFor="headline">Tagline</Label><Counter value={headline} max={120} /></div>
              <Input id="headline" value={headline} maxLength={120} onChange={(event) => setHeadline(event.target.value)} placeholder="e.g. Physics & Further Maths · Imperial College London" />
              <p className="text-xs text-muted-foreground">One line, like a LinkedIn headline. It appears under your name and in search results; your longer bio stays on your profile page.</p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between"><Label htmlFor="bio">Short bio</Label><Counter value={bio} max={2000} /></div>
              <Textarea id="bio" value={bio} maxLength={2000} rows={6} onChange={(event) => setBio(event.target.value)} placeholder="How you teach, what students can expect, and what you enjoy about your subject." />
            </div>
            <div className="grid gap-5 sm:grid-cols-[1fr_11rem]">
              <div className="space-y-1.5">
                <Label htmlFor="location">General location</Label>
                <Input id="location" value={location} maxLength={80} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Leeds, UK" />
                <p className="text-xs text-muted-foreground">A town or region only, never your address.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="years">Years of experience</Label>
                <Input id="years" type="number" inputMode="numeric" min={0} max={60} value={years} onChange={(event) => setYears(event.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>What you teach</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Subjects</legend>
              <div className="flex flex-wrap gap-2">
                {SUBJECTS.map((subject) => <button key={subject.value} type="button" aria-pressed={subjects.includes(subject.value)} onClick={() => toggle(subjects, subject.value, setSubjects)}
                  className="rounded-full border border-border px-4 py-2 text-sm transition-colors hover:border-foreground/40 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-primary">{subject.label}</button>)}
              </div>
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Exam boards</legend>
              <div className="flex flex-wrap gap-2">
                {EXAM_BOARDS.map((board) => <button key={board.value} type="button" aria-pressed={boards.includes(board.value)} onClick={() => toggle(boards, board.value, setBoards)}
                  className="rounded-full border border-border px-4 py-2 text-sm transition-colors hover:border-foreground/40 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-primary">{board.label}</button>)}
              </div>
            </fieldset>
            <p className="text-xs text-muted-foreground">Students can only request lessons in the subjects and boards you list here.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Qualifications and experience</CardTitle></CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between"><Label htmlFor="qualifications">Degrees, certifications and teaching experience</Label><Counter value={qualifications} max={1500} /></div>
            <Textarea id="qualifications" value={qualifications} maxLength={1500} rows={5} onChange={(event) => setQualifications(event.target.value)} placeholder={"BSc Physics, University of Leeds\nPGCE Secondary Physics\n6 years teaching A-Level"} />
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={state.kind === "saving"}>{state.kind === "saving" ? "Saving…" : "Save profile"}</Button>
          {state.kind === "saved" && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">Profile saved</p>}
          {state.kind === "error" && <p role="alert" className="text-sm text-destructive">{state.message}</p>}
        </div>
      </form>

      {availability}

      <AvatarCropper key={picked ? `${picked.name}-${picked.lastModified}-${picked.size}-${reframe}` : "none"} file={picked} initialFrame={reframe ? profile.avatarFrame : null} alreadySaved={reframe}
        onCancel={() => { setPicked(null); setReframe(false); }} onAccept={async (result) => {
          try { await onPhoto(result); setPicked(null); setReframe(false); setPhotoSaved(true); }
          catch (cause) { setPicked(null); setReframe(false); setPhotoError(cause instanceof Error ? cause.message : "We couldn’t upload that photo. Please try again."); }
        }} />

      <Dialog open={confirming !== null} onOpenChange={(open) => { if (!open) setConfirming(null); }}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <DialogTitle>Are you sure?</DialogTitle>
            <DialogDescription>These changes are visible to students straight away.</DialogDescription>
          </DialogHeader>
          {confirming && (
            <ul className="space-y-3 text-sm">
              {confirming.fullName.replace(/\s+/g, " ").trim() !== profile.fullName && <li><span className="font-medium">Name</span><br /><span className="text-muted-foreground">{profile.fullName}</span> → <span className="font-medium">{confirming.fullName.replace(/\s+/g, " ").trim()}</span></li>}
              {confirming.hourlyRatePence !== profile.hourlyRatePence && <li><span className="font-medium">Hourly rate</span><br /><span className="text-muted-foreground">{pounds(profile.hourlyRatePence)}</span> → <span className="font-medium">{pounds(confirming.hourlyRatePence)}</span><br /><span className="text-xs text-muted-foreground">Applies to lessons scheduled from now on. Lessons already booked keep their price.</span></li>}
            </ul>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="ghost" onClick={() => setConfirming(null)}>Go back</Button>
            <Button type="button" onClick={() => { const input = confirming!; setConfirming(null); void send({ ...input, confirmSensitiveChange: true }); }}>Yes, save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
