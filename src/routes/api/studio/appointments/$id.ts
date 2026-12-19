import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { sessionAccount } from "~/lib/studio-accounts";
import { ensureAppointmentIcsToken } from "~/lib/appointment-ics";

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

// PUT    /api/studio/appointments/$id   -> riprogramma (starts_at) / cambia status
// DELETE /api/studio/appointments/$id   -> elimina appuntamento
export const Route = createFileRoute("/api/studio/appointments/$id")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          if (b.status != null && !STATUSES.includes(String(b.status))) return err("invalid status");
          const rows = await sql`
            UPDATE studio_appointments SET
              client_id = COALESCE(${b.client_id ?? null}, client_id),
              service_id = CASE WHEN ${b.service_id !== undefined} THEN ${b.service_id != null ? b.service_id : null} ELSE service_id END,
              starts_at = COALESCE(${b.starts_at ?? null}, starts_at),
              duration_minutes = CASE WHEN ${b.duration_minutes != null} THEN ${b.duration_minutes != null ? Math.max(0, Math.round(Number(b.duration_minutes))) : null} ELSE duration_minutes END,
              status = COALESCE(${b.status ?? null}, status),
              notes = CASE WHEN ${typeof b.notes === "string"} THEN ${typeof b.notes === "string" ? b.notes : null} ELSE notes END,
              updated_at = now()
            WHERE id = ${params.id} AND studio_account_id = ${account.id}
            RETURNING id, client_id, service_id, starts_at, duration_minutes, status, notes, created_at, updated_at
          `;
          if (!rows[0]) return err("Appointment not found", 404);
          if (rows[0].status === "confirmed") {
            try { await ensureAppointmentIcsToken(String(rows[0].id)); } catch (e) { console.error("appointment ics token error", e); }
          }
          const appt = rows[0];
          const [client] = await sql`SELECT name FROM studio_clients WHERE id = ${appt.client_id} AND studio_account_id = ${account.id} LIMIT 1`;
          const [service] = appt.service_id
            ? await sql`SELECT name, price_cents FROM studio_services WHERE id = ${appt.service_id} AND studio_account_id = ${account.id} LIMIT 1`
            : [];
          return Response.json({
            appointment: { ...appt, client_name: client?.name ?? null, service_name: service?.name ?? null, service_price_cents: service?.price_cents ?? null },
          });
        } catch (e) {
          console.error("studio appointments PUT error", e);
          return err("Unable to update appointment", 500);
        }
      },
      DELETE: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const rows = await sql`
            DELETE FROM studio_appointments WHERE id = ${params.id} AND studio_account_id = ${account.id} RETURNING id
          `;
          if (!rows[0]) return err("Appointment not found", 404);
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio appointments DELETE error", e);
          return err("Unable to delete appointment", 500);
        }
      },
    },
  },
});