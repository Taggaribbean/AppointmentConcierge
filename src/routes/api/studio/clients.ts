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

// GET  /api/studio/clients            -> lista clienti (ricerca opzionale ?q= su nome/email/telefono)
// POST /api/studio/clients            -> crea cliente (custom_fields come jsonb)
export const Route = createFileRoute("/api/studio/clients")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const url = new URL(request.url);
          const q = (url.searchParams.get("q") || "").trim();
          const clients = q
            ? await sql`
                SELECT id, name, phone, email, instagram, notes, custom_fields, source, created_at, updated_at
                FROM studio_clients
                WHERE studio_account_id = ${account.id}
                  AND (name ILIKE ${"%" + q + "%"}
                   OR email ILIKE ${"%" + q + "%"}
                   OR phone ILIKE ${"%" + q + "%"}
                   OR instagram ILIKE ${"%" + q + "%"})
                ORDER BY name ASC
              `
            : await sql`
                SELECT id, name, phone, email, instagram, notes, custom_fields, source, created_at, updated_at
                FROM studio_clients
                WHERE studio_account_id = ${account.id}
                ORDER BY name ASC
              `;
          return Response.json({ clients });
        } catch (e) {
          console.error("studio clients GET error", e);
          return err("Unable to load clients", 500);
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
            INSERT INTO studio_clients (name, phone, email, instagram, notes, custom_fields, source, studio_account_id)
            VALUES (${name},
                    ${b.phone == null ? null : String(b.phone).trim()},
                    ${b.email == null ? null : String(b.email).trim()},
                    ${b.instagram == null ? null : String(b.instagram).trim()},
                    ${b.notes == null ? null : String(b.notes)},
                    ${b.custom_fields && typeof b.custom_fields === "object" ? JSON.stringify(b.custom_fields) : "{}"},
                    ${b.source == null ? null : String(b.source).trim()},
                    ${account.id})
            RETURNING id, name, phone, email, instagram, notes, custom_fields, source, created_at, updated_at
          `;
          return Response.json({ client: rows[0] }, { status: 201 });
        } catch (e) {
          console.error("studio clients POST error", e);
          return err("Unable to create client", 500);
        }
      },
    },
  },
});