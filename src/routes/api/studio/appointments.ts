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

const STATUSES = ["pending", "confirmed", "completed", "cancelled"];

// GET  /api/studio/appointments           -> lista appuntamenti, ?from=&to= per intervallo (ISO), join cliente+servizio
// POST /api/studio/appointments           -> crea appuntamento (duration_minutes dal servizio se non passato)
export const Route = createFileRoute("/api/studio/appointments")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const url = new URL(request.url);
          const from = url.searchParams.get("from");
          const to = url.searchParams.get("to");
          const rows = from || to
            ? await sql`
                SELECT a.id, a.client_id, a.service_id, a.starts_at, a.duration_minutes,
                       a.status, a.notes, a.created_at, a.updated_at,
                       c.name AS client_name,
                       s.name AS service_name,
                       s.price_cents AS service_price_cents
                FROM studio_appointments a
                LEFT JOIN studio_clients c ON c.id = a.client_id
                LEFT JOIN studio_services s ON s.id = a.service_id
                WHERE a.studio_account_id = ${account.id}
                  AND (${from == null} OR a.starts_at >= ${from})
                  AND (${to == null} OR a.starts_at < ${to})
                ORDER BY a.starts_at ASC
              `
            : await sql`
                SELECT a.id, a.client_id, a.service_id, a.starts_at, a.duration_minutes,
                       a.status, a.notes, a.created_at, a.updated_at,
                       c.name AS client_name,
                       s.name AS service_name,
                       s.price_cents AS service_price_cents
                FROM studio_appointments a
                LEFT JOIN studio_clients c ON c.id = a.client_id
                LEFT JOIN studio_services s ON s.id = a.service_id
                WHERE a.studio_account_id = ${account.id}
                ORDER BY a.starts_at ASC
              `;
          return Response.json({ appointments: rows });
        } catch (e) {
          console.error("studio appointments GET error", e);
          return err("Unable to load appointments", 500);
        }
      },
      POST: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          if (!b.client_id) return err("client_id is required");
          if (!b.starts_at) return err("starts_at is required");
          // Se duration_minutes non passato, lo prendiamo dal servizio (stesso account).
          let duration = b.duration_minutes != null ? Math.max(0, Math.round(Number(b.duration_minutes))) : null;
          if (duration == null && b.service_id) {
            const svc = await sql`SELECT duration_minutes FROM studio_services WHERE id = ${b.service_id} AND studio_account_id = ${account.id} LIMIT 1`;
            if (svc[0]?.duration_minutes != null) duration = Math.max(0, Math.round(Number(svc[0].duration_minutes)));
          }
          if (duration == null) return err("duration_minutes is required (no service duration available)");
          const statusRaw = String(b.status ?? "confirmed");
          if (!STATUSES.includes(statusRaw)) return err("invalid status");
          // Il cliente deve appartenere allo stesso account (isolamento tenant).
          const [own] = await sql`SELECT id FROM studio_clients WHERE id = ${b.client_id} AND studio_account_id = ${account.id} LIMIT 1`;
          if (!own) return err("Client not found", 404);
          let ownSvc: unknown = null;
          if (b.service_id != null) {
            const [sv] = await sql`SELECT id FROM studio_services WHERE id = ${b.service_id} AND studio_account_id = ${account.id} LIMIT 1`;
            if (!sv) return err("Service not found", 404);
            ownSvc = sv;
          }
          void ownSvc;
          const rows = await sql`
            INSERT INTO studio_appointments (client_id, service_id, starts_at, duration_minutes, status, notes, studio_account_id)
            VALUES (${b.client_id}, ${b.service_id == null ? null : b.service_id}, ${b.starts_at}, ${duration},
                    ${statusRaw}, ${b.notes == null ? null : String(b.notes)}, ${account.id})
            RETURNING id, client_id, service_id, starts_at, duration_minutes, status, notes, created_at, updated_at
          `;
          const appt = rows[0];
          const [client] = await sql`SELECT name FROM studio_clients WHERE id = ${b.client_id} AND studio_account_id = ${account.id} LIMIT 1`;
          const [service] = b.service_id
            ? await sql`SELECT name, price_cents FROM studio_services WHERE id = ${b.service_id} AND studio_account_id = ${account.id} LIMIT 1`
            : [];
          return Response.json({
            appointment: { ...appt, client_name: client?.name ?? null, service_name: service?.name ?? null, service_price_cents: service?.price_cents ?? null },
          }, { status: 201 });
        } catch (e) {
          console.error("studio appointments POST error", e);
          return err("Unable to create appointment", 500);
        }
      },
    },
  },
});