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

// PUT    /api/studio/services/$id   -> aggiorna servizio
// DELETE /api/studio/services/$id   -> elimina servizio
export const Route = createFileRoute("/api/studio/services/$id")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const name = b.name != null ? String(b.name).trim() : null;
          if (name === "") return err("name cannot be empty");
          const duration =
            b.duration_minutes != null
              ? Math.max(0, Math.round(Number(b.duration_minutes)))
              : null;
          const price =
            b.price_cents != null ? Math.max(0, Math.round(Number(b.price_cents))) : null;
          const rows = await sql`
            UPDATE studio_services SET
              name = COALESCE(${name}, name),
              description = COALESCE(${b.description == null ? null : String(b.description)}, description),
              duration_minutes = COALESCE(${duration}, duration_minutes),
              price_cents = COALESCE(${price}, price_cents),
              price_currency = CASE WHEN ${typeof b.price_currency === "string"} THEN ${b.price_currency || "eur"} ELSE price_currency END,
              category = COALESCE(${b.category == null ? null : String(b.category)}, category),
              active = COALESCE(${typeof b.active === "boolean" ? b.active : null}, active),
              sort_order = CASE WHEN ${Number.isFinite(Number(b.sort_order))} THEN ${Number.isFinite(Number(b.sort_order)) ? Math.round(Number(b.sort_order)) : 0} ELSE sort_order END,
              updated_at = now()
            WHERE id = ${params.id} AND studio_account_id = ${account.id}
            RETURNING id, name, description, duration_minutes, price_cents, price_currency,
                      category, active, sort_order, created_at, updated_at
          `;
          if (!rows[0]) return err("Service not found", 404);
          return Response.json({ service: rows[0] });
        } catch (e) {
          console.error("studio services PUT error", e);
          return err("Unable to update service", 500);
        }
      },
      DELETE: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const rows = await sql`
            DELETE FROM studio_services WHERE id = ${params.id} AND studio_account_id = ${account.id} RETURNING id
          `;
          if (!rows[0]) return err("Service not found", 404);
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio services DELETE error", e);
          return err("Unable to delete service", 500);
        }
      },
    },
  },
});