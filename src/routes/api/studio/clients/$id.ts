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

// PUT    /api/studio/clients/$id   -> aggiorna cliente
// DELETE /api/studio/clients/$id   -> elimina cliente (gli appuntamenti vengono cascata-eliminati)
export const Route = createFileRoute("/api/studio/clients/$id")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          if (b.name != null && String(b.name).trim() === "") return err("name cannot be empty");
          const rows = await sql`
            UPDATE studio_clients SET
              name = COALESCE(${b.name == null ? null : String(b.name).trim()}, name),
              phone = CASE WHEN ${typeof b.phone === "string"} THEN ${typeof b.phone === "string" ? b.phone.trim() : null} ELSE phone END,
              email = CASE WHEN ${typeof b.email === "string"} THEN ${typeof b.email === "string" ? b.email.trim() : null} ELSE email END,
              instagram = CASE WHEN ${typeof b.instagram === "string"} THEN ${typeof b.instagram === "string" ? b.instagram.trim() : null} ELSE instagram END,
              notes = CASE WHEN ${typeof b.notes === "string"} THEN ${typeof b.notes === "string" ? b.notes : null} ELSE notes END,
              source = CASE WHEN ${typeof b.source === "string"} THEN ${typeof b.source === "string" ? b.source.trim() : null} ELSE source END,
              custom_fields = CASE WHEN ${b.custom_fields && typeof b.custom_fields === "object"} THEN ${JSON.stringify(b.custom_fields ?? {})} ELSE custom_fields END,
              updated_at = now()
            WHERE id = ${params.id} AND studio_account_id = ${account.id}
            RETURNING id, name, phone, email, instagram, notes, custom_fields, source, created_at, updated_at
          `;
          if (!rows[0]) return err("Client not found", 404);
          return Response.json({ client: rows[0] });
        } catch (e) {
          console.error("studio clients PUT error", e);
          return err("Unable to update client", 500);
        }
      },
      DELETE: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const rows = await sql`
            DELETE FROM studio_clients WHERE id = ${params.id} AND studio_account_id = ${account.id} RETURNING id
          `;
          if (!rows[0]) return err("Client not found", 404);
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio clients DELETE error", e);
          return err("Unable to delete client", 500);
        }
      },
    },
  },
});