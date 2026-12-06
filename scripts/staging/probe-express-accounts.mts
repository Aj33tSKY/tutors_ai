// Asks the real Stripe SANDBOX whether it will create an Express-dashboard connected account where Stripe (not the platform) carries negative-balance losses.
// Stripe's June 2026 changelog says yes (Accounts v2, API version 2026-06-24.preview); its create-account reference still lists a rule against it. This script
// settles it by trying each combination and printing what Stripe answers. It creates THROWAWAY sandbox accounts only and refuses a live key. It changes nothing in
// the app or its database. Needs a platform account that is enabled for Connect (the sandbox was not, when this was written; Stripe then answers
// non_connect_platform_accounts_v2_access_blocked, which this script reports plainly).
//
//   STRIPE_SECRET_KEY=sk_test_... node --import tsx scripts/staging/probe-express-accounts.mts
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY;
if (!key?.startsWith("sk_test_")) throw new Error("Refusing: set STRIPE_SECRET_KEY to a sandbox key (sk_test_...).");
const api = new Stripe(key, { apiVersion: "2026-06-24.preview" as never });
const stamp = Date.now();
const combinations: Array<{ label: string; dashboard: "express" | "full"; fees: "stripe" | "application"; losses: "stripe" | "application" }> = [
  { label: "full dashboard, Stripe fees, Stripe losses (what the app creates today)", dashboard: "full", fees: "stripe", losses: "stripe" },
  { label: "EXPRESS dashboard, Stripe fees, Stripe losses (the wanted one)", dashboard: "express", fees: "stripe", losses: "stripe" },
  { label: "EXPRESS dashboard, platform fees, Stripe losses", dashboard: "express", fees: "application", losses: "stripe" },
  { label: "EXPRESS dashboard, platform fees, platform losses (the old rule)", dashboard: "express", fees: "application", losses: "application" },
];
for (const combo of combinations) {
  try {
    const account = await api.v2.core.accounts.create({
      contact_email: `probe-${stamp}@example.com`, dashboard: combo.dashboard, identity: { country: "GB" },
      defaults: { currency: "gbp", responsibilities: { fees_collector: combo.fees, losses_collector: combo.losses } },
      configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
    } as never, { idempotencyKey: `probe:${stamp}:${combo.dashboard}:${combo.fees}:${combo.losses}` });
    console.log(`ACCEPTED  ${combo.label}  -> ${account.id}`);
  } catch (error) {
    const e = error as { code?: string; message?: string; raw?: { code?: string } };
    console.log(`REFUSED   ${combo.label}\n          ${e.raw?.code ?? e.code ?? "error"}: ${(e.message ?? "").slice(0, 200)}`);
  }
}
console.log("\nIf the wanted combination was ACCEPTED, tutor accounts can move to Express without the platform taking chargeback liability. See docs/stripe-hardening.md.");
