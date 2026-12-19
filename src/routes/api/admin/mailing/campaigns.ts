import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";
function guard(request: Request) {
  return request.headers.get("x-api-key") === ADMIN_KEY;
}
function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
function normalizeEmail(v: unknown): string | null {
  const e = String(v ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export const Route = createFileRoute("/api/admin/mailing/campaigns")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const rows = await sql`
            SELECT c.*, l.name AS list_name
            FROM mailing_campaigns c LEFT JOIN mailing_lists l ON l.id = c.list_id
            ORDER BY c.created_at DESC`;
          return Response.json({ campaigns: rows });
        } catch {
          return jsonError("Unable to load campaigns", 500);
        }
      },
      POST: async ({ request }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const b = await request.json().catch(() => ({}));
          const name = String(b.name ?? "").trim();
          const subject = String(b.subject ?? "").trim();
          const body_html = String(b.body_html ?? "").trim();
          const body_text = String(b.body_text ?? "");
          if (!name) return jsonError("Campaign name is required");
          if (!subject) return jsonError("Subject is required");
          if (!body_html) return jsonError("body_html is required");
          const listId = b.list_id ? String(b.list_id) : null;
          if (listId) {
            const lists = await sql`SELECT id FROM mailing_lists WHERE id = ${listId}`;
            if (!lists[0]) return jsonError("List not found", 404);
          }
          const rows = await sql`
            INSERT INTO mailing_campaigns (name, subject, body_html, body_text, list_id)
            VALUES (${name}, ${subject}, ${body_html}, ${body_text}, ${listId})
            RETURNING *`;
          return Response.json({ campaign: rows[0] }, { status: 201 });
        } catch {
          return jsonError("Unable to create campaign", 500);
        }
      },
    },
  },
});
