/**
 * A "signed in" hint, so the public pages can show "My dashboard" instead of "Sign in" without asking the server who you are.
 *
 * The real session is an HTTP-only cookie that page scripts cannot read, and the public pages are pre-built and cached, so they cannot know.
 * Instead the app leaves a one-word marker in this browser's storage when a sign-in succeeds and removes it when the server says the session is gone
 * (or at sign-out). An inline script in index.html copies it onto <html data-auth="in"> before the first paint, and CSS shows the right buttons:
 * no request, no waiting, no flash.
 *
 * The marker is only a hint for what to show. It is never trusted: the dashboard always checks the real session, and if the hint is stale (the session
 * expired) the first dashboard call answers 401, the hint is cleared and the visitor lands on the sign-in page.
 */
export const AUTH_HINT_KEY = "ht-session";

const root = () => (typeof document === "undefined" ? null : document.documentElement);

export function hasSignedInHint(): boolean {
  try { return typeof localStorage !== "undefined" && localStorage.getItem(AUTH_HINT_KEY) === "1"; } catch { return false; }
}
export function markSignedIn() {
  try { localStorage.setItem(AUTH_HINT_KEY, "1"); } catch { /* storage blocked: the buttons just stay as for a visitor */ }
  root()?.setAttribute("data-auth", "in");
}
export function markSignedOut() {
  try { localStorage.removeItem(AUTH_HINT_KEY); } catch { /* nothing to remove */ }
  root()?.removeAttribute("data-auth");
}
