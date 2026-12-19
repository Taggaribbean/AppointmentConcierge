import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { emailOf, userFor } from "~/lib/creator-api";

const ADMIN_KEY = "elevate-admin-2026";
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// POST /api/admin/creators/approve { email }  (x-api-key: elevate-admin-2026)
// Manual approval after the team verified the Stripe payment for the first
// month: sets status='active' and plan_started_at=now(). No admin UI in v1 —
// the lead/owner calls this endpoint (curl or the admin console).
export const Route = createFileRoute("/api/admin/creators/approve")({ server: { handlers: {
  POST: async ({ request }) => {
    if (request.headers.get("x-api-key") !== ADMIN_KEY) return err("Unauthorized", 401);
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Utente non trovato", 404);
      const rows = await sql`
        UPDATE creators
        SET status = 'active', plan_started_at = now()
        WHERE user_id = ${user.id}
        RETURNING *`;
      if (!rows.length) return err("Nessun account creator in attesa per questo utente", 404);
      return Response.json({ creator: rows[0] });
    } catch {
      return err("Impossibile approvare il creator", 500);
    }
  },
} } });
