import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

async function getUserId(request: Request): Promise<string | null> {
  // Simple auth: check for an Authorization header with email
  const auth = request.headers.get("Authorization");
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const email = auth.slice(7);
  const rows = await sql()`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
  return rows.length ? rows[0].id : null;
}

export const Route = createFileRoute("/api/referral/dashboard")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const userId = await getUserId(request);
          if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

          const referrals = await sql()`
            SELECT id, code, referred_email, status, clicks, conversions, earnings, created_at
            FROM referrals WHERE referrer_id = ${userId}
            ORDER BY created_at DESC
          `;

          const summary = await sql()`
            SELECT
              COUNT(*)::int AS total,
              COALESCE(SUM(clicks), 0)::int AS total_clicks,
              COALESCE(SUM(conversions), 0)::int AS total_conversions,
              COALESCE(SUM(earnings), 0)::float AS total_earnings
            FROM referrals WHERE referrer_id = ${userId}
          `;

          return Response.json({
            referrals: referrals.map((r) => ({
              ...r,
              created_at: String(r.created_at),
            })),
            summary: summary[0] || { total: 0, total_clicks: 0, total_conversions: 0, total_earnings: 0 },
          });
        } catch {
          return Response.json({ error: "Failed to fetch dashboard" }, { status: 500 });
        }
      },
    },
  },
});
