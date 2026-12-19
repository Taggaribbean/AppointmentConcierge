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

// GET  /api/studio/custom-fields          -> lista campi personalizzati (attivi + inattivi)
// POST /api/studio/custom-fields          -> crea campo (label, field_type, options?)
export const Route = createFileRoute("/api/studio/custom-fields")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const fields = await sql`
            SELECT id, label, field_type, options, active, sort_order, created_at
            FROM studio_custom_fields
            WHERE studio_account_id = ${account.id}
            ORDER BY sort_order ASC, created_at ASC
          `;
          return Response.json({ fields });
        } catch (e) {
          console.error("studio custom fields GET error", e);
          return err("Unable to load custom fields", 500);
        }
      },
      POST: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const label = String(b.label ?? "").trim();
          if (!label) return err("label is required");
          const fieldType = FIELD_TYPES.includes(String(b.field_type)) ? String(b.field_type) : "text";
          let options: string[] = [];
          if (fieldType === "select") {
            const raw = Array.isArray(b.options) ? b.options : [];
            options = raw.map((o: unknown) => String(o).trim()).filter(Boolean);
            if (!options.length) return err("options are required for select fields");
          }
          const rows = await sql`
            INSERT INTO studio_custom_fields (label, field_type, options, active, sort_order, studio_account_id)
            VALUES (${label}, ${fieldType}, ${options.length ? JSON.stringify(options) : null},
                    ${b.active === false ? false : true}, ${Number.isFinite(Number(b.sort_order)) ? Math.round(Number(b.sort_order)) : 0}, ${account.id})
            RETURNING id, label, field_type, options, active, sort_order, created_at
          `;
          return Response.json({ field: rows[0] }, { status: 201 });
        } catch (e) {
          console.error("studio custom fields POST error", e);
          return err("Unable to create custom field", 500);
        }
      },
    },
  },
});