import { createFileRoute } from "@tanstack/react-router";
import { handleVapiWebhook } from "~/lib/studio-vapi";

// POST /api/vapi/webhook — webhook PUBBLICO di Vapi (nessuna sessione studio).
// Vapi lo chiama per gli eventi della chiamata: `tool-calls` (strumenti, es.
// verifica_disponibilita → risposta sincrona con `results`), `status-update`,
// `end-of-call-report` (aggiorna studio_calls con direzione, numero chiamante,
// transcript, summary; chiamante in entrata → nuova lead).
// Non deve MAI rispondere 500: logga e risponde sempre 200.
export const Route = createFileRoute("/api/vapi/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const payload = await request.json().catch(() => null);
          const reply = await handleVapiWebhook(payload);
          if (reply?.results) return Response.json(reply);
        } catch (e) {
          console.error("vapi webhook route error", e);
        }
        return Response.json({ ok: true });
      },
      GET: async () => Response.json({ ok: true }),
    },
  },
});
