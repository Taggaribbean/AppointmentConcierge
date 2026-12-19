import { createFileRoute } from "@tanstack/react-router";
import { requireStudioAccount } from "~/lib/studio-leads";
import {
  hasActiveCall,
  loadCallTarget,
  startStudioCall,
  VAPI_NO_PHONE_ERROR,
  vapiApiKey,
  type CallTarget,
} from "~/lib/studio-vapi";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

/**
 * Validazioni comuni a GET (preflight) e POST (chiamata vera):
 * lead/cliente esistente nello studio, numero presente, numero Vapi collegato,
 * nessuna chiamata già in corso per lo stesso lead.
 */
async function preflight(
  accountId: string,
  opts: { leadId: string | null; clientId: string | null },
): Promise<{ target: CallTarget; phoneNumberId: string } | Response> {
  if (!opts.leadId && !opts.clientId) {
    return err("Indica il lead (leadId) o il cliente (clientId) da chiamare.");
  }
  const target = await loadCallTarget(accountId, opts);
  if (!target) {
    return err(opts.leadId ? "Lead non trovata." : "Cliente non trovato.", 404);
  }
  if (!target.phone) {
    return err(
      target.kind === "lead"
        ? "Il lead non ha un numero di telefono"
        : "Il cliente non ha un numero di telefono",
      400,
    );
  }
  if (!vapiApiKey()) {
    return err("Chiamate AI non configurate: manca VAPI_API_KEY tra i secret.", 503);
  }
  const phoneNumberId = (process.env.VAPI_PHONE_NUMBER_ID ?? "").trim();
  if (!phoneNumberId) return err(VAPI_NO_PHONE_ERROR, 400);
  if (target.kind === "lead" && (await hasActiveCall(accountId, target.id))) {
    return err("C'è già una chiamata in corso per questo lead: attendi che finisca.", 429);
  }
  return { target, phoneNumberId };
}

// GET  /api/studio/vapi/call?leadId=…  -> preflight: dice se la chiamata può
//      partire (numero presente, numero Vapi collegato). Nessuna chiamata parte.
// POST /api/studio/vapi/call { leadId } (oppure { clientId })
//      -> avvia la chiamata con l'assistente vocale dello studio.
export const Route = createFileRoute("/api/studio/vapi/call")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const url = new URL(request.url);
          const leadId = (url.searchParams.get("leadId") ?? "").trim() || null;
          const clientId = (url.searchParams.get("clientId") ?? "").trim() || null;
          const pre = await preflight(account.id, { leadId, clientId });
          if (pre instanceof Response) return pre;
          return Response.json({
            ready: true,
            kind: pre.target.kind,
            id: pre.target.id,
            phone: pre.target.phone,
          });
        } catch (e) {
          console.error("studio vapi call GET error", e);
          return err("Non è stato possibile verificare la chiamata. Riprova.", 500);
        }
      },
      POST: async ({ request }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          let body: Record<string, unknown> = {};
          try {
            body = (await request.json()) as Record<string, unknown>;
          } catch {
            body = {};
          }
          const leadId =
            typeof body.leadId === "string" && body.leadId.trim() ? body.leadId.trim() : null;
          const clientId =
            typeof body.clientId === "string" && body.clientId.trim() ? body.clientId.trim() : null;
          const pre = await preflight(account.id, { leadId, clientId });
          if (pre instanceof Response) return pre;
          const call = await startStudioCall(account.id, pre.target, pre.phoneNumberId);
          return Response.json({ ok: true, call }, { status: 201 });
        } catch (e) {
          console.error("studio vapi call POST error", e);
          const msg = e instanceof Error && e.message ? e.message : "";
          return err(
            msg.startsWith("Vapi:") || msg.startsWith("Chiamate AI")
              ? msg
              : "Non è stato possibile avviare la chiamata. Riprova.",
            502,
          );
        }
      },
    },
  },
});
