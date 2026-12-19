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

// GET /api/studio/settings          -> tutti i key-value (value jsonb)
// PUT /api/studio/settings          -> body {key, value} upsert
export const Route = createFileRoute("/api/studio/settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          // Per-account: righe namespaced dell'account (plan:<id> escluso: vive in /me).
          // Le righe storiche globali (studio_account_id NULL, non plan:*) restano
          // leggibili come base condivisa; l'account sovrascrive con le proprie.
          const rows = await sql`SELECT key, value, studio_account_id FROM studio_settings WHERE studio_account_id = ${account.id} OR studio_account_id IS NULL ORDER BY key ASC`;
          const settings: Record<string, unknown> = {};
          for (const r of rows as any[]) {
            if (typeof r.key === "string" && r.key.startsWith("plan:")) continue;
            if (r.studio_account_id == null && Object.prototype.hasOwnProperty.call(settings, r.key)) continue;
            settings[r.key] = r.value;
          }
          return Response.json({ settings });
        } catch (e) {
          console.error("studio settings GET error", e);
          return err("Unable to load settings", 500);
        }
      },
      PUT: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const key = String(b.key ?? "").trim();
          if (!key) return err("key is required");
          if (key.startsWith("plan:") || key === "plan") return err("plan is read-only here", 403);
          // Per-account: la riga dell'account vince su quella globale (stessa chiave);
          // gli altri account non vedono ne' toccano questa riga. UPDATE prima (la
          // riga storica globale con PK=key NON va mai sovrascritta), poi INSERT.
          const upd = await sql`
            UPDATE studio_settings SET value = ${JSON.stringify(b.value ?? null)}
            WHERE key = ${key} AND studio_account_id = ${account.id}
            RETURNING key
          `;
          if (!upd[0]) {
            try {
              await sql`
                INSERT INTO studio_settings (key, value, studio_account_id) VALUES (${key}, ${JSON.stringify(b.value ?? null)}, ${account.id})
              `;
            } catch {
              await sql`
                UPDATE studio_settings SET value = ${JSON.stringify(b.value ?? null)}
                WHERE key = ${key} AND studio_account_id = ${account.id}
              `;
            }
          }
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio settings PUT error", e);
          return err("Unable to save setting", 500);
        }
      },
    },
  },
});