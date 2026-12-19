import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { requireStudioAccount } from "~/lib/studio-leads";
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET  /api/studio/leads  -> tutte le lead dell'account (filtri opzionali in query)
// POST /api/studio/leads  -> creazione manuale (percorso gruppi Facebook / inserzioni)
export const Route = createFileRoute("/api/studio/leads")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const url = new URL(request.url);
          const status = (url.searchParams.get("status") ?? "").trim();
          const source = (url.searchParams.get("source") ?? "").trim();
          // La clausola è fissa: i filtri opzionali si applicano in JS (dataset
          // per-studio e di piccola taglia).
          const rows = await sql`
            SELECT id, source, source_url, title, description, location, price,
                   contact_info, status, matched_keyword, ai_message, ai_message_at,
                   last_call_summary,
                   (SELECT json_build_object(
                      'id', c.id, 'vapi_call_id', c.vapi_call_id, 'status', c.status,
                      'duration_seconds', c.duration_seconds, 'summary', c.summary,
                      'ended_reason', c.ended_reason, 'direction', c.direction,
                      'created_at', c.created_at)
                    FROM studio_calls c
                    WHERE c.lead_id = studio_leads.id AND c.studio_account_id = ${account.id}
                    ORDER BY c.created_at DESC LIMIT 1) AS last_call,
                   created_at, updated_at
            FROM studio_leads
            WHERE studio_account_id = ${account.id}
            ORDER BY created_at DESC
            LIMIT 500
          `;
          let leads = rows as Record<string, unknown>[];
          if (status) leads = leads.filter((l) => l.status === status);
          if (source) leads = leads.filter((l) => l.source === source);
          return Response.json({ leads });
        } catch (e) {
          console.error("studio leads GET error", e);
          return err("Unable to load leads", 500);
        }
      },
      POST: async ({ request }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = (await request.json()) as Record<string, unknown>;
          const title = String(b.title ?? "").trim();
          if (!title) return err("title is required");
          const source = String(b.source ?? "manual").trim();
          if (source !== "manual" && source !== "facebook" && source !== "subito") {
            return err("source non valida");
          }
          const s = (v: unknown) => {
            const t = typeof v === "string" ? v.trim() : "";
            return t ? t : null;
          };
          const sourceUrl = s(b.source_url);
          const rows = await sql`
            INSERT INTO studio_leads
              (studio_account_id, source, source_url, title, description, location, price, contact_info, matched_keyword)
            VALUES (
              ${account.id}, ${source}, ${sourceUrl}, ${title},
              ${s(b.description)}, ${s(b.location)}, ${s(b.price)}, ${s(b.contact_info)},
              ${s(b.matched_keyword)}
            )
            RETURNING id, source, source_url, title, description, location, price,
                      contact_info, status, matched_keyword, created_at, updated_at
          `;
          return Response.json({ lead: rows[0] }, { status: 201 });
        } catch (e) {
          // 23505 = violazione dell'indice unico (studio_account_id, source_url)
          if (typeof e === "object" && e !== null && (e as { code?: string }).code === "23505") {
            return err("Hai già salvato una lead con questo link.", 409);
          }
          console.error("studio leads POST error", e);
          return err("Unable to create lead", 500);
        }
      },
    },
  },
});
