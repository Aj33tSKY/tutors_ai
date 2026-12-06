"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { paymentAlertLabel, type EventBacklog, type PaymentAlert } from "../../../packages/contracts/src/payment-alerts";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const pounds = (pence: number | null) => pence ? `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}` : "";
export type ResolveAlert = (id: string, note: string) => Promise<{ error?: string }>;

/**
 * Money events from Stripe for the owner: refunds, card disputes, cancelled or written-off invoices, and events from an unexpected account, plus a warning
 * when Stripe events could not be applied. Each alert is closed with a note saying what was done (and that is recorded).
 */
export function AdminPaymentAlerts({ alerts, backlog, resolve }: { alerts: PaymentAlert[]; backlog: EventBacklog[]; resolve: ResolveAlert }) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const stuck = backlog.reduce((sum, row) => sum + Number(row.dead), 0);
  return <Card>
    <CardHeader><CardTitle>Payment alerts {alerts.length > 0 && <Badge variant="secondary" className="ml-2">{alerts.length}</Badge>}</CardTitle></CardHeader>
    <CardContent className="space-y-5">
      {stuck > 0 && <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm">{stuck} Stripe {stuck === 1 ? "event has" : "events have"} failed too many times to be applied, so a payment may be showing the wrong state. Check the worker logs.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {alerts.length === 0 ? <p className="text-sm text-muted-foreground">No open payment alerts.</p> : alerts.map((alert) => <article key={alert.id} className="space-y-2 border-b border-border pb-5 last:border-b-0 last:pb-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{paymentAlertLabel(alert.type)}{alert.amount_pence ? ` · ${pounds(alert.amount_pence)}` : ""}</p>
          {alert.type === "suspicious_event" || alert.type === "unexpected_charge" || alert.type === "dispute_opened" || alert.type === "dispute_lost" ? <Badge variant="destructive">Needs attention</Badge> : <Badge variant="secondary">New</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">{alert.booking_id
          ? `${alert.lesson_name || "Lesson"} on ${alert.start_time ? when(alert.start_time) : "?"} · tutor ${alert.tutor_name ?? "?"} · student ${alert.student_name ?? "?"} · now ${alert.payment_status ?? "?"}`
          : "Not matched to a lesson (the invoice is not recorded in the app)"} · received {when(alert.created_at)}</p>
        <p className="font-mono text-xs text-muted-foreground">{alert.invoice_id ?? alert.stripe_object_id}</p>
        <Textarea rows={2} maxLength={1000} placeholder="What was done about it (needed to close this alert)" aria-label={`Note for alert ${alert.id}`} value={notes[alert.id] ?? ""} onChange={(event) => setNotes({ ...notes, [alert.id]: event.target.value })} />
        <Button size="sm" disabled={busy === alert.id || !(notes[alert.id] ?? "").trim()} onClick={async () => { setBusy(alert.id); setError(""); const result = await resolve(alert.id, notes[alert.id] ?? ""); if (result.error) setError(result.error); setBusy(null); }}>Close alert</Button>
      </article>)}
    </CardContent>
  </Card>;
}
