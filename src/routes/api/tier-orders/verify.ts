import { createFileRoute } from "@tanstack/react-router";
import { claimAndDeliverTierOrder } from "~/lib/order-delivery";
// POST /api/tier-orders/verify
// Body: { email, orderId }
// Marks the tier order as 'paid' and delivers the purchased materials (PDF pack
// email for Bronze, consultation email for Gold, planning email for Platinum),
// credits the referrer, notifies the owner and schedules the post-purchase
// follow-up. This is the MANUAL "Ho pagato" fallback: the same delivery is also
// triggered automatically by the Stripe `checkout.session.completed` webhook
// (see /api/stripe-webhook). Both paths share the idempotent
// claimAndDeliverTierOrder() — the pending → paid UPDATE guard ensures no double
// email and no double referral credit even if webhook + manual click both fire.
export const Route = createFileRoute("/api/tier-orders/verify")({ server: { handlers: {
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const { email, orderId } = b;
      if (!email || !orderId) return Response.json({ error: "email e orderId sono obbligatori" }, { status: 400 });
      const res = await claimAndDeliverTierOrder({ email, orderId });
      if (!res.ok && res.missing) return Response.json({ error: "Ordine non trovato" }, { status: 404 });
      if (!res.ok) return Response.json({ error: "Impossibile verificare l'ordine" }, { status: 500 });
      return Response.json({ status: "paid", tier: res.tier, ...(res.already ? { already: true } : {}) });
    } catch {
      return Response.json({ error: "Impossibile verificare l'ordine" }, { status: 500 });
    }
  },
} } });
