import { createFileRoute } from "@tanstack/react-router";
import { requireStudioAccount } from "~/lib/studio-leads";
import {
  generateLeadMessage,
  loadLead,
  saveLeadMessage,
} from "~/lib/studio-lead-message";
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });
// Lead generation Fase 2 — bozza AI del primo contatto (human-in-the-loop).
//
// POST  /api/studio/leads/$id/message  -> genera (o rigenera) la bozza e la salva.
//        body opzionale { previous: "<bozza precedente>" } per la rigenerazione.
//        Risposta: { message, service, generated_at, lead }
//        Se il modello non è configurato/raggiungibile: 502 con messaggio chiaro.
// PATCH /api/studio/leads/$id/message  -> salva la bozza modificata a mano.
//        body { message: "<testo>" } -> { message, ai_message_at }
//
// Nessun invio: la bozza resta nel DB finché il titolare non la manda a mano.
export const Route = createFileRoute("/api/studio/leads/$id/message")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          let previous: string | null = null;
          try {
            const b = (await request.json()) as Record<string, unknown>;
            previous = typeof b.previous === "string" && b.previous.trim() ? b.previous.trim() : null;
          } catch {
            // corpo assente o non JSON: si genera da zero
          }
          const outcome = await generateLeadMessage(account.id, params.id, { previousMessage: previous });
          if (!outcome.ok) return err(outcome.error, outcome.status);
          const lead = await loadLead(account.id, params.id);
          return Response.json({
            message: outcome.result.message,
            service: outcome.result.service,
            generated_at: outcome.result.generated_at,
            lead,
          });
        } catch (e) {
          console.error("studio lead message POST error", e);
          return err("Non è stato possibile preparare il messaggio. Riprova.", 500);
        }
      },
      PATCH: async ({ request, params }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = (await request.json()) as Record<string, unknown>;
          const message = typeof b.message === "string" ? b.message.trim() : "";
          if (!message) return err("Il messaggio è vuoto.");
          if (message.length > 4000) return err("Il messaggio è troppo lungo (massimo 4000 caratteri).");
          const ok = await saveLeadMessage(account.id, params.id, message);
          if (!ok) return err("Lead non trovata.", 404);
          return Response.json({ ok: true, message });
        } catch (e) {
          console.error("studio lead message PATCH error", e);
          return err("Non è stato possibile salvare la bozza.", 500);
        }
      },
    },
  },
});
