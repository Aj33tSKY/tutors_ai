/**
 * Whether the Cloudflare Turnstile bot check is switched on in this build. The site key is public and is read from the build environment (VITE_TURNSTILE_SITE_KEY,
 * available to the Vite app and to the prerender that builds the public pages from it). Anywhere text must only be true when the check is running, such as the privacy
 * policy's cookie table, reads this. Unset means off: no script loads and the forms are unchanged.
 */
export const TURNSTILE_ENABLED = Boolean((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_TURNSTILE_SITE_KEY);
