import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createApp } from "../../apps/api/src/app.js";
import { AppError } from "../../packages/domain/src/errors.js";

const config = { webOrigin: "http://localhost:5173", supabaseUrl: "http://127.0.0.1:54321", supabaseAnonKey: "local-test-key", secureCookies: false, commit: "test-commit" };
const post = (app: ReturnType<typeof createApp>, path: string, body: object) => app.request(path, { method: "POST", headers: { origin: config.webOrigin, "content-type": "application/json" }, body: JSON.stringify(body) });

test("the bot-check answer is handed to Supabase Auth on sign-in, sign-up and password reset, and is optional", async () => {
  const seen: Record<string, unknown> = {};
  const auth = {
    signInWithPassword: async (args: unknown) => { seen.signIn = args; return { error: null }; },
    signUp: async (args: unknown) => { seen.signUp = args; return { error: null }; },
    resetPasswordForEmail: async (_email: string, options: unknown) => { seen.reset = options; return { error: null }; },
  };
  const app = createApp(config, { client: () => ({ auth }) as unknown as SupabaseClient, identify: async () => { throw new AppError(401, "unauthenticated", "Please sign in"); } });

  await post(app, "/v1/auth/sign-in", { email: "a@example.test", password: "secret-1", captchaToken: "token-in" });
  assert.deepEqual(seen.signIn, { email: "a@example.test", password: "secret-1", options: { captchaToken: "token-in" } });
  assert.equal((await post(app, "/v1/auth/sign-up", { email: "a@example.test", password: "password-123", fullName: "Alex Morgan", role: "student", captchaToken: "token-up" })).status, 202);
  assert.equal((seen.signUp as { options: { captchaToken: string } }).options.captchaToken, "token-up");
  assert.equal((await post(app, "/v1/auth/reset-password", { email: "a@example.test", captchaToken: "token-reset" })).status, 202);
  assert.equal((seen.reset as { captchaToken: string }).captchaToken, "token-reset");

  // With the check switched off the token is simply absent, and nothing breaks.
  await post(app, "/v1/auth/sign-in", { email: "b@example.test", password: "secret-2" });
  assert.deepEqual(seen.signIn, { email: "b@example.test", password: "secret-2", options: { captchaToken: undefined } });
});

test("an absurd token is refused rather than forwarded", async () => {
  const app = createApp(config, { client: () => ({ auth: { signInWithPassword: async () => ({ error: null }) } }) as unknown as SupabaseClient });
  assert.equal((await post(app, "/v1/auth/sign-in", { email: "a@example.test", password: "secret-1", captchaToken: "x".repeat(5000) })).status, 400);
});
