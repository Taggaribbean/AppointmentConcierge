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

// GET  /api/studio/services         -> lista servizi (anche inattivi), ordinati per sort_order
// POST /api/studio/services         -> crea servizio
export const Route = createFileRoute("/api/studio/services")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const services = await sql`
            SELECT id, name, description, duration_minutes, price_cents, price_currency,
                   category, active, sort_order, created_at, updated_at
            FROM studio_services
            WHERE studio_account_id = ${account.id}
            ORDER BY sort_order ASC, name ASC
          `;
          return Response.json({ services });
        } catch (e) {
          console.error("studio services GET error", e);
          return err("Unable to load services", 500);
        }
      },
      POST: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const name = String(b.name ?? "").trim();
          if (!name) return err("name is required");
          const duration = b.duration_minutes == null ? null : Math.max(0, Math.round(Number(b.duration_minutes)));
          const price = b.price_cents == null ? null : Math.max(0, Math.round(Number(b.price_cents)));
          const rows = await sql`
            INSERT INTO studio_services (name, description, duration_minutes, price_cents, price_currency, category, active, sort_order, studio_account_id)
            VALUES (${name}, ${b.description == null ? null : String(b.description)}, ${duration}, ${price},
                    ${b.price_currency === "usd" ? "usd" : "eur"}, ${b.category == null ? null : String(b.category)},
                    ${b.active === false ? false : true}, ${Number.isFinite(Number(b.sort_order)) ? Math.round(Number(b.sort_order)) : 0}, ${account.id})
            RETURNING id, name, description, duration_minutes, price_cents, price_currency,
                      category, active, sort_order, created_at, updated_at
          `;
          return Response.json({ service: rows[0] }, { status: 201 });
        } catch (e) {
          console.error("studio services POST error", e);
          return err("Unable to create service", 500);
        }
      },
    },
  },
});