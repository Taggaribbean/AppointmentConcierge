// AppointmentConcierge — Riepilogo (summary) endpoint.
// GET /api/studio/overview?week=ISO   -> contatti del giorno, calendario della settimana
//    (lun-dom che contiene "week", default: settimana corrente), % occupazione, metriche.
// Auth: stessa chiave admin degli altri endpoint /api/studio (header x-api-key).
// Tempi calcolati in ora locale del server (JS Date), coerente col resto dell'app.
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

const DAY_KEYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
const DAY_SHORT = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"] as const;

// Stessi default di SettingsTab.
const DEFAULT_DAYS: Record<string, { open: string; close: string; open_day: boolean }> = {
  monday: { open: "09:00", close: "18:00", open_day: true },
  tuesday: { open: "09:00", close: "18:00", open_day: true },
  wednesday: { open: "09:00", close: "18:00", open_day: true },
  thursday: { open: "09:00", close: "18:00", open_day: true },
  friday: { open: "09:00", close: "18:00", open_day: true },
  saturday: { open: "09:00", close: "13:00", open_day: true },
  sunday: { open: "09:00", close: "13:00", open_day: false },
};

type Row = Record<string, unknown>;

/** Lunedì (00:00 locale) della settimana che contiene `d`. */
function mondayOf(d: Date): Date {
  const copy = new Date(d);
  const dow = (copy.getDay() + 6) % 7; // 0 = lunedì
  copy.setDate(copy.getDate() - dow);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Chiave locale YYYY-MM-DD di una data. */
function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "HH:MM" -> minuti dal mezzanotte. */
function parseHM(t: unknown): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? ""));
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

export const Route = createFileRoute("/api/studio/overview")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const url = new URL(request.url);
          const weekParam = url.searchParams.get("week");
          let weekStart = mondayOf(new Date());
          if (weekParam) {
            const parsed = new Date(weekParam);
            if (!isNaN(parsed.getTime())) weekStart = mondayOf(parsed);
          }
          const weekEnd = new Date(weekStart);
          weekEnd.setDate(weekEnd.getDate() + 7);
          const weekStartISO = weekStart.toISOString();
          const weekEndISO = weekEnd.toISOString();

          const now = new Date();
          const todayStart = new Date(now);
          todayStart.setHours(0, 0, 0, 0);
          const tomorrowStart = new Date(todayStart);
          tomorrowStart.setDate(tomorrowStart.getDate() + 1);
          const d30 = new Date(now);
          d30.setDate(d30.getDate() - 30);
          const d30ISO = d30.toISOString();

          // Lancio tutte le query in parallelo (client neon HTTP).
          const apptP = sql`
            SELECT a.id, a.client_id, a.service_id, a.starts_at, a.duration_minutes, a.status,
                   c.name AS client_name, c.phone AS client_phone, c.email AS client_email,
                   c.instagram AS client_instagram, c.notes AS client_notes,
                   c.custom_fields AS client_custom_fields,
                   s.name AS service_name, s.price_cents
            FROM studio_appointments a
            LEFT JOIN studio_clients c ON c.id = a.client_id
            LEFT JOIN studio_services s ON s.id = a.service_id
            WHERE a.studio_account_id = ${account.id}
              AND a.starts_at >= ${weekStartISO} AND a.starts_at < ${weekEndISO}
              AND a.status <> 'cancelled'
            ORDER BY a.starts_at ASC
          `;
          const clientsP = sql`
            SELECT count(*)::int AS c FROM studio_clients
            WHERE studio_account_id = ${account.id}
              AND created_at >= ${d30ISO}
          `;
          const topP = sql`
            SELECT s.name AS name, count(*)::int AS bookings
            FROM studio_appointments a
            JOIN studio_services s ON s.id = a.service_id
            WHERE a.studio_account_id = ${account.id}
              AND a.status <> 'cancelled' AND a.starts_at >= ${d30ISO}
            GROUP BY s.name
            ORDER BY bookings DESC, s.name ASC
            LIMIT 1
          `;
          const revP = sql`
            SELECT COALESCE(SUM(s.price_cents), 0)::int AS total
            FROM studio_appointments a
            JOIN studio_services s ON s.id = a.service_id
            WHERE a.studio_account_id = ${account.id}
              AND a.status <> 'cancelled'
              AND a.starts_at >= ${weekStartISO} AND a.starts_at < ${weekEndISO}
          `;
          const apprP = sql`
            SELECT count(*)::int AS c FROM studio_approvals a
            JOIN studio_conversations c ON c.id = a.conversation_id
            WHERE a.status = 'pending' AND c.studio_account_id = ${account.id}
          `;
          const convsP = sql`
            SELECT c.id, c.status, c.state, c.channel, c.external_id, c.updated_at,
              cl.name AS client_name,
              (SELECT count(*)::int FROM studio_messages m
                 WHERE m.conversation_id = c.id AND m.direction = 'in') AS in_count,
              (SELECT count(*)::int FROM studio_messages m
                 WHERE m.conversation_id = c.id AND m.direction = 'out') AS out_count
            FROM studio_conversations c
            LEFT JOIN studio_clients cl ON cl.id = c.client_id
            WHERE c.studio_account_id = ${account.id}
              AND c.created_at >= ${todayStart.toISOString()}
              AND c.created_at < ${tomorrowStart.toISOString()}
            ORDER BY c.updated_at DESC
          `;
          const settingsP = sql`SELECT key, value FROM studio_settings WHERE studio_account_id = ${account.id} OR studio_account_id IS NULL ORDER BY key ASC`;
          // --- Dettaglio riquadri Riepilogo (cliccabili): array accanto ai conteggi ---
          const topAllP = sql`
            SELECT s.name AS name, count(*)::int AS bookings
            FROM studio_appointments a
            JOIN studio_services s ON s.id = a.service_id
            WHERE a.studio_account_id = ${account.id}
              AND a.status <> 'cancelled' AND a.starts_at >= ${d30ISO}
            GROUP BY s.name
            ORDER BY bookings DESC, s.name ASC
            LIMIT 10
          `;
          const newClientsP = sql`
            SELECT id, name, phone, created_at FROM studio_clients
            WHERE studio_account_id = ${account.id}
              AND created_at >= ${d30ISO}
            ORDER BY created_at DESC
            LIMIT 50
          `;
          const apprDetailP = sql`
            SELECT a.id, a.kind, a.question, a.context, a.status, a.human_note,
                   a.created_at, a.resolved_at, c.channel, cl.name AS client_name
            FROM studio_approvals a
            JOIN studio_conversations c ON c.id = a.conversation_id
            LEFT JOIN studio_clients cl ON cl.id = c.client_id
            WHERE c.studio_account_id = ${account.id}
              AND (a.status = 'pending'
               OR a.created_at >= ${todayStart.toISOString()}
               OR (a.resolved_at IS NOT NULL AND a.resolved_at >= ${todayStart.toISOString()}))
            ORDER BY CASE WHEN a.status = 'pending' THEN 0 ELSE 1 END, a.created_at DESC
            LIMIT 100
          `;
          const todayApptP = sql`
            SELECT a.id, a.starts_at, a.duration_minutes, a.status,
                   c.name AS client_name, s.name AS service_name, s.price_cents
            FROM studio_appointments a
            LEFT JOIN studio_clients c ON c.id = a.client_id
            LEFT JOIN studio_services s ON s.id = a.service_id
            WHERE a.studio_account_id = ${account.id}
              AND a.starts_at >= ${todayStart.toISOString()}
              AND a.starts_at < ${tomorrowStart.toISOString()}
              AND a.status <> 'cancelled'
            ORDER BY a.starts_at ASC
          `;

          const [apptRows, clientRows, topRows, revRows, apprRows, convRows, settingsRows, topAllRows, newClientRows, apprDetailRows, todayApptRows] =
            (await Promise.all([apptP, clientsP, topP, revP, apprP, convsP, settingsP, topAllP, newClientsP, apprDetailP, todayApptP])) as [
              Row[],
              Row[],
              Row[],
              Row[],
              Row[],
              Row[],
              Row[],
              Row[],
              Row[],
              Row[],
              Row[],
            ];

          // --- Orari di lavoro (merge coi default come in SettingsTab) ---
          const bh: Record<string, { open: string; close: string; open_day: boolean }> = {
            ...DEFAULT_DAYS,
          };
          for (const r of settingsRows) {
            if (r.key === "business_hours" && r.value && typeof r.value === "object") {
              const v = r.value as Record<string, unknown>;
              for (const day of DAY_KEYS) {
                const dv = v[day] as { open?: string; close?: string; open_day?: boolean } | undefined;
                if (dv) bh[day] = { ...bh[day], ...dv };
              }
            }
          }

          // --- Appuntamenti raggruppati per giorno ---
          const byDay: Record<string, Row[]> = {};
          for (const a of apptRows) {
            const key = dateKey(new Date(String(a.starts_at)));
            (byDay[key] ??= []).push(a);
          }

          const days = DAY_KEYS.map((dayKeyName, i) => {
            const d = new Date(weekStart);
            d.setDate(weekStart.getDate() + i);
            const key = dateKey(d);
            const hours = bh[dayKeyName];
            const openMin = hours ? parseHM(hours.open) : 540;
            const closeMin = hours ? parseHM(hours.close) : 1080;
            const available = hours?.open_day ? Math.max(0, closeMin - openMin) : 0;

            let occupied = 0;
            const appointments: Row[] = (byDay[key] ?? []).map((a) => {
              const dur = a.duration_minutes != null ? Math.max(0, Math.round(Number(a.duration_minutes))) : 60;
              if (available > 0) {
                const start = new Date(String(a.starts_at));
                const startMin = start.getHours() * 60 + start.getMinutes();
                const endMin = startMin + dur;
                occupied += Math.max(0, Math.min(endMin, closeMin) - Math.max(startMin, openMin));
              }
              return {
                id: a.id,
                client_id: a.client_id ?? null,
                client_name: a.client_name ?? null,
                client_phone: a.client_phone ?? null,
                client_email: a.client_email ?? null,
                client_instagram: a.client_instagram ?? null,
                client_notes: a.client_notes ?? null,
                client_custom_fields: (a.client_custom_fields as Record<string, string> | null) ?? null,
                service_name: a.service_name ?? null,
                starts_at: a.starts_at,
                duration_minutes: dur,
                status: a.status ?? "pending",
                price_cents: a.price_cents != null ? Math.round(Number(a.price_cents)) : null,
              };
            });

            return {
              date: key,
              name: DAY_SHORT[i],
              appointments,
              occupied_minutes: Math.round(occupied),
              available_minutes: available,
              open_minutes: openMin,
              close_minutes: closeMin,
              occupancy_pct: available > 0 ? Math.round((occupied / available) * 100) : null,
            };
          });

          // --- Contatti del giorno ---
          // Classificazione ESISTENTE (i bucket possono sovrapporsi: una conversazione
          // sta in piu' bucket se soddisfa piu' condizioni, come i conteggi storici).
          // Riempie sia i contatori che gli array di dettaglio.
          const convDetail = (c: Row) => ({
            id: String(c.id),
            channel: String(c.channel ?? "simulation"),
            external_id: (c.external_id as string | null) ?? null,
            client_name: (c.client_name as string | null) ?? null,
            in_count: Math.round(Number(c.in_count ?? 0)),
            out_count: Math.round(Number(c.out_count ?? 0)),
            updated_at: (c.updated_at as string | null) ?? null,
          });
          const bucketsDetail: {
            da_gestire: ReturnType<typeof convDetail>[];
            da_confermare: ReturnType<typeof convDetail>[];
            gestiti: ReturnType<typeof convDetail>[];
          } = { da_gestire: [], da_confermare: [], gestiti: [] };
          let da_gestire = 0;
          let da_confermare = 0;
          let gestiti = 0;
          for (const c of convRows) {
            // Una conversazione puo' stare in piu' bucket (come i conteggi storici):
            // aggiorna i contatori con la logica esistente e riempi gli array di dettaglio.
            const state = (c.state ?? {}) as Record<string, unknown>;
            const last = state.last as Record<string, unknown> | undefined;
            const hasPropose = !!(last && last.proposeSlots);
            const hasCreate = !!(last && last.createAppointment);
            if (c.status === "active" && Number(c.in_count ?? 0) > 0) {
              da_gestire += 1;
              bucketsDetail.da_gestire.push(convDetail(c));
            }
            if (c.status === "active" && hasPropose && !hasCreate) {
              da_confermare += 1;
              bucketsDetail.da_confermare.push(convDetail(c));
            }
            if (Number(c.out_count ?? 0) > 0 || c.status === "closed") {
              gestiti += 1;
              bucketsDetail.gestiti.push(convDetail(c));
            }
          }

          // --- Metriche ---
          const topService =
            topRows[0] && topRows[0].name != null
              ? { name: String(topRows[0].name), bookings: Math.round(Number(topRows[0].bookings ?? 0)) }
              : null;

          return Response.json({
            contacts: {
              today_total: convRows.length,
              da_gestire,
              da_confermare,
              gestiti,
              buckets_detail: bucketsDetail,
            },
            week: {
              start: dateKey(weekStart),
              days,
            },
            metrics: {
              new_clients_30d: Math.round(Number(clientRows[0]?.c ?? 0)),
              new_clients_detail: newClientRows.map((r) => ({
                id: String(r.id),
                name: String(r.name ?? ""),
                phone: (r.phone as string | null) ?? null,
                created_at: String(r.created_at ?? ""),
              })),
              top_service: topService,
              top_services_detail: topAllRows.map((r) => ({
                name: String(r.name ?? ""),
                bookings: Math.round(Number(r.bookings ?? 0)),
              })),
              potential_revenue_cents: Math.round(Number(revRows[0]?.total ?? 0)),
              revenue_detail: apptRows.map((a) => ({
                service_name: (a.service_name as string | null) ?? null,
                client_name: (a.client_name as string | null) ?? null,
                starts_at: String(a.starts_at ?? ""),
                price_cents:
                  a.price_cents != null ? Math.round(Number(a.price_cents)) : null,
              })),
              pending_approvals: Math.round(Number(apprRows[0]?.c ?? 0)),
            },
            approvals_detail: apprDetailRows.map((a) => ({
              id: String(a.id),
              kind: String(a.kind ?? "other"),
              question: String(a.question ?? ""),
              context: (a.context ?? {}) as Record<string, unknown>,
              status: String(a.status ?? "pending"),
              human_note: (a.human_note as string | null) ?? null,
              created_at: String(a.created_at ?? ""),
              resolved_at: (a.resolved_at as string | null) ?? null,
              channel: String(a.channel ?? "simulation"),
              client_name: (a.client_name as string | null) ?? null,
            })),
            today_appointments: todayApptRows.map((a) => ({
              id: String(a.id),
              client_name: (a.client_name as string | null) ?? null,
              service_name: (a.service_name as string | null) ?? null,
              starts_at: String(a.starts_at ?? ""),
              duration_minutes:
                a.duration_minutes != null ? Math.round(Number(a.duration_minutes)) : 60,
              status: String(a.status ?? "pending"),
              price_cents:
                a.price_cents != null ? Math.round(Number(a.price_cents)) : null,
            })),
          });
        } catch (e) {
          console.error("studio overview GET error", e);
          return err("Unable to load overview", 500);
        }
      },
    },
  },
});