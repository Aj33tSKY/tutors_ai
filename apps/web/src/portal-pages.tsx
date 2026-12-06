import { BackArrow } from "../../../src/components/dashboard/back-arrow.js";
import { useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TutorProfileEditor } from "../../../src/components/dashboard/tutor-profile-editor.js";
import { AvailabilityView } from "../../../src/components/dashboard/availability-view.js";
import { ContactsList } from "../../../src/components/dashboard/contacts-list.js";
import { AdminUsers } from "../../../src/components/dashboard/admin-users.js";
import { AdminPaymentAlerts } from "../../../src/components/dashboard/admin-payment-alerts.js";
import { AdminReports } from "../../../src/components/dashboard/admin-reports.js";
import { AdminOverviewView } from "../../../src/components/dashboard/admin-overview.js";
import { TutorReviewFields } from "../../../src/components/dashboard/tutor-review-fields.js";
import { api, ApiFailure } from "./api.js";

function Failure({ error }: { error: unknown }) {
  if (error instanceof ApiFailure && error.status === 401) return <Navigate to="/sign-in" replace/>;
  return <p role="alert">{error instanceof Error ? error.message : "Could not load this page"}</p>;
}
function PortalFrame({ children }: { children: ReactNode }) {
  // Sign-out lives in the dashboard frame; this only lays the page out.
  return <div className="mx-auto max-w-6xl space-y-6"><BackArrow href="/dashboard" label="Back to the dashboard"/>{children}</div>;
}
/** The tutor's public profile editor: photo, words, what they teach, and (below, with its own save buttons) their weekly availability. */
export function TutorProfileEditorPage() {
  const client = useQueryClient();
  const identity = useQuery({ queryKey: ["identity"], queryFn: api.me });
  const isTutor = identity.data?.identity.profile.role === "tutor";
  const profile = useQuery({ queryKey: ["tutor-profile", identity.data?.identity.id], queryFn: api.tutorProfile, enabled: isTutor });
  const slots = useQuery({ queryKey: ["availability", identity.data?.identity.id], queryFn: api.availability, enabled: isTutor });
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  async function change(operation: () => Promise<unknown>) {
    setPending(true); setError(undefined);
    try { await operation(); await client.invalidateQueries({ queryKey: ["availability"] }); }
    catch (cause) { setError(cause); } finally { setPending(false); }
  }
  if (identity.error || profile.error || slots.error) return <Failure error={identity.error || profile.error || slots.error}/>;
  if (!identity.data) return <p role="status">Loading your account…</p>;
  if (!isTutor) return <Failure error={new Error("Tutor access required")}/>;
  if (!profile.data || !slots.data) return <p role="status">Loading your profile…</p>;
  return <div className="mx-auto max-w-5xl space-y-6"><BackArrow href="/dashboard" label="Back to the dashboard"/>
    <TutorProfileEditor profile={profile.data.profile} tutorId={identity.data.identity.id}
      onSave={async (input) => { const saved = await api.saveTutorProfile(input); client.setQueryData(["tutor-profile", identity.data.identity.id], saved); await client.invalidateQueries({ queryKey: ["public-tutors"] }); }}
      onPhoto={async (photo) => { await api.uploadAvatar(photo); await client.invalidateQueries({ queryKey: ["tutor-profile"] }); }}
      availability={<>{error ? <Failure error={error}/> : null}<AvailabilityView embedded slots={slots.data.slots} pending={pending}
        addAvailabilityAction={(data) => change(() => api.addAvailability(Number(data.get("day_of_week")), String(data.get("start_time")), String(data.get("end_time"))))}
        removeAvailabilityAction={(data) => change(() => api.removeAvailability(String(data.get("id"))))}/></>}/></div>;
}
export function ContactsPage({ role }: { role: "student" | "tutor" }) {
  const identity = useQuery({ queryKey: ["identity"], queryFn: api.me });
  const contacts = useQuery({ queryKey: ["contacts", identity.data?.identity.id], queryFn: api.contacts, enabled: identity.data?.identity.profile.role === role });
  if (identity.error || contacts.error) return <Failure error={identity.error || contacts.error}/>;
  if (!identity.data) return <p role="status">Loading your account…</p>;
  if (identity.data.identity.profile.role !== role) return <Failure error={new Error("This page is unavailable for this account")}/>;
  if (!contacts.data) return <p role="status">Loading contacts…</p>;
  const singular = role === "student" ? "Tutor" : "Student";
  return <main className="mx-auto max-w-6xl space-y-6 p-8"><BackArrow href="/dashboard" label="Back to the dashboard"/><ContactsList title={`My ${singular.toLowerCase()}s`} singular={singular} contacts={contacts.data.contacts}/></main>;
}
export function AdminPage() {
  const client = useQueryClient();
  const data = useQuery({ queryKey: ["admin"], queryFn: api.admin });
  const reports = useQuery({ queryKey: ["admin-reports"], queryFn: api.adminReports });
  const alerts = useQuery({ queryKey: ["admin-payment-alerts"], queryFn: api.adminPaymentAlerts });
  if (data.error) return <Failure error={data.error}/>;
  if (!data.data) return <p role="status">Loading platform overview…</p>;
  return <PortalFrame><div className="max-w-6xl space-y-8">{alerts.data && <AdminPaymentAlerts alerts={alerts.data.alerts} backlog={alerts.data.backlog} resolve={async (id, note) => {
    try { await api.resolvePaymentAlert(id, note); await client.invalidateQueries({ queryKey: ["admin-payment-alerts"] }); return {}; }
    catch (error) { return { error: error instanceof Error ? error.message : "Could not save that" }; }
  }}/>}<AdminUsers find={async (q) => { try { return { users: (await api.adminUsers(q)).users }; } catch (error) { return { error: error instanceof Error ? error.message : "Could not search" }; } }}
    setSuspension={async (id, suspend, reason) => { try { await api.setSuspension(id, suspend, reason); return {}; } catch (error) { return { error: error instanceof Error ? error.message : "Could not save that" }; } }}/>{reports.data && <AdminReports reports={reports.data.reports} resolve={async (id, status, note) => {
    try { await api.resolveReport(id, status, note); await client.invalidateQueries({ queryKey: ["admin-reports"] }); return {}; }
    catch (error) { return { error: error instanceof Error ? error.message : "Could not save that" }; }
  }}/>}<AdminOverviewView {...data.data} renderReview={(id) => <TutorReviewFields tutorId={id} approveAction={async (_previous, form) => {
    try {
      await api.approveTutor(id, String(form.get("evidence_note")), form.get("confirmed") === "on");
      await client.invalidateQueries({ queryKey: ["admin"] });
      return { success: true };
    } catch (error) { return { error: error instanceof Error ? error.message : "Could not approve tutor" }; }
  }}/>}/></div></PortalFrame>;
}
