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

const FIELD_TYPES = ["text", "number", "date", "select"];

// PUT    /api/studio/custom-fields/$id   -> aggiorna campo
// DELETE /api/studio/custom-fields/$id   -> rimuovi campo
export const Route = createFileRoute("/api/studio/custom-fields/$id")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          if (b.label != null && String(b.label).trim() === "") return err("label cannot be empty");
          let fieldType: string | null = null;
          if (b.field_type != null) {
            if (!FIELD_TYPES.includes(String(b.field_type))) return err("invalid field_type");
            fieldType = String(b.field_type);
          }
          let optionsJson: string | null = null;
          if (Array.isArray(b.options)) {
            const options = b.options.map((o: unknown) => String(o).trim()).filter(Boolean);
            if ((fieldType ?? "text") === "select" && !options.length) return err("options are required for select fields");
            optionsJson = options.length ? JSON.stringify(options) : null;
          }
          const rows = await sql`
            UPDATE studio_custom_fields SET
              label = COALESCE(${b.label == null ? null : String(b.label).trim()}, label),
              field_type = COALESCE(${fieldType}, field_type),
              options = CASE WHEN ${Array.isArray(b.options)} THEN ${optionsJson} ELSE options END,
              active = COALESCE(${typeof b.active === "boolean" ? b.active : null}, active),
              sort_order = CASE WHEN ${Number.isFinite(Number(b.sort_order))} THEN ${Number.isFinite(Number(b.sort_order)) ? Math.round(Number(b.sort_order)) : 0} ELSE sort_order END
            WHERE id = ${params.id} AND studio_account_id = ${account.id}
            RETURNING id, label, field_type, options, active, sort_order, created_at
          `;
          if (!rows[0]) return err("Custom field not found", 404);
          return Response.json({ field: rows[0] });
        } catch (e) {
          console.error("studio custom fields PUT error", e);
          return err("Unable to update custom field", 500);
        }
      },
      DELETE: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const rows = await sql`DELETE FROM studio_custom_fields WHERE id = ${params.id} AND studio_account_id = ${account.id} RETURNING id`;
          if (!rows[0]) return err("Custom field not found", 404);
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio custom fields DELETE error", e);
          return err("Unable to delete custom field", 500);
        }
      },
    },
  },
});