// Screenshots dashboard pages against a local dev server with the API mocked in the browser (no sign-in needed).
//   node scripts/paper/dash-preview.mjs <outDir> <page> [width=1440]      page: overview | tutor | chat | billing | availability | review | payouts | students
import { chromium } from "@playwright/test";
const [out = "/tmp", page = "overview", width = "1440"] = process.argv.slice(2);
const day = (d, h, m = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.toISOString(); };
const session = (id, d, h, name, who, status = "scheduled") => ({ id, student_id: "s1", tutor_id: "t1", subject: "physics", exam_board: "aqa", start_time: day(d, h), end_time: day(d, h + 1), status, webrtc_room_url: null, created_at: day(-9, 9), payment_status: "paid", amount_gbp_pence: 4500, lesson_name: name, counterpartName: who, counterpartId: "x", is_trial: false });
const sessions = [session("a", -2, 16, "Circular motion", "Priya Shah", "completed"), session("b", -1, 17, "Titrations", "Sofia Marin", "completed"), session("c", 1, 17, "Quadratic equations", "Daniel Reed"), session("d", 2, 16, "Organic mechanisms", "Sofia Marin"), session("e", 4, 18, "Moments and levers", "Priya Shah")];
const text = (t) => [{ type: "text", text: t }];
const PAGES = {
  overview: { role: "student", path: "/dashboard/student" },
  tutor: { role: "tutor", path: "/dashboard/tutor" },
  chat: { role: "student", path: "/dashboard/student/chat/c1", mocks: { "student/chat/conversations/c1": { conversation: { id: "c1" }, messages: [{ id: "m1", role: "user", parts: text("Why is there acceleration if the speed is constant?") }, { id: "m2", role: "assistant", parts: text("In your circular motion lesson, your tutor separated speed from velocity. Speed tells you how fast; velocity includes direction. The direction keeps changing, so the velocity changes too, and that change is acceleration.") }], conversations: [{ id: "c1", title: "Circular motion", updated_at: day(-1, 9) }, { id: "c2", title: "Titrations", updated_at: day(-3, 9) }] }, "student/chat/conversations": { conversations: [{ id: "c1", title: "Circular motion", updated_at: day(-1, 9) }] } } },
  billing: { role: "student", path: "/dashboard/student/billing", mocks: { "student/billing": { configured: true, hasCustomer: true, autoChargeEnabled: true, savedMethod: { brand: "visa", last4: "4242", kind: "card" }, unpaid: [] } } },
  payouts: { role: "tutor", path: "/dashboard/tutor/payouts", mocks: { "tutor/payouts": { configured: true, connected: true, payoutsEnabled: true } } },
  availability: { role: "tutor", path: "/dashboard/tutor/availability", mocks: { "tutor/availability": { slots: [{ id: "1", tutor_id: "t1", day_of_week: 1, start_time: "16:00", end_time: "19:00" }, { id: "2", tutor_id: "t1", day_of_week: 3, start_time: "17:00", end_time: "20:00" }] } } },
  students: { role: "tutor", path: "/dashboard/tutor/students", mocks: { contacts: { contacts: [{ id: "s1", fullName: "Maya Patel", email: "maya@example.com", sessionCount: 6 }, { id: "s2", fullName: "Jon Ellis", email: "jon@example.com", sessionCount: 2 }] } } },
  profile: { role: "tutor", path: "/dashboard/tutor/profile", mocks: { "tutor/profile": { profile: { fullName: "Maya Patel", avatarUrl: null, headline: "Physics specialist who makes mechanics click", bio: "I teach A-Level Physics with worked examples first, then the theory.", location: "Leeds, UK", qualifications: "BSc Physics, University of Leeds\nPGCE Secondary Physics", yearsExperience: 6, subjects: ["Physics", "Mathematics"], boards: ["AQA", "OCR_A"], hourlyRatePence: 4500, verified: false } }, "tutor/availability": { slots: [{ id: "1", tutor_id: "t1", day_of_week: 1, start_time: "16:00", end_time: "19:00" }] } } },
  review: { role: "student", path: "/dashboard/student/bookings/a", mocks: { "bookings/a/review": { booking: { id: "a", lesson_name: "Circular motion", subject: "physics", exam_board: "aqa", start_time: day(-2, 16), end_time: day(-2, 17), status: "completed", payment_status: "paid", is_trial: false }, analytics: { full_transcript: "Tutor: The magnetic force changes direction, not the particle's speed.\nStudent: Oh, so it can accelerate without getting any faster!", summary_notes: { sessionGoals: "Understand why a particle in a magnetic field keeps a constant speed.", whatWeCovered: "Speed versus velocity; the force acts at right angles to the motion.", whatWentWell: "You explained the distinction in your own words.", areasForImprovement: "Quote the direction of the force on a diagram.", learningInsights: "Acceleration can mean a change in direction.", keyBreakthrough: "Constant speed in a circle is still acceleration.", nextSteps: "Explain why speed stays the same." }, notes_markdown: null }, analyticsError: false, audioPlayers: [], screenSegments: [], hasPendingRecordings: false, transcriptPending: false, canEditNotes: false } } },
};
const cfg = PAGES[page]; if (!cfg) throw new Error("unknown page " + page);
const b = await chromium.launch();
for (const theme of ["light", "dark"]) {
  const ctx = await b.newContext({ viewport: { width: +width, height: 900 }, colorScheme: theme });
  await ctx.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch {} }, theme);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 120)));
  await p.route("**/v1/**", (r) => {
    const url = new URL(r.request().url()), path = url.pathname.replace(/^.*\/v1\//, "");
    if (path === "auth/me") return r.fulfill({ json: { identity: { id: "u1", email: "maya@example.com", profile: { id: "u1", full_name: "Maya Patel", role: cfg.role, role_confirmed: true } } } });
    if (path === "calendar") return r.fulfill({ json: { sessions } });
    if (path.startsWith("tutor/requests")) return r.fulfill({ json: { requests: [], total: 0, studentNames: {}, page: 0, pageSize: 20 } });
    for (const [k, v] of Object.entries(cfg.mocks ?? {})) if (path === k) return r.fulfill({ json: v });
    return r.fulfill({ json: {} });
  });
  await p.goto(`http://127.0.0.1:5173${cfg.path}`, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/dash-${page}-${theme}-${width}.png` });
  await ctx.close();
}
await b.close();
