// Invito .ics per singolo appuntamento (AppointmentConcierge).
//
// Quando un appuntamento viene CONFERMATO, il messaggio di conferma contiene
// un link "Aggiungi al calendario" verso /api/studio/appointment.ics?token=...
// Il token E' l'autenticazione (come il feed di calendario): nessun header.
// Servito da ENTRAMBI i runtime (serve.ts e vercel-entry.ts) PRIMA del router
// TanStack, che mappa i nomi con il punto in percorsi con lo slash.
import { randomBytes } from "node:crypto";
import { sql } from "~/db";
import { foldLine, fmtUTC, icsEscape } from "~/lib/calendar-feed";

export const APPOINTMENT_ICS_PATH = "/api/studio/appointment.ics";
export const APPOINTMENT_ICS_HOST = "site-phi-six-14.vercel.app";

export function buildAppointmentIcs(a: {
  id: string;
  startsAt: string | Date;
  durationMinutes: number;
  serviceName: string | null;
  clientName: string | null;
  notes: string | null;
}): string {
  const start = a.startsAt instanceof Date ? a.startsAt : new Date(a.startsAt);
  const end = new Date(start.getTime() + a.durationMinutes * 60000);
  const summary =
    [a.serviceName, a.clientName].filter(Boolean).join(" \u2014 ") || "Appuntamento";
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AppointmentConcierge//Appuntamento Singolo//IT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:appt-${a.id}@appointmentconcierge`,
    `DTSTAMP:${fmtUTC(new Date())}`,
    `DTSTART:${fmtUTC(start)}`,
    `DTEND:${fmtUTC(end)}`,
    `SUMMARY:${icsEscape(summary)}`,
    "STATUS:CONFIRMED",
  ];
  if (a.notes) lines.push(`DESCRIPTION:${icsEscape(String(a.notes))}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

export function appointmentIcsUrl(token: string): string {
  return `https://${APPOINTMENT_ICS_HOST}${APPOINTMENT_ICS_PATH}?token=${token}`;
}

export async function ensureAppointmentIcsToken(appointmentId: string): Promise<string | null> {
  const rows = (await sql`SELECT ics_token FROM studio_appointments WHERE id = ${appointmentId} LIMIT 1`) as {
    ics_token: string | null;
  }[];
  if (!rows[0]) return null;
  if (rows[0].ics_token) return rows[0].ics_token;
  const token = randomBytes(24).toString("hex");
  await sql`UPDATE studio_appointments SET ics_token = ${token} WHERE id = ${appointmentId}`;
  return token;
}

export async function appointmentIcsResponse(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== APPOINTMENT_ICS_PATH) return null;
  const token = url.searchParams.get("token") ?? "";
  if (!token) return new Response("not found", { status: 404 });
  try {
    const rows = (await sql`
      SELECT a.id, a.starts_at, a.duration_minutes, a.notes,
             c.name AS client_name, s.name AS service_name
      FROM studio_appointments a
      LEFT JOIN studio_clients c ON c.id = a.client_id
      LEFT JOIN studio_services s ON s.id = a.service_id
      WHERE a.ics_token = ${token}
      LIMIT 1
    `) as {
      id: string;
      starts_at: Date | string;
      duration_minutes: number | null;
      notes: string | null;
      client_name: string | null;
      service_name: string | null;
    }[];
    const row = rows[0];
    if (!row) return new Response("not found", { status: 404 });
    const body = buildAppointmentIcs({
      id: String(row.id),
      startsAt: row.starts_at,
      durationMinutes: row.duration_minutes ?? 60,
      serviceName: row.service_name,
      clientName: row.client_name,
      notes: row.notes,
    });
    return new Response(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  } catch (e) {
    console.error("appointment ics error", e);
    return new Response("Internal Server Error", { status: 500 });
  }
}
