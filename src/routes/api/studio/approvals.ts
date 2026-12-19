import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { sessionAccount } from "~/lib/studio-accounts";
import { resolveApproval } from "~/lib/studio-brain";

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

// GET /api/studio/approvals  -> pending prima, con conversazione
// POST /api/studio/approvals {approvalId, approved, human_note?} -> resolveApproval
export const Route = createFileRoute("/api/studio/approvals")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const rows = (await sql`SELECT a.id, a.conversation_id, a.kind, a.question, a.context, a.status, a.human_note, a.created_at, a.resolved_at, c.channel, c.external_id FROM studio_approvals a JOIN studio_conversations c ON c.id = a.conversation_id WHERE c.studio_account_id = ${account.id} ORDER BY CASE WHEN a.status = 'pending' THEN 0 ELSE 1 END, a.created_at DESC LIMIT 100`) as unknown as Record<string, unknown>[];
          return Response.json({ approvals: rows });
        } catch (e) {
          console.error("studio approvals GET error", e);
          return err("Unable to load approvals", 500);
        }
      },
      POST: async ({ request }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json();
          const approvalId = String(b.approvalId ?? "");
          if (!approvalId) return err("approvalId is required");
          if (b.approved === undefined) return err("approved is required");
          const humanNote = typeof b.human_note === "string" ? b.human_note : null;
          // La conversazione dell'approval deve appartenere all'account (isolamento tenant).
          const [own] = (await sql`SELECT a.id FROM studio_approvals a JOIN studio_conversations c ON c.id = a.conversation_id WHERE a.id = ${approvalId} AND c.studio_account_id = ${account.id} LIMIT 1`) as unknown as { id: string }[];
          if (!own) return err("Approval not found", 404);
          const out = await resolveApproval({ approvalId, approved: b.approved === true, humanNote, studioAccountId: account.id });
          return Response.json(out);
        } catch (e) {
          console.error("studio approvals POST error", e);
          const msg = e instanceof Error ? e.message : "error";
          if (msg.includes("not found")) return err(msg, 404);
          if (msg.includes("already resolved")) return err(msg, 409);
          return err("Unable to resolve approval", 500);
        }
      },
    },
  },
});
