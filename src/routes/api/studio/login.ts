import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import {
  createSession,
  pruneExpiredSessions,
  publicAccount,
  verifyPassword,
  type StudioAccountRow,
} from "~/lib/studio-accounts";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// POST /api/studio/login — body { email, password } -> { ok, token, account }.
// 401 se le credenziali non sono valide. Non rivela mai se è l'email o la
// password a essere errata.
export const Route = createFileRoute("/api/studio/login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let b: Record<string, unknown>;
        try {
          b = await request.json();
        } catch {
          return err("Richiesta non valida");
        }
        const email = String(b.email ?? "").trim().toLowerCase();
        const password = String(b.password ?? "");
        if (!email || !password) return err("Email e password sono obbligatorie", 401);
        try {
          const rows = (await sql`
            SELECT id, email, first_name, last_name, phone, studio_name, password_hash
            FROM studio_accounts WHERE email = ${email}
          `) as unknown as (StudioAccountRow & { password_hash: string })[];
          const row = rows[0];
          if (!row || !(await verifyPassword(password, row.password_hash))) {
            return err("Email o password non corrette", 401);
          }
          const token = await createSession(row.id);
          void pruneExpiredSessions();
          return Response.json({ ok: true, token, account: publicAccount(row) });
        } catch (e) {
          console.error("studio login error", e);
          return err("Accesso non riuscito. Riprova più tardi.", 500);
        }
      },
    },
  },
});
