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

// GET /api/studio/conversations?channel=  -> lista con ultimo messaggio, cliente, status
// POST /api/studio/conversations {channel, external_id?, text, conversationId?} -> processIncomingMessage
export const Route = createFileRoute("/api/studio/conversations")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const url = new URL(request.url);
          const channel = url.searchParams.get("channel");
          const rows = channel
            ? ((await sql`SELECT c.id, c.channel, c.external_id, c.client_id, c.status, c.state, c.created_at, c.updated_at, cl.name AS client_name, (SELECT m.text FROM studio_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message, (SELECT m.created_at FROM studio_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at FROM studio_conversations c LEFT JOIN studio_clients cl ON cl.id = c.client_id WHERE c.studio_account_id = ${account.id} AND c.channel = ${channel} ORDER BY c.updated_at DESC LIMIT 50`) as unknown as Record<string, unknown>[])
            : ((await sql`SELECT c.id, c.channel, c.external_id, c.client_id, c.status, c.state, c.created_at, c.updated_at, cl.name AS client_name, (SELECT m.text FROM studio_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message, (SELECT m.created_at FROM studio_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at FROM studio_conversations c LEFT JOIN studio_clients cl ON cl.id = c.client_id WHERE c.studio_account_id = ${account.id} ORDER BY c.updated_at DESC LIMIT 50`) as unknown as Record<string, unknown>[]);
          return Response.json({ conversations: rows });
        } catch (e) {
          console.error("studio conversations GET error", e);
          return err("Unable to load conversations", 500);
        }
      },
      POST: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const text = String(b.text ?? "").trim();
          if (!text) return err("text is required");
          const externalId = b.external_id != null && String(b.external_id) ? String(b.external_id) : null;
          let conversationId: string | null = b.conversationId != null && String(b.conversationId) ? String(b.conversationId) : null;
          let channel: string;
          if (conversationId) {
            const ex = (await sql`SELECT id, channel FROM studio_conversations WHERE id = ${conversationId} AND studio_account_id = ${account.id} LIMIT 1`) as unknown as { id: string; channel: string }[];
            if (!ex[0]) return err("Conversation not found", 404);
            channel = ex[0].channel;
          } else {
            channel = b.channel != null && String(b.channel).trim() ? String(b.channel).trim() : "simulation";
            const ins = (await sql`INSERT INTO studio_conversations (channel, external_id, state, status, studio_account_id) VALUES (${channel}, ${externalId}, ${JSON.stringify({})}, 'active', ${account.id}) RETURNING id`) as unknown as { id: string }[];
            conversationId = ins[0].id;
          }
          const result = await processIncomingMessage({ conversationId, channel, externalId, studioAccountId: account.id, text });
          const approval = (result.actions as unknown as { approval?: { id: string } }).approval ?? null;
          return Response.json({ reply: result.reply, conversationId, actions: result.actions, approval });
        } catch (e) {
          console.error("studio conversations POST error", e);
          const msg = e instanceof Error ? e.message : "error";
          if (msg.includes("not found")) return err(msg, 404);
          return err("Unable to process message", 500);
        }
      },
    },
  },
});
