/** Email the platform owner through Resend (the provider that already sends sign-in emails). Used by the API and the worker. */
export type OwnerEmailConfig = { resendApiKey?: string; adminEmail?: string; emailFrom?: string };

/** The settings from the environment, or null when email is not configured (then callers simply skip it). */
export function ownerEmailFromEnv(env: Record<string, string | undefined> = process.env): OwnerEmailConfig | null {
  const config = { resendApiKey: env.RESEND_API_KEY || undefined, adminEmail: env.ADMIN_REPORT_EMAIL || undefined, emailFrom: env.EMAIL_FROM || undefined };
  return config.resendApiKey && config.adminEmail && config.emailFrom ? config : null;
}

/** Best effort: never throws, and tells the caller whether the provider accepted the message. Plain text only. */
export async function sendOwnerEmail(config: OwnerEmailConfig, subject: string, text: string, send: typeof fetch = fetch): Promise<boolean> {
  if (!config.resendApiKey || !config.adminEmail || !config.emailFrom) return false;
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${config.resendApiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: config.emailFrom, to: [config.adminEmail], subject, text }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) console.error(JSON.stringify({ event: "owner_email_rejected", status: response.status }));
    return response.ok;
  } catch {
    console.error(JSON.stringify({ event: "owner_email_failed" }));
    return false;
  }
}

/** Email one person (a student or tutor) through Resend. Best effort and plain text; the caller records that it was sent only when this returns true. */
export async function sendEmail(config: { resendApiKey?: string; emailFrom?: string }, to: string, subject: string, text: string, send: typeof fetch = fetch): Promise<boolean> {
  if (!config.resendApiKey || !config.emailFrom || !to) return false;
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${config.resendApiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: config.emailFrom, to: [to], subject, text }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) console.error(JSON.stringify({ event: "email_rejected", status: response.status }));
    return response.ok;
  } catch {
    console.error(JSON.stringify({ event: "email_failed" }));
    return false;
  }
}
