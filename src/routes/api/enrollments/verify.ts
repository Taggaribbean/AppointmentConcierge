import { createFileRoute } from "@tanstack/react-router";
import { claimAndDeliverSilverEnrollment } from "~/lib/order-delivery";
// POST /api/enrollments/verify
// Body: { email, enrollmentId }
// Marks a Silver enrollment as 'active' and emails the student that their
// access is live, crediting the referrer and scheduling the post-purchase
// follow-up. This is the MANUAL "Ho pagato" fallback — the same delivery is also
// triggered automatically by the Stripe `checkout.session.completed` webhook
// (see /api/stripe-webhook). Both paths share the idempotent
// claimAndDeliverSilverEnrollment() — the pending → active UPDATE guard ensures
// no double email and no double referral credit even if webhook + manual click
// both fire.
export const Route = createFileRoute("/api/enrollments/verify")({ server: { handlers: {
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const { email, enrollmentId } = b;
      if (!email || !enrollmentId) return Response.json({ error: "email e enrollmentId sono obbligatori" }, { status: 400 });
      const res = await claimAndDeliverSilverEnrollment({ email, enrollmentId });
      if (!res.ok && res.missing) return Response.json({ error: "Iscrizione non trovata" }, { status: 404 });
      if (!res.ok) return Response.json({ error: "Impossibile verificare l'iscrizione" }, { status: 500 });
      return Response.json({ status: "active", ...(res.already ? { already: true } : {}) });
    } catch {
      return Response.json({ error: "Impossibile verificare l'iscrizione" }, { status: 500 });
    }
  },
} } });
