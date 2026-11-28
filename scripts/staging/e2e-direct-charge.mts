// Proves the direct-charge invoice flow against the real Stripe SANDBOX, using the app's own Stripe adapter, on the staging test
// tutor's REAL connected account (the one created through the app's "Connect Stripe" button and onboarded by a person; Stripe does
// not allow a full-dashboard account to be pre-verified through the API):
//   - the student's customer is created on the tutor's account;
//   - automatic payment: the saved card is cloned onto the tutor's account, the invoice is paid there, and the platform's share
//     arrives as an application fee (the tutor, not the platform, is the seller);
//   - without a saved card the invoice is a hosted link (open).
// The test student is a throwaway Stripe customer; nothing in the app's database is changed. Sandbox keys only.
import Stripe from "stripe";
import { readFileSync } from "node:fs"; import { homedir } from "node:os";
import { stripeBilling } from "../../packages/data/src/stripe.js";

const env = Object.fromEntries(readFileSync(`${homedir()}/.tutors-backups/staging-env/worker.env`, "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const env2 = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const key = env.STRIPE_SECRET_KEY; if (!key?.startsWith("sk_test_")) throw new Error("Refusing: not a sandbox key.");
const api = new Stripe(key); const billing = stripeBilling(key)!();
const step = (name: string, detail = "") => console.log(`ok   ${name}${detail ? ` (${detail})` : ""}`);
const stamp = Date.now();

const rows = await fetch(`${env2.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/tutor_profiles?select=stripe_account_id&stripe_account_id=not.is.null&limit=5`, { headers: { apikey: env2.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env2.SUPABASE_SERVICE_ROLE_KEY}` } }).then((r) => r.json()) as Array<{ stripe_account_id: string }>;
const accountId = process.argv[2] ?? rows[0]?.stripe_account_id;
if (!accountId) throw new Error("No connected tutor account yet. Sign in as the staging test tutor and click Connect Stripe on the Payouts page, finish Stripe's test onboarding, then rerun.");
const account = { id: accountId };
try {
  if (!(await billing.payoutsReady(account.id))) throw new Error(`${account.id} cannot take card payments yet: finish its Stripe onboarding first.`);
  step("the tutor's connected account can take card payments", account.id);

  const platformCustomer = await api.customers.create({ email: "direct-charge-student@example.com", name: "Direct Charge Student" });
  const method = await api.paymentMethods.attach("pm_card_visa", { customer: platformCustomer.id });
  await api.customers.update(platformCustomer.id, { invoice_settings: { default_payment_method: method.id } });
  step("student's card saved on the platform customer", `${method.card?.brand} ${method.card?.last4}`);

  const connectedCustomer = await billing.createConnectedCustomer({ accountId: account.id, userId: `e2e-${stamp}`, email: "direct-charge-student@example.com", name: "Direct Charge Student" });
  step("student's customer created on the tutor's account", connectedCustomer);

  const base = { accountId: account.id, customerId: connectedCustomer, description: "Maths lesson", itemDescription: "Maths lesson · e2e", amountPence: 4000, feePence: 600 };
  const paid = await billing.sendInvoice({ ...base, bookingId: crypto.randomUUID(), chargeAutomatically: true, autoChargeFromCustomerId: platformCustomer.id });
  const invoice = await api.invoices.retrieve(paid.id, { expand: ["charge"] }, { stripeAccount: account.id }) as Stripe.Invoice & { charge?: Stripe.Charge | string | null };
  if (invoice.status !== "paid") throw new Error(`automatic payment did not settle: ${invoice.status}`);
  step("automatic payment settled on the tutor's account", `invoice ${invoice.id}, ${invoice.amount_paid} pence`);
  const charge = (await api.charges.list({ limit: 5 }, { stripeAccount: account.id })).data.find((c) => c.amount === 4000 && c.paid);
  if (!charge || charge.application_fee_amount !== 600) throw new Error(`the charge on the tutor's account does not carry the 600p platform fee (${charge?.application_fee_amount})`);
  step("the charge is on the tutor's account and carries the platform's share as an application fee", `${charge.id}, fee ${charge.application_fee_amount}p (${charge.application_fee})`);

  const hosted = await billing.sendInvoice({ ...base, bookingId: crypto.randomUUID(), chargeAutomatically: false, autoChargeFromCustomerId: null });
  const open = await api.invoices.retrieve(hosted.id, undefined, { stripeAccount: account.id });
  if (open.status !== "open" || !hosted.url) throw new Error(`hosted invoice not open (${open.status})`);
  step("without a saved card the invoice is a hosted link", hosted.url.slice(0, 40) + "…");
  console.log("\nDirect-charge flow passed against the Stripe sandbox.");
} finally {
  // The connected account belongs to the test tutor and stays; only the throwaway platform customer is left in the sandbox.
}
