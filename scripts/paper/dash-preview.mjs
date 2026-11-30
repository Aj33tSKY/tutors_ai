// Screenshots the dashboard against a local dev server with the API mocked in the browser (no sign-in needed).
// node scripts/paper/dash-preview.mjs <outDir> [role=student|tutor] [width=1440]
import { chromium } from "@playwright/test";
const [out = "/tmp", role = "student", width = "1440"] = process.argv.slice(2);
const day = (d, h, m = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.toISOString(); };
const session = (id, d, h, name, who, status = "scheduled", extra = {}) => ({ id, student_id: "s1", tutor_id: "t1", subject: "physics", exam_board: "aqa", start_time: day(d, h), end_time: day(d, h + 1), status, webrtc_room_url: null, created_at: day(-9, 9), payment_status: "paid", amount_gbp_pence: 4500, lesson_name: name, counterpartName: who, counterpartId: "x", is_trial: false, ...extra });
const sessions = [session("a", -2, 16, "Circular motion", "Priya Shah", "completed"), session("b", -1, 17, "Titrations", "Sofia Marin", "completed"), session("c", 1, 17, "Quadratic equations", "Daniel Reed"), session("d", 2, 16, "Organic mechanisms", "Sofia Marin"), session("e", 4, 18, "Moments and levers", "Priya Shah")];
const b = await chromium.launch();
for (const theme of ["light", "dark"]) {
  const ctx = await b.newContext({ viewport: { width: +width, height: 900 }, colorScheme: theme });
  await ctx.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch {} }, theme);
  const p = await ctx.newPage();
  await p.route("**/v1/auth/me", (r) => r.fulfill({ json: { identity: { id: "u1", email: "maya@example.com", profile: { id: "u1", full_name: "Maya Patel", role, role_confirmed: true } } } }));
  await p.route("**/v1/calendar**", (r) => r.fulfill({ json: { sessions } }));
  await p.route("**/v1/tutor/requests**", (r) => r.fulfill({ json: { requests: [], total: 0, studentNames: {}, page: 0, pageSize: 20 } }));
  await p.route("**/v1/**", (r) => r.request().url().match(/auth\/me|calendar|tutor\/requests/) ? r.fallback() : r.fulfill({ json: {} }));
  await p.goto(`http://127.0.0.1:5173/dashboard/${role}`, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/dash-${role}-${theme}-${width}.png` });
  await ctx.close();
}
await b.close();
