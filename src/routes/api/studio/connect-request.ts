import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sessionAccount } from "~/lib/studio-accounts";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// POST /api/studio/connect-request — richiesta di connessione assistita
// ("Ti connettiamo noi"): il titolare lascia numero WhatsApp + pagina Instagram,
// il team completa la configurazione Meta dietro le quinte. Solo account titolare.
// Body: { whatsapp_number, instagram_handle?, notes?, privacy: true }
export const Route = createFileRoute("/api/studio/connect-request")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) return err("Sessione non valida o scaduta", 401);
        let b: Record<string, unknown>;
        try {
          b = await request.json();
        } catch {
          return err("Richiesta non valida");
        }
        const whatsapp = String(b.whatsapp_number ?? "").trim();
        const instagram = String(b.instagram_handle ?? "").trim();
        const notes = String(b.notes ?? "").trim();
        if (b.privacy !== true) return err("Devi accettare l'informativa privacy");
        if (whatsapp.replace(/\D/g, "").length < 6)
          return err("Inserisci un numero WhatsApp valido (con prefisso, es. +39…)");
        try {
          const rows = await sql`
            INSERT INTO studio_connect_requests (studio_account_id, whatsapp_number, instagram_handle, notes)
            VALUES (${account.id}, ${whatsapp}, ${instagram}, ${notes === "" ? null : notes})
            RETURNING id, status, created_at
          `;
          const r = rows[0] as unknown as { id: string; status: string; created_at: unknown };
          return Response.json({
            ok: true,
            request: { id: r.id, status: r.status, created_at: String(r.created_at) },
          });
        } catch (e) {
          console.error("studio connect-request POST error", e);
          return err("Impossibile inviare la richiesta. Riprova più tardi.", 500);
        }
      },
      GET: async ({ request }) => {
        // Stato delle richieste dell'account (per mostrare pending/in_progress/done).
        const account = await sessionAccount(request);
        if (!account) return err("Sessione non valida o scaduta", 401);
        try {
          const rows = await sql`
            SELECT id, whatsapp_number, instagram_handle, notes, status, created_at
            FROM studio_connect_requests
            WHERE studio_account_id = ${account.id}
            ORDER BY created_at DESC
          `;
          return Response.json({
            requests: (rows as unknown as Record<string, unknown>[]).map((r) => ({
              ...r,
              created_at: String((r as { created_at: unknown }).created_at),
            })),
          });
        } catch (e) {
          console.error("studio connect-request GET error", e);
          return err("Unable to load requests", 500);
        }
      },
    },
  },
});
