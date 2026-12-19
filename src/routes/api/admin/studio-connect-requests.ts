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

// GET /api/admin/studio-connect-requests — coda "Ti connettiamo noi".
export const Route = createFileRoute("/api/admin/studio-connect-requests")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          if (!(await authorized(request))) return jsonError("Unauthorized", 401);
          const rows = await sql`
            SELECT r.id, r.whatsapp_number, r.instagram_handle, r.notes, r.status, r.created_at,
                   a.studio_name, a.email, a.phone, a.first_name, a.last_name
            FROM studio_connect_requests r
            JOIN studio_accounts a ON a.id = r.studio_account_id
            ORDER BY r.created_at DESC
          `;
          return Response.json({
            requests: (rows as any[]).map((r) => ({ ...r, created_at: String(r.created_at) })),
          });
        } catch (e) {
          console.error("admin studio-connect-requests GET error", e);
          return jsonError("Unable to load requests", 500);
        }
      },
    },
  },
});
