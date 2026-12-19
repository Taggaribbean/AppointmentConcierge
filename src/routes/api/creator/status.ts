import { createFileRoute } from "@tanstack/react-router";
import { emailOf, userFor, creatorRowFor, CREATOR_MONTHLY_FEE_CENTS } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET /api/creator/status?email=… → { status, monthly_fee_cents }
// status ∈ 'none' (no creators row) | 'pending' | 'active' | 'cancelled'.
// 401 when the email does not belong to a registered user.
export const Route = createFileRoute("/api/creator/status")({ server: { handlers: {
  GET: async ({ request }) => {
    try {
      const url = new URL(request.url);
      const user = await userFor(emailOf(url.searchParams.get("email") || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      const creator = await creatorRowFor(user.id);
      return Response.json({
        status: creator ? creator.status : "none",
        monthly_fee_cents: creator ? creator.monthly_fee_cents : CREATOR_MONTHLY_FEE_CENTS,
      });
    } catch {
      return err("Impossibile caricare lo stato", 500);
    }
  },
} } });
