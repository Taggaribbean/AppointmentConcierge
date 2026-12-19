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

// PUT    /api/studio/lists/$id   -> rinomina/aggiorna lista
// DELETE /api/studio/lists/$id   -> elimina lista (e i suoi membri in cascata)
export const Route = createFileRoute("/api/studio/lists/$id")({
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
            UPDATE studio_lists SET
              name = COALESCE(${b.name == null ? null : String(b.name).trim()}, name),
              description = CASE WHEN ${typeof b.description === "string"} THEN ${typeof b.description === "string" ? b.description : null} ELSE description END
            WHERE id = ${params.id} AND studio_account_id = ${account.id}
            RETURNING id, name, description, created_at
          `;
          if (!rows[0]) return err("List not found", 404);
          const [count] = await sql`SELECT count(*)::int AS n FROM studio_list_members WHERE list_id = ${params.id} AND studio_account_id = ${account.id}`;
          return Response.json({ list: { ...rows[0], members_count: count.n } });
        } catch (e) {
          console.error("studio lists PUT error", e);
          return err("Unable to update list", 500);
        }
      },
      DELETE: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const rows = await sql`DELETE FROM studio_lists WHERE id = ${params.id} AND studio_account_id = ${account.id} RETURNING id`;
          if (!rows[0]) return err("List not found", 404);
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio lists DELETE error", e);
          return err("Unable to delete list", 500);
        }
      },
    },
  },
});