import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";
async function authorized(request: Request) {
  const key = request.headers.get("x-api-key");
  if (!key) return false;
  if (key === ADMIN_KEY) return true;
  const rows = await sql`SELECT value FROM settings WHERE key = 'admin_api_key'`;
  return rows[0]?.value === key;
}
function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

const VALID = ["pending", "in_progress", "done", "rejected"] as const;

// PATCH /api/admin/studio-connect-requests/$id — body { status }
export const Route = createFileRoute("/api/admin/studio-connect-requests/$id")({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        try {
          if (!(await authorized(request))) return jsonError("Unauthorized", 401);
          const b = await request.json().catch(() => null);
          const status = String(b?.status ?? "");
          if (!(VALID as readonly string[]).includes(status))
            return jsonError("status deve essere uno tra: " + VALID.join(", "));
          const rows = await sql`
            UPDATE studio_connect_requests
            SET status = ${status}, updated_at = now()
            WHERE id = ${params.id}
            RETURNING id, status
          `;
          if (!rows.length) return jsonError("Richiesta non trovata", 404);
          return Response.json({ ok: true, request: rows[0] });
        } catch (e) {
          console.error("admin studio-connect-request PATCH error", e);
          return jsonError("Unable to update request", 500);
        }
      },
    },
  },
});
