import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import {
  emailOf, userFor,
  CREATOR_PAYMENT_LINK, CREATOR_MONTHLY_FEE_CENTS,
} from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// POST /api/creator/activate { email } → upserts a `creators` row for the user
// (status 'pending', fee €39/month, plan_started_at NULL) and returns the
// hosted Stripe payment link for the first month.
// An already-active creator is NOT demoted (re-activating is a no-op for the
// status); a cancelled creator goes back to pending.
export const Route = createFileRoute("/api/creator/activate")({ server: { handlers: {
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      const rows = await sql`
        INSERT INTO creators (user_id, status, monthly_fee_cents, plan_started_at)
        VALUES (${user.id}, 'pending', ${CREATOR_MONTHLY_FEE_CENTS}, NULL)
        ON CONFLICT (user_id) DO UPDATE SET
          monthly_fee_cents = EXCLUDED.monthly_fee_cents,
          status = CASE WHEN creators.status = 'active' THEN 'active' ELSE 'pending' END
        RETURNING status`;
      return Response.json({ status: rows[0].status, payment_link: CREATOR_PAYMENT_LINK });
    } catch {
      return err("Impossibile attivare l'account creator", 500);
    }
  },
} } });
