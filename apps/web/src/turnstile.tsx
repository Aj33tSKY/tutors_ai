import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";

/**
 * The Cloudflare Turnstile bot check for the sign-in, sign-up and password-reset forms. It is OFF unless a public site key was built into the app
 * (VITE_TURNSTILE_SITE_KEY): with no key no script is loaded and the forms behave exactly as before. With a key, the form shows the widget, submits only once
 * the check has passed, and sends the answer (a single-use token) to the API, which hands it to Supabase Auth to verify. Supabase's own CAPTCHA setting must be
 * switched on to match, or the token is simply ignored.
 */
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined;
export const turnstileEnabled = Boolean(SITE_KEY);

type TurnstileApi = { render(element: HTMLElement, options: Record<string, unknown>): string; reset(id?: string): void; remove(id?: string): void };
declare global { interface Window { turnstile?: TurnstileApi } }

let loading: Promise<TurnstileApi> | null = null;
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true; script.defer = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile_missing")));
    script.onerror = () => { loading = null; reject(new Error("turnstile_unreachable")); };
    document.head.appendChild(script);
  });
  return loading;
}

/** The widget element to render in a form, the current answer (null until the check passes, and again once it expires or is used), and a reset for after a failed attempt. */
export function useTurnstile(): { element: ReactElement | null; token: string | null; failed: boolean; reset: () => void } {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!SITE_KEY || !box.current) return;
    let gone = false;
    loadTurnstile().then((api) => {
      if (gone || !box.current) return;
      widget.current = api.render(box.current, {
        sitekey: SITE_KEY, theme: "auto", appearance: "interaction-only",
        callback: (value: string) => { setToken(value); setFailed(false); },
        "expired-callback": () => setToken(null),
        "error-callback": () => { setToken(null); setFailed(true); },
      });
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; if (widget.current) window.turnstile?.remove(widget.current); widget.current = undefined; };
  }, []);
  const reset = useCallback(() => { setToken(null); if (widget.current) window.turnstile?.reset(widget.current); }, []);
  if (!SITE_KEY) return { element: null, token: null, failed: false, reset };
  return { element: <div ref={box} className="min-h-[1px]" data-testid="turnstile" />, token, failed, reset };
}
