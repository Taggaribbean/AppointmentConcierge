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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validEmail(raw: string): string | null {
  const e = String(raw ?? "").trim().toLowerCase();
  return EMAIL_RE.test(e) ? e : null;
}

// GET  /api/studio/lists/$id/members              -> membri della lista
// POST /api/studio/lists/$id/members              -> aggiungi email singola ({email, name?})
// POST /api/studio/lists/$id/members/import       -> body {emails: string} una email per riga / CSV
export const Route = createFileRoute("/api/studio/lists/$id/members")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const [exists] = await sql`SELECT id FROM studio_lists WHERE id = ${params.id} AND studio_account_id = ${account.id} LIMIT 1`;
          if (!exists) return err("List not found", 404);
          const members = await sql`
            SELECT id, email, name, created_at FROM studio_list_members
            WHERE list_id = ${params.id} AND studio_account_id = ${account.id}
            ORDER BY created_at DESC, email ASC
          `;
          return Response.json({ members });
        } catch (e) {
          console.error("studio members GET error", e);
          return err("Unable to load members", 500);
        }
      },
      POST: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const email = validEmail(b.email);
          if (!email) return err("A valid email is required");
          const name = b.name == null ? null : String(b.name).trim() || null;
          const [own] = await sql`SELECT id FROM studio_lists WHERE id = ${params.id} AND studio_account_id = ${account.id} LIMIT 1`;
          if (!own) return err("List not found", 404);
          // ON CONFLICT sul unique index (list_id, lower(email)): l'aggiunta è idempotente.
          const rows = await sql`
            INSERT INTO studio_list_members (list_id, email, name, studio_account_id)
            VALUES (${params.id}, ${email}, ${name}, ${account.id})
            ON CONFLICT (list_id, lower(email)) DO NOTHING
            RETURNING id, email, name, created_at
          `;
          if (!rows[0]) return err("Email already in list", 409);
          return Response.json({ member: rows[0] }, { status: 201 });
        } catch (e) {
          console.error("studio members POST error", e);
          return err("Unable to add member", 500);
        }
      },
    },
  },
});