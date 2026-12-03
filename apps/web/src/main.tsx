import { BackArrow } from "../../../src/components/dashboard/back-arrow.js";
import React, { useEffect, useLayoutEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { startWebAnalytics } from "../../../src/lib/web-analytics.js";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigationType, useParams } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiFailure } from "./api.js";
import { AccountForm, AuthConfirm, ChooseRole, SignInPage } from "./auth-pages.js";
import { WebNavigationProvider } from "./navigation-provider.js";
import { DashboardLayout, MarketingLayout } from "./layouts.js";
import { ThemeProvider } from "../../../src/components/theme-provider.js";
import "./fonts.css";
import "../../../src/app/globals.css";

const ProfileEditorPage = lazy(() => import("./portal-pages.js").then((module) => ({ default: module.TutorProfileEditorPage })));
const ContactsPage = lazy(() => import("./portal-pages.js").then((module) => ({ default: module.ContactsPage })));
const AdminPage = lazy(() => import("./portal-pages.js").then((module) => ({ default: module.AdminPage })));
const CalendarView = lazy(() => import("./calendar-view.js").then((module) => ({ default: module.CalendarView })));
const RequestPage = lazy(() => import("./request-page.js").then((module) => ({ default: module.RequestPage })));
const StudentBillingPage = lazy(() => import("./billing-pages.js").then((module) => ({ default: module.StudentBillingPage })));
const PayoutsPage = lazy(() => import("./billing-pages.js").then((module) => ({ default: module.PayoutsPage })));
const ChatPage = lazy(() => import("./chat-page.js").then((module) => ({ default: module.ChatPage })));
const ChatIndexPage = lazy(() => import("./chat-page.js").then((module) => ({ default: module.ChatIndexPage })));
const TutorsPage = lazy(() => import("./tutor-pages.js").then((module) => ({ default: module.TutorsPage })));
const TutorProfilePage = lazy(() => import("./tutor-pages.js").then((module) => ({ default: module.TutorProfilePage })));
const LandingPage = lazy(() => import("./marketing-pages.js").then((module) => ({ default: module.LandingPage })));
const PricingPage = lazy(() => import("./marketing-pages.js").then((module) => ({ default: module.PricingPage })));
const HowItWorksPage = lazy(() => import("./marketing-pages.js").then((module) => ({ default: module.HowItWorksPage })));
const TermsPage = lazy(() => import("./marketing-pages.js").then((module) => ({ default: module.TermsPage })));
const PrivacyPage = lazy(() => import("./marketing-pages.js").then((module) => ({ default: module.PrivacyPage })));
const AboutPage = lazy(() => import("./marketing-pages.js").then((module) => ({ default: module.AboutPage })));
const MessagesPage = lazy(() => import("./messages-page.js").then((module) => ({ default: module.MessagesPage })));
const ReviewPage = lazy(() => import("./review-page.js").then((module) => ({ default: module.ReviewPage })));
const LessonPage = lazy(() => import("./lesson-page.js").then((module) => ({ default: module.LessonPage })));

const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10000 } } });
function Notice({ error }: { error: unknown }) { return <p role="alert">{error instanceof Error ? error.message : "Could not load this page"}</p>; }
function Dashboard() {
  const identity = useQuery({ queryKey: ["identity"], queryFn: api.me });
  if (identity.error instanceof ApiFailure && identity.error.status === 401) return <Navigate to="/sign-in" replace/>;
  if (identity.error) return <Notice error={identity.error}/>;
  if (!identity.data) return <p role="status">Loading your account…</p>;
  if (identity.data.identity.profile.role_confirmed === false) return <Navigate to="/choose-role" replace/>;
  if (identity.data.identity.profile.role === "admin") return <Navigate to="/dashboard/admin" replace/>;
  return <main className="mx-auto max-w-5xl space-y-6 p-8"><header><h1 className="display-md">Welcome back, {identity.data.identity.profile.full_name}</h1></header>{identity.data.identity.profile.role === "student" ? <nav className="flex gap-4"><Link to="/tutors">Find a tutor</Link><Link to="/dashboard/student/billing">Payment settings</Link></nav> : null}<CalendarView identity={identity.data.identity}/></main>;
}
function Booking() {
  const { id = "" } = useParams();
  const client = useQueryClient();
  const result = useQuery({ queryKey: ["booking", id], queryFn: () => api.booking(id) });
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  if (result.error instanceof ApiFailure && result.error.status === 401) return <Navigate to="/sign-in" replace/>;
  if (result.error) return <Notice error={result.error}/>;
  if (!result.data) return <p role="status">Loading lesson…</p>;
  const { booking, counterpartName, canRename } = result.data;
  return <main className="mx-auto max-w-3xl space-y-5 p-8"><BackArrow href="/dashboard" label="Back to your lessons"/><h1 className="display-md">{booking.lesson_name || booking.subject || "Lesson"}</h1><p>{counterpartName} · {new Date(booking.start_time).toLocaleString("en-GB")}</p><p>{booking.status}</p>{booking.status === "scheduled" && <Link to={`/session/${booking.id}`}>Open lesson room</Link>}{booking.status === "completed" && <Link to={`/dashboard/student/bookings/${booking.id}`}>Review lesson</Link>}{canRename && <form className="space-y-3" onSubmit={async (event) => {
    event.preventDefault(); setPending(true); setError(undefined);
    const form = new FormData(event.currentTarget);
    try { await api.rename(id, String(form.get("name"))); await Promise.all([client.invalidateQueries({ queryKey: ["booking", id] }), client.invalidateQueries({ queryKey: ["calendar"] })]); }
    catch (cause) { setError(cause); } finally { setPending(false); }
  }}><label className="block">Lesson name<input className="block w-full rounded border p-2" key={booking.lesson_name} name="name" maxLength={120} defaultValue={booking.lesson_name ?? ""}/></label><button disabled={pending} className="rounded bg-primary px-4 py-2 text-primary-foreground">{pending ? "Saving…" : "Save name"}</button>{error ? <Notice error={error}/> : null}</form>}</main>;
}
/** A new page opens at its top. The router keeps the scroll position of the page you came from, which dropped people part-way down a profile or the
 * pricing page. Going back (POP) keeps the browser's own restore, a #hash link scrolls to its target, and changing only a filter (?query) stays put. */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => { if (!hash && type !== "POP") window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  // A link to /page#section: the router changes the page but does not scroll to the section, so do it once the page has rendered (lazy pages can take a few frames).
  useEffect(() => {
    if (!hash) return;
    let frames = 0, frame = 0;
    const find = () => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target) { target.scrollIntoView({ behavior: "auto", block: "start" }); return; }
      if (++frames < 40) frame = requestAnimationFrame(find);
    };
    frame = requestAnimationFrame(find);
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash]);
  return null;
}
startWebAnalytics();   // does nothing until a Cloudflare Web Analytics token is configured (see src/lib/web-analytics.ts)
// Client-rendered routes use the provider effects; its SSR bootstrap script stays inert.
createRoot(document.getElementById("root")!).render(<React.StrictMode><QueryClientProvider client={cache}><BrowserRouter><ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} scriptProps={{ type: "text/plain" }}><WebNavigationProvider><Suspense fallback={<p role="status">Loading page…</p>}><ScrollToTop/><Routes><Route path="/sign-in" element={<SignInPage/>}/><Route path="/sign-up" element={<AccountForm mode="signup"/>}/><Route path="/forgot-password" element={<AccountForm mode="reset"/>}/><Route path="/reset-password" element={<AccountForm mode="password"/>}/><Route path="/choose-role" element={<ChooseRole/>}/><Route path="/auth/confirm" element={<AuthConfirm/>}/><Route path="/session/:id" element={<LessonPage/>}/>
<Route element={<MarketingLayout/>}><Route path="/" element={<LandingPage/>}/><Route path="/pricing" element={<PricingPage/>}/><Route path="/how-it-works" element={<HowItWorksPage/>}/><Route path="/about" element={<AboutPage/>}/><Route path="/terms" element={<TermsPage/>}/><Route path="/privacy" element={<PrivacyPage/>}/><Route path="/tutors" element={<TutorsPage/>}/><Route path="/tutors/:id" element={<TutorProfilePage/>}/></Route>
<Route element={<DashboardLayout/>}><Route path="/dashboard/student/bookings/:id" element={<ReviewPage/>}/><Route path="/dashboard" element={<Dashboard/>}/><Route path="/dashboard/admin" element={<AdminPage/>}/><Route path="/dashboard/student" element={<Dashboard/>}/><Route path="/dashboard/tutor" element={<Dashboard/>}/><Route path="/dashboard/tutor/requests/:id" element={<RequestPage/>}/><Route path="/dashboard/tutor/profile" element={<ProfileEditorPage/>}/><Route path="/dashboard/tutor/availability" element={<Navigate to="/dashboard/tutor/profile" replace/>}/><Route path="/dashboard/tutor/students" element={<ContactsPage role="tutor"/>}/><Route path="/dashboard/student/tutors" element={<ContactsPage role="student"/>}/><Route path="/dashboard/student/chat" element={<ChatIndexPage/>}/><Route path="/dashboard/student/chat/:id" element={<ChatPage/>}/><Route path="/dashboard/student/billing" element={<StudentBillingPage/>}/><Route path="/dashboard/tutor/payouts" element={<PayoutsPage/>}/><Route path="/dashboard/messages/:counterpartId" element={<MessagesPage/>}/><Route path="/dashboard/bookings/:id" element={<Booking/>}/><Route path="/dashboard/student/bookings" element={<Navigate to="/dashboard/student" replace/>}/></Route>
<Route path="*" element={<main className="p-8"><h1>Page not found</h1><Link to="/dashboard">Return to your lessons</Link></main>}/></Routes></Suspense></WebNavigationProvider></ThemeProvider></BrowserRouter></QueryClientProvider></React.StrictMode>);
