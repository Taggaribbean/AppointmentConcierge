// Feed iCal privato per studio (AppointmentConcierge).
//
// Il percorso /api/studio/calendar.ics viene servito da ENTRAMBI i runtime
// (serve.ts e vercel-entry.ts) PRIMA del router TanStack: il router file-based
// mappa i nomi con il punto in percorsi con lo slash (calendar.ics.ts ->
// /api/studio/calendar/ics), quindi l'intercetto qui mantiene l'URL esatto con
// il token nella query string. Il token È l'autenticazione: nessun header.
//
// Mostra solo gli appuntamenti CONFERMATI (le richieste pending non ancora
// accettate non devono comparire sul calendario del telefono) da -30 giorni in
// poi.
import { sql } from "~/db";

export const ICS_PATH = "/api/studio/calendar.ics";
export const FEED_HOST = "site-phi-six-14.vercel.app";

export function icsEscape(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

// Formato UTC basic per iCal: 20260905T143000Z
export function fmtUTC(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

// RFC 5545: le righe NON devono superare i 75 ottetti; si piegano con spazio.
export function foldLine(line: string): string {
  if (line.length <= 74) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (cur.length >= 74) {
      out.push(cur);
      cur = " " + ch;
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out.join("\r\n");
}

export async function calendarIcsResponse(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== ICS_PATH) return null;
  const token = url.searchParams.get("token") ?? "";
  if (!token) return new Response("not found", { status: 404 });
  try {
    const feeds = (await sql`
      SELECT studio_account_id FROM studio_calendar_feeds WHERE token = ${token} LIMIT 1
    `) as { studio_account_id: string }[];
    if (!feeds[0]) return new Response("not found", { status: 404 });
    const accountId = feeds[0].studio_account_id;
    const rows = (await sql`
      SELECT a.id, a.starts_at, a.duration_minutes, a.notes,
             c.name AS client_name, s.name AS service_name
      FROM studio_appointments a
      LEFT JOIN studio_clients c ON c.id = a.client_id
      LEFT JOIN studio_services s ON s.id = a.service_id
      WHERE a.studio_account_id = ${accountId}
        AND a.status = 'confirmed'
        AND a.starts_at >= now() - interval '30 days'
      ORDER BY a.starts_at ASC
    `) as {
      id: string;
      starts_at: Date | string;
      duration_minutes: number | null;
      notes: string | null;
      client_name: string | null;
      service_name: string | null;
    }[];
    const now = new Date();
    const lines: string[] = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//AppointmentConcierge//Appuntamenti Studio//IT",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:Appuntamenti",
    ];
    for (const a of rows) {
      const start = new Date(a.starts_at);
      const end = new Date(start.getTime() + (a.duration_minutes ?? 0) * 60000);
      const summary =
        [a.service_name, a.client_name].filter(Boolean).join(" — ") || "Appuntamento";
      lines.push(
        "BEGIN:VEVENT",
        `UID:appt-${a.id}@appointmentconcierge`,
        `DTSTAMP:${fmtUTC(now)}`,
        `DTSTART:${fmtUTC(start)}`,
        `DTEND:${fmtUTC(end)}`,
        `SUMMARY:${icsEscape(summary)}`,
        "STATUS:CONFIRMED",
      );
      if (a.notes) lines.push(`DESCRIPTION:${icsEscape(String(a.notes))}`);
      lines.push("END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    const body = lines.map(foldLine).join("\r\n") + "\r\n";
    return new Response(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  } catch (e) {
    console.error("ics feed error", e);
    return new Response("Internal Server Error", { status: 500 });
  }
}