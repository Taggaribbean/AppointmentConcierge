import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { sessionAccount } from "~/lib/studio-accounts";
import { processIncomingMessage } from "~/lib/studio-brain";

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

// GET /api/studio/conversations/$id/messages  -> messaggi in ordine
// POST /api/studio/conversations/$id/messages {text, direction?: 'in'|'out'} -> 'in' passa dal brain, 'out' nota manuale
export const Route = createFileRoute("/api/studio/conversations/$id/messages")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const [own] = (await sql`SELECT id FROM studio_conversations WHERE id = ${params.id} AND studio_account_id = ${account.id} LIMIT 1`) as unknown as { id: string }[];
          if (!own) return err("Conversation not found", 404);
          const messages = (await sql`SELECT id, channel, direction, text, payload, created_at FROM studio_messages WHERE conversation_id = ${params.id} ORDER BY created_at ASC LIMIT 200`) as unknown as Record<string, unknown>[];
          return Response.json({ messages });
        } catch (e) {
          console.error("studio messages GET error", e);
          return err("Unable to load messages", 500);
        }
      },
      POST: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const text = String(b.text ?? "").trim();
          if (!text) return err("text is required");
          const direction = String(b.direction ?? "in");
          const conv = (await sql`SELECT id, channel, external_id FROM studio_conversations WHERE id = ${params.id} AND studio_account_id = ${account.id} LIMIT 1`) as unknown as { id: string; channel: string; external_id: string | null }[];
          if (!conv[0]) return err("Conversation not found", 404);
          if (direction === "out") {
            const ins = (await sql`INSERT INTO studio_messages (conversation_id, channel, direction, text, payload, studio_account_id) VALUES (${params.id}, ${conv[0].channel}, 'out', ${text}, ${JSON.stringify({ kind: "human" })}, ${account.id}) RETURNING id, created_at`) as unknown as Record<string, unknown>[];
            await sql`UPDATE studio_conversations SET updated_at = now() WHERE id = ${params.id} AND studio_account_id = ${account.id}`;
            return Response.json({ ok: true, message: ins[0] });
          }
          const result = await processIncomingMessage({ conversationId: params.id, channel: conv[0].channel, externalId: conv[0].external_id, studioAccountId: account.id, text });
          const approval = (result.actions as unknown as { approval?: { id: string } }).approval ?? null;
          return Response.json({ reply: result.reply, conversationId: params.id, actions: result.actions, approval });
        } catch (e) {
          console.error("studio messages POST error", e);
          const msg = e instanceof Error ? e.message : "error";
          if (msg.includes("not found")) return err(msg, 404);
          return err("Unable to process message", 500);
        }
      },
    },
  },
});
