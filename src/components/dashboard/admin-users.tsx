"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { AdminUser } from "../../../packages/contracts/src/admin-users";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
export type FindUsers = (query: string) => Promise<{ users?: AdminUser[]; error?: string }>;
export type SetSuspension = (id: string, suspend: boolean, reason: string) => Promise<{ error?: string }>;

/**
 * Find a person by name or email and pause or resume their account. A paused tutor leaves public search and cannot start lessons or be invoiced; a paused
 * student cannot request or start lessons. Nothing is deleted, the reason is kept for the owner (and the audit trail), and the person is only told it is paused.
 */
export function AdminUsers({ find, setSuspension }: { find: FindUsers; setSuspension: SetSuspension }) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const search = async () => { setError(""); const result = await find(query.trim()); if (result.error) setError(result.error); else setUsers(result.users ?? []); };
  return <Card>
    <CardHeader><CardTitle>People</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void search(); }}>
        <Input aria-label="Find a person by name or email" placeholder="Name or email (at least 2 characters)" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Button type="submit" disabled={query.trim().length < 2}>Find</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {users && users.length === 0 && <p className="text-sm text-muted-foreground">Nobody matches.</p>}
      {users?.map((user) => <article key={user.id} className="space-y-2 border-b border-border pb-4 last:border-b-0 last:pb-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{user.full_name}</p><Badge variant="secondary">{user.role}</Badge>
          {user.suspended_at && <Badge variant="destructive">Paused</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">{user.email} · joined {when(user.created_at)} · {Number(user.lessons)} lesson{Number(user.lessons) === 1 ? "" : "s"} · {Number(user.open_reports)} open report{Number(user.open_reports) === 1 ? "" : "s"} by them</p>
        {user.suspended_at && <p className="text-sm">Paused {when(user.suspended_at)}: {user.suspended_reason}</p>}
        {user.role !== "admin" && <>
          {!user.suspended_at && <Textarea rows={2} maxLength={500} aria-label={`Reason for pausing ${user.full_name}`} placeholder="Why are you pausing this account? (kept for you and the audit trail)" value={reasons[user.id] ?? ""} onChange={(event) => setReasons({ ...reasons, [user.id]: event.target.value })} />}
          <Button size="sm" variant={user.suspended_at ? "outline" : "destructive"} disabled={busy === user.id || (!user.suspended_at && !(reasons[user.id] ?? "").trim())}
            onClick={async () => { setBusy(user.id); setError(""); const result = await setSuspension(user.id, !user.suspended_at, reasons[user.id] ?? ""); if (result.error) setError(result.error); else await search(); setBusy(null); }}>
            {user.suspended_at ? "Resume this account" : "Pause this account"}
          </Button>
        </>}
      </article>)}
    </CardContent>
  </Card>;
}
