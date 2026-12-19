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
const STATUSES = ["active", "closed", "archived"];

// GET /api/studio/conversations/$id  -> dettaglio con messaggi e approvazioni
// PUT /api/studio/conversations/$id {status}  -> active|closed|archived
export const Route = createFileRoute("/api/studio/conversations/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const conv = (await sql`SELECT c.*, cl.name AS client_name FROM studio_conversations c LEFT JOIN studio_clients cl ON cl.id = c.client_id WHERE c.id = ${params.id} AND c.studio_account_id = ${account.id} LIMIT 1`) as unknown as Record<string, unknown>[];
          if (!conv[0]) return err("Conversation not found", 404);
          const [own] = (await sql`SELECT id FROM studio_conversations WHERE id = ${params.id} AND studio_account_id = ${account.id} LIMIT 1`) as unknown as { id: string }[];
          if (!own) return err("Conversation not found", 404);
          const messages = (await sql`SELECT id, channel, direction, text, payload, created_at FROM studio_messages WHERE conversation_id = ${params.id} ORDER BY created_at ASC LIMIT 200`) as unknown as Record<string, unknown>[];
          const approvals = (await sql`SELECT id, kind, question, context, status, human_note, created_at, resolved_at FROM studio_approvals WHERE conversation_id = ${params.id} ORDER BY created_at DESC LIMIT 50`) as unknown as Record<string, unknown>[];
          return Response.json({ conversation: conv[0], messages, approvals });
        } catch (e) {
          console.error("studio conversation GET error", e);
          return err("Unable to load conversation", 500);
        }
      },
      PUT: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const status = String(b.status ?? "");
          if (!STATUSES.includes(status)) return err("invalid status (active|closed|archived)");
          const rows = (await sql`UPDATE studio_conversations SET status = ${status}, updated_at = now() WHERE id = ${params.id} AND studio_account_id = ${account.id} RETURNING id, status`) as unknown as Record<string, unknown>[];
          if (!rows[0]) return err("Conversation not found", 404);
          return Response.json({ ok: true, conversation: rows[0] });
        } catch (e) {
          console.error("studio conversation PUT error", e);
          return err("Unable to update conversation", 500);
        }
      },
    },
  },
});
