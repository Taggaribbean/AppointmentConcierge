import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sessionAccount } from "~/lib/studio-accounts";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET  /api/studio/onboarding        -> { onboarding_done, snoozed } (solo account titolare)
// POST /api/studio/onboarding        -> body { done?: boolean, snooze?: boolean }
// Lo stato onboarding vive sulla riga studio_accounts: la chiave admin non ha
// account, quindi il wizard non appare mai per lei.
export const Route = createFileRoute("/api/studio/onboarding")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) return err("Sessione non valida o scaduta", 401);
        try {
          const rows = (await sql`
            SELECT onboarding_done, onboarding_snoozed_at FROM studio_accounts WHERE id = ${account.id}
          `) as unknown as { onboarding_done: boolean; onboarding_snoozed_at: string | null }[];
          const row = rows[0];
          return Response.json({
            onboarding_done: row?.onboarding_done === true,
            snoozed: row?.onboarding_snoozed_at != null,
          });
        } catch (e) {
          console.error("studio onboarding GET error", e);
          return err("Unable to load onboarding state", 500);
        }
      },
      POST: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) return err("Sessione non valida o scaduta", 401);
        let b: Record<string, unknown>;
        try {
          b = await request.json();
        } catch {
          return err("Richiesta non valida");
        }
        try {
          if (b.done === true) {
            await sql`UPDATE studio_accounts SET onboarding_done = true, onboarding_snoozed_at = NULL WHERE id = ${account.id}`;
          } else if (b.snooze === true) {
            await sql`UPDATE studio_accounts SET onboarding_snoozed_at = now() WHERE id = ${account.id}`;
          } else if (b.reopen === true) {
            // Riapre il wizard (da Impostazioni): azzera done e snooze.
            await sql`UPDATE studio_accounts SET onboarding_done = false, onboarding_snoozed_at = NULL WHERE id = ${account.id}`;
          } else {
            return err("done, snooze o reopen richiesti");
          }
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio onboarding POST error", e);
          return err("Unable to save onboarding state", 500);
        }
      },
    },
  },
});
