"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { reportCategoryLabel, type AdminReport } from "../../../packages/contracts/src/reports";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
export type ResolveReport = (id: string, status: "reviewing" | "resolved" | "dismissed", note: string) => Promise<{ error?: string }>;

/** The reports queue for the owner: who reported what about which lesson, with the decision recorded (and audited) when it is closed. */
export function AdminReports({ reports, resolve }: { reports: AdminReport[]; resolve: ResolveReport }) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const act = async (id: string, status: "reviewing" | "resolved" | "dismissed") => {
    setBusy(id); setError("");
    const result = await resolve(id, status, notes[id] ?? "");
    if (result.error) setError(result.error);
    setBusy(null);
  };
  return <Card>
    <CardHeader><CardTitle>Reports to review {reports.length > 0 && <Badge variant="secondary" className="ml-2">{reports.length}</Badge>}</CardTitle></CardHeader>
    <CardContent className="space-y-5">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {reports.length === 0 ? <p className="text-sm text-muted-foreground">No open reports.</p> : reports.map((report) => <article key={report.id} className="space-y-2 border-b border-border pb-5 last:border-b-0 last:pb-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{reportCategoryLabel(report.category)}</p>
          <Badge variant={report.status === "reviewing" ? "default" : "secondary"}>{report.status === "reviewing" ? "Being reviewed" : "New"}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">Reported by {report.reporter_name} ({report.reporter_role}) about {report.other_name} · {report.lesson_name || "Lesson"} on {when(report.start_time)} · {report.amount_gbp_pence ? `£${(report.amount_gbp_pence / 100).toFixed(report.amount_gbp_pence % 100 ? 2 : 0)}` : "no charge"} ({report.payment_status}) · sent {when(report.created_at)}</p>
        <p className="whitespace-pre-wrap text-sm">{report.description}</p>
        <Textarea rows={2} maxLength={1000} placeholder="What was decided (needed to resolve or dismiss)" aria-label={`Note for report ${report.id}`} value={notes[report.id] ?? ""} onChange={(event) => setNotes({ ...notes, [report.id]: event.target.value })} />
        <div className="flex flex-wrap gap-2">
          {report.status === "open" && <Button size="sm" variant="outline" disabled={busy === report.id} onClick={() => act(report.id, "reviewing")}>Mark as being reviewed</Button>}
          <Button size="sm" disabled={busy === report.id} onClick={() => act(report.id, "resolved")}>Resolve</Button>
          <Button size="sm" variant="ghost" disabled={busy === report.id} onClick={() => act(report.id, "dismissed")}>Dismiss</Button>
        </div>
      </article>)}
    </CardContent>
  </Card>;
}
