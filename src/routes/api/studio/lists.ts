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

// GET  /api/studio/lists          -> liste con conteggio iscritti
// POST /api/studio/lists          -> crea lista
export const Route = createFileRoute("/api/studio/lists")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const lists = await sql`
            SELECT l.id, l.name, l.description, l.created_at,
                   count(m.id)::int AS members_count
            FROM studio_lists l
            LEFT JOIN studio_list_members m ON m.list_id = l.id
            WHERE l.studio_account_id = ${account.id}
            GROUP BY l.id
            ORDER BY l.created_at DESC, l.name ASC
          `;
          return Response.json({ lists });
        } catch (e) {
          console.error("studio lists GET error", e);
          return err("Unable to load lists", 500);
        }
      },
      POST: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const name = String(b.name ?? "").trim();
          if (!name) return err("name is required");
          const rows = await sql`
            INSERT INTO studio_lists (name, description, studio_account_id)
            VALUES (${name}, ${b.description == null ? null : String(b.description)}, ${account.id})
            RETURNING id, name, description, created_at
          `;
          return Response.json({ list: { ...rows[0], members_count: 0 } }, { status: 201 });
        } catch (e) {
          console.error("studio lists POST error", e);
          return err("Unable to create list", 500);
        }
      },
    },
  },
});