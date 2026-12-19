import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { sessionAccount } from "~/lib/studio-accounts";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

async function requireAccount(request: Request): Promise<{ id: string } | Response> {
  const account = await sessionAccount(request);
  if (!account) {
    if (studioAuth(request)) {
      return Response.json(
        { error: "Questa operazione richiede l'accesso con email e password del titolare (la chiave admin non \u00e8 collegata a un account)." },
        { status: 403 },
      );
    }
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return account;
}

// GET /api/studio/email-sends -> ultimi invii email dalle liste dello studio
export const Route = createFileRoute("/api/studio/email-sends")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const sends = await sql`
            SELECT id, list_id, list_name, subject, total_count, sent_count, skipped_count,
                   error_count, created_at
            FROM studio_email_sends
            WHERE studio_account_id = ${account.id}
            ORDER BY created_at DESC
            LIMIT 50
          `;
          return Response.json({ sends });
        } catch (e) {
          console.error("studio email-sends GET error", e);
          return err("Unable to load email sends", 500);
        }
      },
    },
  },
});
