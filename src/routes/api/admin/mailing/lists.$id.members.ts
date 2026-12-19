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

export const Route = createFileRoute("/api/admin/mailing/lists/$id/members")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const rows = await sql`SELECT contact_id FROM mailing_list_members WHERE list_id = ${params.id}`;
          return Response.json({ memberIds: rows.map((r: any) => r.contact_id) });
        } catch {
          return jsonError("Unable to load members", 500);
        }
      },
      POST: async ({ request, params }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const lists = await sql`SELECT id FROM mailing_lists WHERE id = ${params.id}`;
          if (!lists[0]) return jsonError("List not found", 404);
          const b = await request.json().catch(() => ({}));
          const ids = Array.isArray(b.contactIds) ? b.contactIds : null;
          if (!ids) return jsonError("contactIds array is required");
          let added = 0;
          for (const cid of ids) {
            const r = await sql`
              INSERT INTO mailing_list_members (list_id, contact_id)
              VALUES (${params.id}, ${String(cid)})
              ON CONFLICT DO NOTHING RETURNING contact_id`;
            if (r[0]) added++;
          }
          return Response.json({ ok: true, added });
        } catch {
          return jsonError("Unable to add members", 500);
        }
      },
      DELETE: async ({ request, params }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const lists = await sql`SELECT id FROM mailing_lists WHERE id = ${params.id}`;
          if (!lists[0]) return jsonError("List not found", 404);
          const b = await request.json().catch(() => ({}));
          const ids = Array.isArray(b.contactIds) ? b.contactIds : null;
          if (!ids) return jsonError("contactIds array is required");
          let removed = 0;
          for (const cid of ids) {
            const r = await sql`
              DELETE FROM mailing_list_members
              WHERE list_id = ${params.id} AND contact_id = ${String(cid)}
              RETURNING contact_id`;
            if (r[0]) removed++;
          }
          return Response.json({ ok: true, removed });
        } catch {
          return jsonError("Unable to remove members", 500);
        }
      },
    },
  },
});
