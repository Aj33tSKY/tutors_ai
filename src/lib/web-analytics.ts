/**
 * Cookieless visitor statistics with Cloudflare Web Analytics.
 *
 * What it is: a small script that reports page views, the referring site, country-level location and page-load speed. It sets no cookies, uses no
 * localStorage or sessionStorage, and builds no identifier that follows a person between visits or sites. It is free on every Cloudflare plan with no
 * traffic limit. Because it stores nothing on the visitor's device, it needs no consent banner (the privacy policy still explains it).
 *
 * How to turn it on: create the site in the Cloudflare dashboard (Analytics & Logs, Web Analytics, "Add a site"), copy its token, and add it to SITES
 * under the exact host name. The token is public (it only identifies the site, and is locked to that host), so it is safe to commit. While SITES is
 * empty nothing loads and the privacy policy says nothing about analytics. Staging is left out on purpose so test traffic does not pollute the numbers.
 * Visitors who send "Do Not Track" or Global Privacy Control are not measured at all.
 */
export const SITES: Record<string, string> = {
  // "hybridtutors.co.uk": "<token from the Cloudflare dashboard>",
};

export const ANALYTICS_ENABLED = Object.keys(SITES).length > 0;

/** The site token to use for this visitor, or null when measurement must not happen. */
export function beaconFor(host: string, signals: { doNotTrack?: string | null; globalPrivacyControl?: boolean }, sites: Record<string, string> = SITES): string | null {
  if (signals.doNotTrack === "1" || signals.doNotTrack === "yes" || signals.globalPrivacyControl === true) return null;
  const token = sites[host.toLowerCase().replace(/^www\./, "")];
  return token && /^[a-f0-9]{16,64}$/i.test(token) ? token : null;
}

let started = false;
/** Adds Cloudflare's script once, in the browser, for a configured host. Safe to call on every render. */
export function startWebAnalytics() {
  if (started || typeof document === "undefined") return;
  started = true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  const token = beaconFor(location.hostname, { doNotTrack: nav.doNotTrack, globalPrivacyControl: nav.globalPrivacyControl });
  if (!token) return;
  const script = document.createElement("script");
  script.defer = true;
  script.src = "https://static.cloudflareinsights.com/beacon.min.js";
  script.setAttribute("data-cf-beacon", JSON.stringify({ token, spa: true }));   // spa: count in-app page changes too
  document.head.appendChild(script);
}
