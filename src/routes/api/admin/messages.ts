import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";

async function authorized(request: Request) {
  const key = request.headers.get("x-api-key");
  if (!key) return false;
  if (key === ADMIN_KEY) return true;
  const rows = await sql()`SELECT value FROM settings WHERE key = 'admin_api_key'`;
  return rows[0]?.value === key;
}

function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export const Route = createFileRoute("/api/admin/messages")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          if (!(await authorized(request))) return jsonError("Unauthorized", 401);
          const [messages, unreadRows] = await Promise.all([
            sql`SELECT id, name, email, subject, message, read, marketing_consent, created_at FROM contact_messages ORDER BY created_at DESC`,
            sql`SELECT count(*)::int AS count FROM contact_messages WHERE read = false`,
          ]);
          return Response.json({
            messages: messages.map((m: any) => ({ ...m, created_at: String(m.created_at) })),
            unread: unreadRows[0]?.count ?? 0,
          });
        } catch (error) {
          console.error("Failed to load messages", error);
          return jsonError("Unable to load messages", 500);
        }
      },
      PUT: async ({ request }) => {
        try {
          if (!(await authorized(request))) return jsonError("Unauthorized", 401);
          const body = await request.json();
          const id = typeof body?.id === "string" ? body.id : "";
          const read = body?.read === true;
          if (!id) return jsonError("id is required");
          const rows = await sql`UPDATE contact_messages SET read = ${read} WHERE id = ${id} RETURNING id, read`;
          if (!rows.length) return jsonError("Message not found", 404);
          return Response.json({ success: true, message: rows[0] });
        } catch (error) {
          console.error("Failed to update message", error);
          return jsonError("Unable to update message", 500);
        }
      },
      DELETE: async ({ request }) => {
        try {
          if (!(await authorized(request))) return jsonError("Unauthorized", 401);
          const body = await request.json();
          const id = typeof body?.id === "string" ? body.id : "";
          if (!id) return jsonError("id is required");
          const rows = await sql`DELETE FROM contact_messages WHERE id = ${id} RETURNING id`;
          if (!rows.length) return jsonError("Message not found", 404);
          return Response.json({ success: true, deleted: rows[0].id });
        } catch (error) {
          console.error("Failed to delete message", error);
          return jsonError("Unable to delete message", 500);
        }
      },
    },
  },
});
