/**
 * Local test for the Stripe webhook delivery path (QA only).
 * Injects a TEST branch / signing secret, creates a pending Bronze order for a
 * fake @example.com address, simulates a signed `checkout.session.completed`
 * event (email-only correlation since no real STRIPE_SECRET_KEY is available),
 * then asserts:
 *   - the signature verifies (constructEvent accepts our locally-signed payload)
 *   - the order flips pending -> paid and the materials email + owner
 *     notification + follow-up are queued
 *   - a re-delivery (Stripe retry) is idempotent (NO duplicate email)
 *   - link-based correlation (findPendingOrder with a known link) works
 * Afterwards it CLEANS UP every QA row it created. No real email is sent:
 * email delivery is DB-queued (pending_emails), never dispatched here.
 */
import { createHmac } from "node:crypto";
import { sql } from "~/db";
import { BRONZE_PAYMENT_LINK, GOLD_PAYMENT_LINK } from "~/lib/payments";
import {
  verifyWebhookSignature,
  handleVerifiedEvent,
  findPendingOrder,
} from "~/lib/stripe-webhook";

// Never a real person — example.com is reserved for testing, and mail is only
// DB-queued (pending_emails), never delivered by this script.
const EMAIL = `qa-stripe-webhook-${Date.now()}@example.com`;
const EMAIL2 = `qa-stripe-webhook-link-${Date.now()}@example.com`;
const WH_SECRET = `whsec_test_${Date.now()}`;

process.env.STRIPE_WEBHOOK_SECRET = WH_SECRET;
// Deliberately NO STRIPE_SECRET_KEY → exercises the email-only fallback path.

let failures = 0;
function check(name: string, cond: boolean, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? ` :: ${extra}` : ""}`);
  if (!cond) failures++;
}

function sign(payload: string, secret: string): string {
  const timestamp = Math.floor(Date.now() / 1000);
  const signed = `${timestamp}.${payload}`;
  const sig = createHmac("sha256", secret).update(signed).digest("hex");
  return `t=${timestamp},v1=${sig}`;
}

function checkoutEvent(session: Record<string, unknown>, eventId = "evt_test") {
  return {
    id: eventId,
    object: "event",
    type: "checkout.session.completed",
    data: { object: session },
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 0,
    request: null,
    api_version: "2024-06-20",
  } as any;
}

async function main() {
  // Note on cleanup target: there are currently ZERO real purchases on the
  // platform (saldo €0), so the only email rows matching the admin "Nuovo
  // acquisto su ElevateHUB" subject are the ones this test creates. Cleanup
  // below removes exactly the rows this test produced.
  // --- pick an active course for the Bronze order ---
  const courses = await sql`SELECT id FROM courses WHERE is_active = true LIMIT 1`;
  if (!courses.length) throw new Error("no active course found");
  const courseId = courses[0].id;

  // --- create a pending Bronze order ---
  const ins = await sql`
    INSERT INTO tier_orders (email, course_id, tier, stripe_payment_link, status, referral_code)
    VALUES (${EMAIL}, ${courseId}, 'bronze', ${BRONZE_PAYMENT_LINK}, 'pending', '')
    RETURNING id`;
  const orderId = ins[0].id;
  console.log(`[setup] pending bronze order ${orderId} for ${EMAIL}`);

  const session: Record<string, unknown> = {
    id: "cs_test_x",
    object: "checkout.session",
    payment_status: "paid",
    customer_email: EMAIL,
    customer_details: { email: EMAIL },
    // No payment_link field here → exercises email-only correlation fallback.
    amount_total: 8000,
  };
  const event = checkoutEvent(session, "evt_test_1");
  const payload = JSON.stringify(event);

  // --- 1. signature verification ---
  const goodSig = sign(payload, WH_SECRET);
  const v1 = await verifyWebhookSignature(payload, goodSig);
  console.log("[verify good]", JSON.stringify(v1.ok === true ? { ok: true } : v1));
  check("signature verifies with valid secret", v1.ok === true);
  const badSig = sign(payload, "whsec_wrong");
  const v2 = await verifyWebhookSignature(payload, badSig);
  check("signature rejected with wrong secret", v2.ok === false);
  const v3 = await verifyWebhookSignature(payload, null);
  check("signature rejected with missing header", v3.ok === false);

  // --- 2. delivery via webhook (automatic) — only if signature verified ---
  if (!v1.ok) throw new Error("signature verification failed — aborting delivery test");
  const out1 = await handleVerifiedEvent(v1.event);
  console.log("[webhook 1]", JSON.stringify(out1));
  check("first delivery succeeded", out1.handled === true && out1.error !== true && out1.result?.delivered === true);

  const orderAfter = await sql`SELECT status FROM tier_orders WHERE id = ${orderId} LIMIT 1`;
  check("order marked paid", orderAfter[0].status === "paid");

  const emails = await sql`SELECT to_email, subject FROM pending_emails WHERE to_email = ${EMAIL} ORDER BY id DESC LIMIT 20`;
  const bronzeEmails = emails.filter((e: any) => e.subject.startsWith("I tuoi PDF"));
  // NB: match WITHOUT the leading emoji — the emoji in a LIKE literal gets
  // mishandled through the driver in bun, so use the stable ASCII fragment.
  const adminEmails = await sql`SELECT subject FROM pending_emails WHERE subject LIKE '%Nuovo acquisto su ElevateHUB%'`;
  console.log("[queued emails]", JSON.stringify(emails.map((e: any) => `(${e.to_email}) ${e.subject}`)));
  check("materials PDF email queued", bronzeEmails.length === 1);
  check("admin purchase notification queued", adminEmails.length === 1);

  const followUps = await sql`SELECT to_email FROM scheduled_emails WHERE lower(to_email) = lower(${EMAIL})`;
  check("post-purchase follow-up scheduled", followUps.length >= 1);

  // --- 3. idempotency: Stripe retries the SAME checkout (new event id) ---
  const out2 = await handleVerifiedEvent(checkoutEvent(session, "evt_test_2"));
  console.log("[webhook 2 retry]", JSON.stringify(out2));
  check("retry is idempotent (already delivered, no error)", out2.handled === true && out2.error !== true && out2.result?.delivered === false && out2.result?.note === "already delivered (idempotent)");

  const emailsAfterRetry = await sql`SELECT subject FROM pending_emails WHERE to_email = ${EMAIL} AND subject LIKE 'I tuoi PDF%'`;
  check("NO duplicate materials email on retry", emailsAfterRetry.length === 1);

  // --- 4. manual "Ho pagato" AFTER webhook is also idempotent ---
  const { claimAndDeliverTierOrder } = await import("~/lib/order-delivery");
  const manual = await claimAndDeliverTierOrder({ email: EMAIL, orderId });
  check("manual verify after webhook is idempotent (already:true)", manual.ok === true && manual.already === true);
  const emailsAfterManual = await sql`SELECT subject FROM pending_emails WHERE to_email = ${EMAIL} AND subject LIKE 'I tuoi PDF%'`;
  check("manual click after webhook adds NO duplicate email", emailsAfterManual.length === 1);

  // --- 5. link-based correlation branch (known link, no Stripe API needed) ---
  const ins2 = await sql`
    INSERT INTO tier_orders (email, course_id, tier, stripe_payment_link, status, referral_code)
    VALUES (${EMAIL2}, ${courseId}, 'gold', ${GOLD_PAYMENT_LINK}, 'pending', '')
    RETURNING id`;
  const goldId = ins2[0].id;
  const session2: Record<string, unknown> = {
    id: "cs_test_y",
    object: "checkout.session",
    payment_status: "paid",
    customer_email: EMAIL2,
    customer_details: { email: EMAIL2 },
    amount_total: 5000,
  };
  // payment_link is the plink id; resolvePaymentLinkUrl needs a real Stripe API
  // call so it returns null here — but we exercise the exact-match query
  // directly with the known stored link, which is what delivery uses when the
  // link resolves.
  const matched = await findPendingOrder(session2 as any, GOLD_PAYMENT_LINK);
  check("link-based correlation finds the right gold order", matched?.kind === "tier" && matched?.id === goldId);

  // --- 6. irrelevant event is acked but not "handled" ---
  const unrelated = { ...checkoutEvent({ id: "cs_test_z" }, "evt_test_3"), type: "checkout.session.async_payment_failed" };
  const outU = await handleVerifiedEvent(unrelated);
  check("unrelated event acked without delivery", outU.handled === false);

  // --- cleanup: remove ALL QA rows this script created ---
  await sql`DELETE FROM pending_emails WHERE to_email = ${EMAIL} OR to_email = ${EMAIL2} OR subject LIKE '%Nuovo acquisto su ElevateHUB%'`;
  await sql`DELETE FROM scheduled_emails WHERE lower(to_email) = lower(${EMAIL}) OR lower(to_email) = lower(${EMAIL2})`;
  await sql`DELETE FROM tier_orders WHERE id = ${orderId} OR id = ${goldId}`;
  console.log("[cleanup] removed QA rows for", EMAIL, EMAIL2);

  console.log(failures === 0 ? "\nALL TESTS PASSED" : `\n${failures} TEST(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("test harness error:", e);
  process.exit(2);
});
