import Stripe from "stripe";
import { sql } from "~/db";
import { claimAndDeliverTierOrder, claimAndDeliverSilverEnrollment } from "./order-delivery";
import {
  SILVER_DEFAULT_LINK,
  SILVER_LINKS,
  SILVER_50_LINK,
  SILVER_REFERRAL_LINK,
  BRONZE_PAYMENT_LINK,
  BRONZE_50_LINK,
  BRONZE_REFERRAL_LINK,
  GOLD_PAYMENT_LINK,
  PLATINUM_PAYMENT_LINK,
  PLATINUM_REFERRAL_LINK,
} from "./payments";

/**
 * Stripe webhook correlation — how a `checkout.session.completed` event maps to
 * one of OUR orders.
 *
 * Elevate Hub sells through pre-created, STATIC Stripe Payment Links
 * (https://buy.stripe.com/...). A static link cannot carry per-customer metadata
 * and does NOT populate `client_reference_id` — Stripe has no idea which of our
 * orders a given checkout belongs to. So we cannot correlate by a Stripe-side
 * order id injected at link-creation time (that would require dynamic Checkout
 * Sessions, a bigger payment change we are deliberately NOT making here).
 *
 * Instead we correlate with the strongest signal available on the session:
 *   1. The buyer's email (session.customer_details.email — always present after
 *      a successful payment on a Payment Link).
 *   2. The exact payment link used (the session exposes `payment_link` = the
 *      `plink_...` id; we resolve it back to its buy.stripe.com `url` via the
 *      Stripe API so it matches the `stripe_payment_link` we store on orders).
 *
 * Strategy (most-reliable-first):
 *   - If we resolve the payment-link url AND it is one of our known links, we
 *     know the tier (Silver vs Bronze/Gold/Platinum) and search the matching
 *     table for the oldest PENDING order for that email + link. This is exact
 *     (the link encodes tier, course for Silver, and promo/referral variant).
 *   - Only if we CANNOT resolve the link do we fall back to email-only, taking
 *     the oldest pending order across both tables. This is rare (happens when
 *     STRIPE_SECRET_KEY is unset) and is explicitly a best-effort.
 *
 * KNOWN LIMITATION (must be surfaced to the owner): the Bronze Payment Link is
 * a SINGLE shared link sold across all courses. If one buyer has two+ PENDING
 * bronze orders (same email, same link) the webhook delivers to the OLDEST one —
 * Stripe cannot tell us which course they actually paid for from a static link.
 * The manual "Ho pagato" flow remains the precise path for that edge case (the
 * buyer clicks on the specific course page). Same applies to any repeated
 * same-link purchase by one email.
 *
 * Idempotency is guaranteed by the shared claimAndDeliver* functions: only the
 * pending → paid/active transition does the work, so Stripe delivery retries and
 * a manual click after the webhook never double-email or double-credit.
 */

// Every link that maps to a SILVER (enrollment) purchase.
const SILVER_LINK_SET = new Set<string>([
  SILVER_DEFAULT_LINK,
  ...Object.values(SILVER_LINKS),
  SILVER_50_LINK,
  SILVER_REFERRAL_LINK,
]);
// Every link that maps to a tier (Bronze/Gold/Platinum) purchase.
const TIER_LINK_SET = new Set<string>([
  BRONZE_PAYMENT_LINK,
  BRONZE_50_LINK,
  BRONZE_REFERRAL_LINK,
  GOLD_PAYMENT_LINK,
  PLATINUM_PAYMENT_LINK,
  PLATINUM_REFERRAL_LINK,
]);

let stripeClient: Stripe | null = null;
/**
 * Lazily-built Stripe client. Returns null when STRIPE_SECRET_KEY is not set —
 * the webhook then falls back to email-only correlation for the link.
 */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!stripeClient) stripeClient = new Stripe(key);
  return stripeClient;
}

/**
 * Resolve a checkout session's payment link to its buy.stripe.com URL so we can
 * match the `stripe_payment_link` stored on our orders. Returns null when the
 * session has no payment_link or the API call fails (then we use email-only).
 */
export async function resolvePaymentLinkUrl(session: Stripe.Checkout.Session): Promise<string | null> {
  const plinkId = (session as any).payment_link ?? null;
  if (typeof plinkId !== "string" || !plinkId.startsWith("plink_")) return null;
  const stripe = getStripe();
  if (!stripe) return null;
  try {
    const pl = await stripe.paymentLinks.retrieve(plinkId);
    if (pl && typeof pl.url === "string") return pl.url;
  } catch (e) {
    console.error("stripe paymentLinks.retrieve failed:", e instanceof Error ? e.message : String(e));
  }
  return null;
}

export type ResolvedOrder = { kind: "tier" | "silver"; email: string; id: string };

/**
 * Find the pending order a checkout session corresponds to. See the module
 * comment for the correlation strategy and its documented limitation.
 */
export async function findPendingOrder(
  session: Stripe.Checkout.Session,
  paymentLinkUrl: string | null,
): Promise<ResolvedOrder | null> {
  const emailRaw = (session.customer_details && (session.customer_details as any).email) || (session as any).customer_email;
  const email = typeof emailRaw === "string" ? emailRaw.trim().toLowerCase() : "";
  if (!email) return null;

  // Preferred path: exact match against a known payment link.
  if (paymentLinkUrl) {
    if (SILVER_LINK_SET.has(paymentLinkUrl)) {
      const rows = await sql`SELECT id, email FROM enrollments WHERE email = ${email} AND stripe_payment_link = ${paymentLinkUrl} AND status = 'pending' ORDER BY created_at ASC LIMIT 1`;
      return rows.length ? { kind: "silver", email, id: rows[0].id } : null;
    }
    if (TIER_LINK_SET.has(paymentLinkUrl)) {
      const rows = await sql`SELECT id, email FROM tier_orders WHERE email = ${email} AND stripe_payment_link = ${paymentLinkUrl} AND status = 'pending' ORDER BY created_at ASC LIMIT 1`;
      return rows.length ? { kind: "tier", email, id: rows[0].id } : null;
    }
    // The link resolved but isn't one of ours — don't guess across tables.
    return null;
  }

  // Fallback (link could not be resolved): email-only, oldest pending first.
  const tierRows = await sql`SELECT id, email FROM tier_orders WHERE email = ${email} AND status = 'pending' ORDER BY created_at ASC LIMIT 1`;
  if (tierRows.length) return { kind: "tier", email, id: tierRows[0].id };
  const silRows = await sql`SELECT id, email FROM enrollments WHERE email = ${email} AND status = 'pending' ORDER BY created_at ASC LIMIT 1`;
  if (silRows.length) return { kind: "silver", email, id: silRows[0].id };
  return null;
}

/**
 * True when a checkout already has a DELIVERED (paid/active) order for this
 * buyer + link — i.e. an earlier webhook (or a manual click) already delivered.
 * Used to distinguish an idempotent re-delivery from "no such order at all".
 */
async function hasDeliveredOrder(
  email: string,
  paymentLinkUrl: string | null,
  knownLink: "silver" | "tier" | null,
): Promise<boolean> {
  if (paymentLinkUrl && knownLink) {
    if (knownLink === "silver") {
      const r = await sql`SELECT 1 FROM enrollments WHERE email = ${email} AND stripe_payment_link = ${paymentLinkUrl} AND status = 'active' LIMIT 1`;
      return r.length > 0;
    }
    const r = await sql`SELECT 1 FROM tier_orders WHERE email = ${email} AND stripe_payment_link = ${paymentLinkUrl} AND status = 'paid' LIMIT 1`;
    return r.length > 0;
  }
  // No resolvable link → check both tables by email.
  const tr = await sql`SELECT 1 FROM tier_orders WHERE email = ${email} AND status = 'paid' LIMIT 1`;
  if (tr.length) return true;
  const er = await sql`SELECT 1 FROM enrollments WHERE email = ${email} AND status = 'active' LIMIT 1`;
  return er.length > 0;
}

/**
 * Handle a verified `checkout.session.completed` event: correlate it back to a
 * pending order and deliver the paid materials exactly as the manual verify flow
 * does (same shared, idempotent functions). Returns a small result for logging.
 */
export async function processCheckoutSessionCompleted(
  session: Stripe.Checkout.Session,
): Promise<{ delivered: boolean; note: string; kind?: string; email?: string }> {
  const emailRaw = (session.customer_details && (session.customer_details as any).email) || (session as any).customer_email;
  const email = typeof emailRaw === "string" ? emailRaw.trim().toLowerCase() : "";
  const paymentLinkUrl = await resolvePaymentLinkUrl(session);
  const knownLink = paymentLinkUrl
    ? SILVER_LINK_SET.has(paymentLinkUrl) ? "silver" : TIER_LINK_SET.has(paymentLinkUrl) ? "tier" : null
    : null;
  const order = await findPendingOrder(session, paymentLinkUrl);
  if (!order) {
    // If a delivered (paid/active) order already exists for this buyer + link, a
    // previous webhook or manual click already delivered → idempotent ack. This
    // is the normal Stripe-delivery-retry path.
    if (email && (await hasDeliveredOrder(email, paymentLinkUrl, knownLink))) {
      return { delivered: false, note: "already delivered (idempotent)", email };
    }
    return { delivered: false, note: "no matching pending order" };
  }
  if (order.kind === "tier") {
    const res = await claimAndDeliverTierOrder({ email: order.email, orderId: order.id });
    return {
      delivered: res.ok,
      kind: "tier",
      email: order.email,
      note: res.already ? "already delivered (idempotent)" : res.missing ? "missing" : res.ok ? "delivered" : "error",
    };
  }
  const res = await claimAndDeliverSilverEnrollment({ email: order.email, enrollmentId: order.id });
  return {
    delivered: res.ok,
    kind: "silver",
    email: order.email,
    note: res.already ? "already delivered (idempotent)" : res.missing ? "missing" : res.ok ? "delivered" : "error",
  };
}

/**
 * Dispatch an already signature-verified Stripe event. Only
 * `checkout.session.completed` on an actually-PAID session triggers delivery;
 * every other event type is acked (handled=false) so Stripe stops retrying it.
 */
export async function handleVerifiedEvent(
  event: Stripe.Event,
): Promise<{ handled: boolean; error?: boolean; result?: Awaited<ReturnType<typeof processCheckoutSessionCompleted>> }> {
  if (event.type !== "checkout.session.completed") {
    return { handled: false };
  }
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status && session.payment_status !== "paid") {
    return { handled: false, result: { delivered: false, note: "session not paid" } };
  }
  const result = await processCheckoutSessionCompleted(session);
  return { handled: true, error: result.note === "error", result };
}

/**
 * Build the canonical webhook handler body given a raw payload + signature
 * header. Reads STRIPE_WEBHOOK_SECRET from the environment. Exported as a plain
 * function so the route handler (and any test) can reach it directly with an
 * already-verified payload.
 *
 * NOTE: this must be ASYNC and use `constructEventAsync`. In this runtime
 * (Bun/node serverless) the synchronous `constructEvent` throws
 * "SubtleCryptoProvider cannot be used in a synchronous context", because it
 * needs the async WebCrypto for signature comparison. `constructEventAsync`
 * performs the identical HMAC-SHA256 verification but awaits WebCrypto, so it
 * works on Bun, node and Vercel serverless alike.
 */
export async function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): Promise<{ ok: true; event: Stripe.Event } | { ok: false; reason: string }> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return { ok: false, reason: "STRIPE_WEBHOOK_SECRET not set" };
  }
  if (!signatureHeader) {
    return { ok: false, reason: "missing stripe-signature header" };
  }
  try {
    const stripe = getStripe() ?? new Stripe("sk_test_dummy");
    const event = await stripe.webhooks.constructEventAsync(rawBody, signatureHeader, secret);
    return { ok: true, event };
  } catch (e) {
    console.error("stripe webhook signature verification failed:", e instanceof Error ? e.message : String(e));
    return { ok: false, reason: "invalid signature" };
  }
}
