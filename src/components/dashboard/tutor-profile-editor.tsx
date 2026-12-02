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
import { AvatarCropper } from "./avatar-cropper";

type Props = {
  profile: OwnTutorProfile; tutorId: string;
  onSave: (input: TutorProfileInput) => Promise<void>;
  onPhoto: (photo: Blob) => Promise<void>;
  /** The weekly availability section, rendered by the host so it keeps its own data and actions. */
  availability: ReactNode;
};

function Counter({ value, max }: { value: string; max: number }) {
  return <span className={`text-xs tabular-nums ${value.length > max * 0.95 ? "text-destructive" : "text-muted-foreground"}`}>{value.length}/{max}</span>;
}

/** A tutor's own public profile: photo, words, what they teach and when. Verification is shown but can only be changed by the platform. */
export function TutorProfileEditor({ profile, tutorId, onSave, onPhoto, availability }: Props) {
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
  const initial = profile.fullName.trim().charAt(0).toUpperCase() || "T";

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const yearsNumber = years.trim() === "" ? null : Number(years);
    if (yearsNumber !== null && (!Number.isInteger(yearsNumber) || yearsNumber < 0 || yearsNumber > 60)) { setState({ kind: "error", message: "Years of experience must be a whole number from 0 to 60." }); return; }
    setState({ kind: "saving" });
    try {
      await onSave({ headline, bio, location, qualifications, yearsExperience: yearsNumber, subjects, boards });
      setState({ kind: "saved" });
    } catch (cause) { setState({ kind: "error", message: cause instanceof Error ? cause.message : "We couldn’t save your profile. Please try again." }); }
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
            <p className="font-medium">{profile.fullName}</p>
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileInput} type="file" accept="image/*" className="sr-only" aria-label="Choose a profile photo" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setPhotoError(""); setPhotoSaved(false); setPicked(file); } event.target.value = ""; }} />
              <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>{profile.avatarUrl ? "Change photo" : "Add a photo"}</Button>
              {photoSaved && <span role="status" className="flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-300"><HandCheck size={16} /> Photo updated</span>}
            </div>
            <p className="text-xs text-muted-foreground">A clear, friendly head-and-shoulders photo works best. You’ll frame it in a circle before it’s saved.</p>
            {photoError && <p role="alert" className="text-sm text-destructive">{photoError}</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3">
          <span className="grid size-9 place-items-center rounded-full bg-primary/15 text-primary"><HandShield size={20} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Verification {profile.verified ? <Badge variant="secondary" className="ml-1">Verified</Badge> : <Badge variant="outline" className="ml-1">Awaiting review</Badge>}</p>
            <p className="text-xs text-muted-foreground">{profile.verified ? "Our team has checked your identity and safeguarding evidence. Only the platform can change this." : "Your profile appears in search once our team has reviewed it. Only the platform can change this."}</p>
          </div>
          {profile.verified && <Button asChild variant="outline" size="sm"><AppLink href={`/tutors/${tutorId}`}>View public profile</AppLink></Button>}
        </CardContent>
      </Card>

      <form onSubmit={save} className="space-y-6">
        <Card>
          <CardHeader><CardTitle>About you</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between"><Label htmlFor="headline">Headline</Label><Counter value={headline} max={120} /></div>
              <Input id="headline" value={headline} maxLength={120} onChange={(event) => setHeadline(event.target.value)} placeholder="e.g. Physics specialist who makes mechanics click" />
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

      <AvatarCropper key={picked ? `${picked.name}-${picked.lastModified}-${picked.size}` : "none"} file={picked} onCancel={() => setPicked(null)} onAccept={async (photo) => {
        try { await onPhoto(photo); setPicked(null); setPhotoSaved(true); }
        catch (cause) { setPicked(null); setPhotoError(cause instanceof Error ? cause.message : "We couldn’t upload that photo. Please try again."); }
      }} />
    </div>
  );
}
