"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { REPORT_CATEGORIES, REPORT_DESCRIPTION_MAX, REPORT_DESCRIPTION_MIN, type ReportCategory } from "../../../packages/contracts/src/reports";

export type SubmitReport = (input: { category: ReportCategory; description: string }) => Promise<{ error?: string }>;

/**
 * "Report a problem" for a lesson: what went wrong (a category) and a description of 20 to 2000 characters. The owner is told by email, and the lesson's
 * invoice is held until the report has been looked at. The same limits are enforced again by the server and the database.
 */
export function ReportProblemButton({ onSubmit, variant = "outline", label = "Report a problem", size = "sm" }: { onSubmit: SubmitReport; variant?: "outline" | "ghost" | "secondary"; label?: string; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<ReportCategory | "">("");
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const length = description.trim().length;
  const valid = category !== "" && length >= REPORT_DESCRIPTION_MIN && length <= REPORT_DESCRIPTION_MAX;
  const reset = (next: boolean) => { setOpen(next); if (!next) { setTimeout(() => { setCategory(""); setDescription(""); setError(""); setSent(false); }, 200); } };
  return <Dialog open={open} onOpenChange={reset}>
    <DialogTrigger asChild><Button type="button" variant={variant} size={size}>{label}</Button></DialogTrigger>
    <DialogContent className="max-w-lg p-6">
      {sent ? <>
        <DialogHeader><DialogTitle>Thank you, we have your report</DialogTitle><DialogDescription>We have told our team and we will look into it. This lesson will not be invoiced until we have. If anyone is in danger, contact the emergency services.</DialogDescription></DialogHeader>
        <Button type="button" onClick={() => reset(false)}>Close</Button>
      </> : <form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault(); if (!valid || pending) return;
        setPending(true); setError("");
        const result = await onSubmit({ category: category as ReportCategory, description: description.trim() });
        setPending(false);
        if (result.error) setError(result.error); else setSent(true);
      }}>
        <DialogHeader><DialogTitle>Report a problem</DialogTitle><DialogDescription>Tell us what happened. Our team reads every report, and the lesson will not be invoiced until we have looked at it.</DialogDescription></DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="report-category">What is the problem?</Label>
          <Select value={category} onValueChange={(value) => setCategory(value as ReportCategory)}>
            <SelectTrigger id="report-category" className="w-full"><SelectValue placeholder="Choose one" /></SelectTrigger>
            <SelectContent>{REPORT_CATEGORIES.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="report-description">What happened?</Label>
          <Textarea id="report-description" rows={5} value={description} maxLength={REPORT_DESCRIPTION_MAX} onChange={(event) => setDescription(event.target.value)} placeholder="Please give the details: what you expected, what happened, and when." />
          <p className={`text-xs ${length > 0 && length < REPORT_DESCRIPTION_MIN ? "text-destructive" : "text-muted-foreground"}`}>{length < REPORT_DESCRIPTION_MIN ? `At least ${REPORT_DESCRIPTION_MIN} characters (${length} so far)` : `${length} of ${REPORT_DESCRIPTION_MAX} characters`}</p>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => reset(false)}>Cancel</Button>
          <Button type="submit" disabled={!valid || pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : "Send report"}</Button>
        </div>
      </form>}
    </DialogContent>
  </Dialog>;
}
