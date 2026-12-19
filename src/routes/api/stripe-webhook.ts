import { createFileRoute } from "@tanstack/react-router";
import { verifyWebhookSignature, handleVerifiedEvent } from "~/lib/stripe-webhook";
// POST /api/stripe-webhook
// Stripe webhook endpoint that delivers paid materials AUTOMATICALLY on
// `checkout.session.completed`, without the buyer having to come back and click
// "Ho pagato". The manual verify endpoints (/api/tier-orders/verify,
// /api/enrollments/verify) remain as the fallback for anyone who does come back
// — both paths share the SAME idempotent delivery functions, so there is never a
// duplicate email or double referral credit.
//
// Signature: verified with stripe.webhooks.constructEvent() using the
// STRIPE_WEBHOOK_SECRET env var (to be set in [Secrets] by the lead once the
// owner registers this endpoint in the Stripe dashboard).
//
// Retry semantics:
//   - 400 on an invalid/missing signature: Stripe does NOT retry 400s, so a bad
//     payload can never trigger an infinite loop. Stripe will surface the failed
//     delivery in its dashboard instead.
//   - 200 for anything else (irrelevant events, no matching order, delivered):
//     acks Stripe so it stops retrying.
//   - 500 only when a delivery attempt actually FAILED internally (DB error, bad
//     email send): this asks Stripe to retry, which is the correct behaviour for
//     a genuinely transient failure.
export const Route = createFileRoute("/api/stripe-webhook")({ server: { handlers: {
  POST: async ({ request }) => {
    const rawBody = await request.text();
    const signature = request.headers.get("stripe-signature");
    const verified = await verifyWebhookSignature(rawBody, signature);
    if (!verified.ok) {
      return Response.json({ error: verified.reason }, { status: 400 });
    }
    const out = await handleVerifiedEvent(verified.event);
    // Transient delivery failure → ask Stripe to retry.
    if (out && out.error) {
      return Response.json({ received: true, handled: out.handled, delivered: false }, { status: 500 });
    }
    return Response.json({ received: true, handled: out.handled });
  },
} } });
