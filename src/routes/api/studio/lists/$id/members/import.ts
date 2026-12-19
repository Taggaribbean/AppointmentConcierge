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

// POST /api/studio/lists/$id/members/import
// Body: { emails: string } — testo libero o CSV, una email per riga.
// Valida ogni email, salta le non valide e i duplicati, riporta quanti sono entrati.
export const Route = createFileRoute("/api/studio/lists/$id/members/import")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const raw = typeof b.emails === "string" ? b.emails : "";
          if (!raw.trim()) return err("emails text is required");
          // Una email per riga, tollera CSV (virgola/ punto e virgola come separatori extra).
          const candidates = raw
            .split(/[\r\n,;]+/)
            .map((line: string) => line.trim())
            .filter(Boolean);
          const emails = [...new Set(candidates)];
          const valid: string[] = [];
          let invalid = 0;
          for (const e of emails) {
            const ok = validEmail(e);
            if (ok) valid.push(ok);
            else invalid += 1;
          }
          const [own] = await sql`SELECT id FROM studio_lists WHERE id = ${params.id} AND studio_account_id = ${account.id} LIMIT 1`;
          if (!own) return err("List not found", 404);
          let imported = 0;
          if (valid.length) {
            const [before] = await sql`
              SELECT count(*)::int AS n FROM studio_list_members WHERE list_id = ${params.id} AND studio_account_id = ${account.id}
            `;
            // Insert in piccoli chunk per non superare i limiti delle query preparate.
            for (let i = 0; i < valid.length; i += 100) {
              const chunk = valid.slice(i, i + 100);
              for (const email of chunk) {
                await sql`
                  INSERT INTO studio_list_members (list_id, email, studio_account_id)
                  VALUES (${params.id}, ${email}, ${account.id})
                  ON CONFLICT (list_id, lower(email)) DO NOTHING
                `;
              }
            }
            const [after] = await sql`
              SELECT count(*)::int AS n FROM studio_list_members WHERE list_id = ${params.id} AND studio_account_id = ${account.id}
            `;
            imported = Math.max(0, after.n - before.n);
          }
          // imported = email NUOVE entrate; invalid = email scartate; duplicates = già presenti.
          const [total] = await sql`
            SELECT count(*)::int AS n FROM studio_list_members WHERE list_id = ${params.id} AND studio_account_id = ${account.id}
          `;
          return Response.json({ imported, invalid, duplicates: Math.max(0, valid.length - imported), total: total.n });
        } catch (e) {
          console.error("studio members import error", e);
          return err("Unable to import members", 500);
        }
      },
    },
  },
});