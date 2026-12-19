import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { sessionAccount } from "~/lib/studio-accounts";
import { ICS_PATH } from "~/lib/calendar-feed";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET /api/studio/export — portabilità dati (GDPR): esportazione JSON completa
// dei dati dell'account titolare. Richiede una SESSIONE account (email+password):
// la chiave admin non è collegata a un account e risponde 403.
//
// Filtra ogni sezione per studio_account_id = account.id (dalla migrazione 032
// la colonna esiste su tutte le tabelle studio). Le righe con colonna NULL
// (create prima della migrazione o via chiave admin) non appartengono a nessun
// account: sono escluse. Se il DB non ha ancora la colonna (backward compat),
// fallback: esporta tutto (monotenant).
export const Route = createFileRoute("/api/studio/export")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) {
          if (studioAuth(request)) {
            return err(
              "L'esportazione richiede l'accesso con email e password del titolare (la chiave admin non è collegata a un account).",
              403,
            );
          }
          return err("Unauthorized", 401);
        }
        try {
          const id = account.id;

          // Quali tabelle hanno già la colonna? (fallback monotenant se manca)
          const colRows = (await sql`
            SELECT table_name FROM information_schema.columns
            WHERE table_schema = 'public' AND column_name = 'studio_account_id'
              AND table_name IN ('studio_services','studio_clients','studio_appointments',
                                 'studio_custom_fields','studio_lists','studio_list_members',
                                 'studio_settings','studio_conversations','studio_messages','studio_approvals')
          `) as unknown as { table_name: string }[];
          const has = new Set(colRows.map((r) => r.table_name));

          const [acct] = (await sql`
            SELECT id, email, first_name, last_name, phone, studio_name,
                   privacy_consent, terms_consent, marketing_consent, created_at
            FROM studio_accounts WHERE id = ${id} LIMIT 1
          `) as unknown as Record<string, unknown>[];

          const services = has.has("studio_services")
            ? ((await sql`
                SELECT id, name, description, duration_minutes, price_cents, price_currency,
                       category, active, sort_order, payment_link, created_at, updated_at
                FROM studio_services WHERE studio_account_id = ${id}
                ORDER BY created_at ASC, name ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT id, name, description, duration_minutes, price_cents, price_currency,
                       category, active, sort_order, payment_link, created_at, updated_at
                FROM studio_services ORDER BY created_at ASC, name ASC
              `) as unknown as Record<string, unknown>[]);

          const clients = has.has("studio_clients")
            ? ((await sql`
                SELECT id, name, phone, email, instagram, notes, custom_fields, source,
                       created_at, updated_at
                FROM studio_clients WHERE studio_account_id = ${id}
                ORDER BY created_at ASC, name ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT id, name, phone, email, instagram, notes, custom_fields, source,
                       created_at, updated_at
                FROM studio_clients ORDER BY created_at ASC, name ASC
              `) as unknown as Record<string, unknown>[]);

          const appointments = has.has("studio_appointments")
            ? ((await sql`
                SELECT a.id, a.client_id, a.service_id, a.starts_at, a.duration_minutes,
                       a.status, a.notes, a.created_at, a.updated_at,
                       c.name AS client_name, s.name AS service_name
                FROM studio_appointments a
                LEFT JOIN studio_clients c ON c.id = a.client_id
                LEFT JOIN studio_services s ON s.id = a.service_id
                WHERE a.studio_account_id = ${id}
                ORDER BY a.starts_at ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT a.id, a.client_id, a.service_id, a.starts_at, a.duration_minutes,
                       a.status, a.notes, a.created_at, a.updated_at,
                       c.name AS client_name, s.name AS service_name
                FROM studio_appointments a
                LEFT JOIN studio_clients c ON c.id = a.client_id
                LEFT JOIN studio_services s ON s.id = a.service_id
                ORDER BY a.starts_at ASC
              `) as unknown as Record<string, unknown>[]);

          const conversations = has.has("studio_conversations")
            ? ((await sql`
                SELECT id, channel, external_id, client_id, state, status, created_at, updated_at
                FROM studio_conversations WHERE studio_account_id = ${id}
                ORDER BY created_at ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT id, channel, external_id, client_id, state, status, created_at, updated_at
                FROM studio_conversations ORDER BY created_at ASC
              `) as unknown as Record<string, unknown>[]);

          // Messaggi e approvazioni: tutti quelli delle conversazioni dell'account
          // (la conversazione è il confine di proprietà; cascade in cancellazione).
          const messages = has.has("studio_conversations")
            ? ((await sql`
                SELECT m.id, m.conversation_id, m.channel, m.direction, m.text, m.payload, m.created_at
                FROM studio_messages m
                WHERE m.conversation_id IN (SELECT id FROM studio_conversations WHERE studio_account_id = ${id})
                ORDER BY m.created_at ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT m.id, m.conversation_id, m.channel, m.direction, m.text, m.payload, m.created_at
                FROM studio_messages m
                ORDER BY m.created_at ASC
              `) as unknown as Record<string, unknown>[]);

          const approvals = has.has("studio_conversations")
            ? ((await sql`
                SELECT ap.id, ap.conversation_id, ap.kind, ap.question, ap.context, ap.status,
                       ap.human_note, ap.created_at, ap.resolved_at
                FROM studio_approvals ap
                WHERE ap.conversation_id IN (SELECT id FROM studio_conversations WHERE studio_account_id = ${id})
                ORDER BY ap.created_at ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT ap.id, ap.conversation_id, ap.kind, ap.question, ap.context, ap.status,
                       ap.human_note, ap.created_at, ap.resolved_at
                FROM studio_approvals ap
                ORDER BY ap.created_at ASC
              `) as unknown as Record<string, unknown>[]);

          const lists = has.has("studio_lists")
            ? ((await sql`
                SELECT id, name, description, created_at
                FROM studio_lists WHERE studio_account_id = ${id}
                ORDER BY created_at ASC, name ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT id, name, description, created_at
                FROM studio_lists ORDER BY created_at ASC, name ASC
              `) as unknown as Record<string, unknown>[]);

          const members = has.has("studio_lists")
            ? ((await sql`
                SELECT lm.id, lm.list_id, lm.email, lm.name, lm.created_at
                FROM studio_list_members lm
                WHERE lm.list_id IN (SELECT id FROM studio_lists WHERE studio_account_id = ${id})
                ORDER BY lm.created_at ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT lm.id, lm.list_id, lm.email, lm.name, lm.created_at
                FROM studio_list_members lm
                ORDER BY lm.created_at ASC
              `) as unknown as Record<string, unknown>[]);

          const customFields = has.has("studio_custom_fields")
            ? ((await sql`
                SELECT id, label, field_type, options, active, sort_order, created_at
                FROM studio_custom_fields WHERE studio_account_id = ${id}
                ORDER BY sort_order ASC, created_at ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT id, label, field_type, options, active, sort_order, created_at
                FROM studio_custom_fields ORDER BY sort_order ASC, created_at ASC
              `) as unknown as Record<string, unknown>[]);

          const settings = has.has("studio_settings")
            ? ((await sql`
                SELECT key, value FROM studio_settings WHERE studio_account_id = ${id} ORDER BY key ASC
              `) as unknown as Record<string, unknown>[])
            : ((await sql`
                SELECT key, value FROM studio_settings ORDER BY key ASC
              `) as unknown as Record<string, unknown>[]);

          // Feed iCal: info di configurazione, MAI il token (il file esportato
          // può essere portato altrove; il token è una capability URL).
          let calendarFeed: Record<string, unknown> | null = null;
          try {
            const feedRows = (await sql`
              SELECT created_at FROM studio_calendar_feeds WHERE studio_account_id = ${id} LIMIT 1
            `) as unknown as { created_at: string }[];
            if (feedRows[0]) {
              calendarFeed = { configured: true, endpoint: ICS_PATH, created_at: feedRows[0].created_at };
            }
          } catch {
            calendarFeed = null;
          }

          // Attacca messaggi/approvazioni alle conversazioni e iscritti alle liste.
          const convById = new Map<string, Record<string, unknown>>();
          for (const c of conversations) {
            c.messages = [];
            c.approvals = [];
            convById.set(String(c.id), c);
          }
          for (const m of messages) {
            convById.get(String(m.conversation_id))?.messages.push(m);
          }
          for (const a of approvals) {
            convById.get(String(a.conversation_id))?.approvals.push(a);
          }
          const listById = new Map<string, Record<string, unknown>>();
          for (const l of lists) {
            l.members = [];
            listById.set(String(l.id), l);
          }
          for (const lm of members) {
            listById.get(String(lm.list_id))?.members.push(lm);
          }

          const data = {
            format: "appointmentconcierge-export/v1",
            exported_at: new Date().toISOString(),
            account: acct ?? null,
            services,
            clients,
            appointments,
            conversations,
            lists,
            custom_fields: customFields,
            settings,
            calendar_feed: calendarFeed,
          };
          const counts = {
            services: services.length,
            clients: clients.length,
            appointments: appointments.length,
            conversations: conversations.length,
            messages: messages.length,
            approvals: approvals.length,
            lists: lists.length,
            list_members: members.length,
            custom_fields: customFields.length,
            settings: settings.length,
          };
          const filename = `appointmentconcierge-export-${new Date().toISOString().slice(0, 10)}.json`;
          return Response.json({ filename, counts, data });
        } catch (e) {
          console.error("studio export GET error", e);
          return err("Unable to export data", 500);
        }
      },
    },
  },
});
