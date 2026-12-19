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

export const Route = createFileRoute("/api/admin/mailing/lists")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const rows = await sql`
            SELECT l.id, l.name, l.created_at,
              (SELECT count(*)::int FROM mailing_list_members m WHERE m.list_id = l.id) AS member_count
            FROM mailing_lists l ORDER BY l.created_at DESC`;
          return Response.json({ lists: rows });
        } catch {
          return jsonError("Unable to load lists", 500);
        }
      },
      POST: async ({ request }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const b = await request.json().catch(() => ({}));
          const name = String(b.name ?? "").trim();
          if (!name) return jsonError("List name is required");
          const rows = await sql`
            INSERT INTO mailing_lists (name) VALUES (${name})
            RETURNING id, name, created_at`;
          return Response.json({ list: { ...rows[0], member_count: 0 } }, { status: 201 });
        } catch {
          return jsonError("Unable to create list", 500);
        }
      },
    },
  },
});
