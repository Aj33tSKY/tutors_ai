/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The public Cloudflare Turnstile site key. When it is not set the bot check is off and the sign-in forms are unchanged. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
