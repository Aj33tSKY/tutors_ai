import { z } from "zod";

const origin = z.url().refine((value) => {
  const url = new URL(value);
  return url.origin === value && (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)));
}, "Use an HTTPS origin without a trailing slash (HTTP is allowed on loopback only)");

export const configSchema = z.object({
  webOrigin: origin,
  supabaseUrl: z.url(),
  supabaseAnonKey: z.string().min(1),
  // Optional. A Supabase secret key (sb_secret_...) used ONLY on Auth calls, so Auth can rate-limit by the visitor's IP.
  supabaseAuthSecretKey: z.string().min(1).optional(),
  // Optional. Where new problem reports are emailed (needs all three). Without them reports are still saved and shown in the admin dashboard.
  resendApiKey: z.string().min(1).optional(),
  adminEmail: z.email().optional(),
  emailFrom: z.string().min(3).optional(),
  secureCookies: z.boolean(),
  commit: z.string().min(1).max(100),
});
export type ApiConfig = z.infer<typeof configSchema>;
export function readConfig(): ApiConfig {
  return configSchema.parse({
    webOrigin: process.env.APP_WEB_ORIGIN,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    supabaseAuthSecretKey: process.env.SUPABASE_AUTH_SECRET_KEY || undefined,
    resendApiKey: process.env.RESEND_API_KEY || undefined,
    adminEmail: process.env.ADMIN_REPORT_EMAIL || undefined,
    emailFrom: process.env.EMAIL_FROM || undefined,
    secureCookies: process.env.NODE_ENV === "production",
    commit: process.env.APP_COMMIT_SHA ?? "local",
  });
}
