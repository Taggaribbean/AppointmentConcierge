import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { LEAD_STATUSES, requireStudioAccount, type LeadStatus } from "~/lib/studio-leads";
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

function isStatus(v: unknown): v is LeadStatus {
  return typeof v === "string" && (LEAD_STATUSES as readonly string[]).includes(v);
}

// PATCH  /api/studio/leads/$id  -> body { status } (new|to_contact|contacted|archived)
// DELETE /api/studio/leads/$id  -> elimina la lead
export const Route = createFileRoute("/api/studio/leads/$id")({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = (await request.json()) as Record<string, unknown>;
          if (!isStatus(b.status)) {
            return err("status non valido (new | to_contact | contacted | archived)");
          }
          const rows = await sql`
            UPDATE studio_leads
            SET status = ${b.status}, updated_at = now()
            WHERE id = ${params.id} AND studio_account_id = ${account.id}
            RETURNING id, source, source_url, title, description, location, price,
                      contact_info, status, matched_keyword, ai_message, ai_message_at,
                      created_at, updated_at
          `;
          if (!rows[0]) return err("Lead not found", 404);
          return Response.json({ lead: rows[0] });
        } catch (e) {
          console.error("studio leads PATCH error", e);
          return err("Unable to update lead", 500);
        }
      },
      DELETE: async ({ request, params }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const rows = await sql`
            DELETE FROM studio_leads WHERE id = ${params.id} AND studio_account_id = ${account.id}
            RETURNING id
          `;
          if (!rows[0]) return err("Lead not found", 404);
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio leads DELETE error", e);
          return err("Unable to delete lead", 500);
        }
      },
    },
  },
});
