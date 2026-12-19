import { createFileRoute } from "@tanstack/react-router";
import { emailOf, userFor, creatorRowFor, CREATOR_PAYMENT_LINK } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// POST /api/creator/confirm { email }
// Called by a 'pending' creator after completing the Stripe payment. In v1 this
// is a notification-only call: the status STAYS 'pending' and the team verifies
// the payment on Stripe before approving via /api/admin/creators/approve.
// No email is sent from this flow (owner decision pending on creator emails).
export const Route = createFileRoute("/api/creator/confirm")({ server: { handlers: {
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      const creator = await creatorRowFor(user.id);
      if (!creator) return err("Nessun account creator: attiva prima il tuo account", 400);
      return Response.json({ status: creator.status, payment_link: CREATOR_PAYMENT_LINK });
    } catch {
      return err("Impossibile confermare il pagamento", 500);
    }
  },
} } });
