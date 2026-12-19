import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

async function authorized(request: Request) {
  const key = request.headers.get("x-api-key");
  if (!key) return false;
  const rows = await sql()`SELECT value FROM settings WHERE key = 'admin_api_key'`;
  return rows[0]?.value === key;
}

export const Route = createFileRoute("/api/admin/ab-test/results")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          if (!(await authorized(request))) {
            return Response.json({ error: "Unauthorized" }, { status: 401 });
          }

          const rows = await sql()`
            SELECT variant, action, COUNT(*)::int AS count
            FROM ab_test_events
            GROUP BY variant, action
            ORDER BY variant, action
          `;

          // Aggregate by variant
          const results: Record<string, { views: number; clicks_cta: number }> = {};
          for (const r of rows) {
            if (!results[r.variant]) results[r.variant] = { views: 0, clicks_cta: 0 };
            if (r.action === "view") results[r.variant].views = r.count;
            if (r.action === "click_cta") results[r.variant].clicks_cta = r.count;
          }

          return Response.json({ results, raw: rows });
        } catch {
          return Response.json({ error: "Failed to load A/B results" }, { status: 500 });
        }
      },
    },
  },
});
