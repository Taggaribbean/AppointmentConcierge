import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

/**
 * GET /api/admin/analytics — aggregate + recent page-event stats.
 * Protected by the admin API key (same pattern as /api/admin/messages).
 */
const ADMIN_KEY = "elevate-admin-2026";

export const Route = createFileRoute("/api/admin/analytics")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const key = request.headers.get("x-api-key");
        if (key !== ADMIN_KEY) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        try {
          const [counts, topPages, topRefs, hourly, recent] = await Promise.all([
            // Visits + unique visitors for today / 7d / 30d
            sql`
              SELECT
                (SELECT count(*)::int FROM page_events WHERE created_at >= date_trunc('day', now())) AS visits_today,
                (SELECT count(*)::int FROM page_events WHERE created_at >= now() - interval '7 days') AS visits_7d,
                (SELECT count(*)::int FROM page_events WHERE created_at >= now() - interval '30 days') AS visits_30d,
                (SELECT count(DISTINCT visitor_id)::int FROM page_events WHERE created_at >= date_trunc('day', now())) AS uniq_today,
                (SELECT count(DISTINCT visitor_id)::int FROM page_events WHERE created_at >= now() - interval '7 days') AS uniq_7d,
                (SELECT count(DISTINCT visitor_id)::int FROM page_events WHERE created_at >= now() - interval '30 days') AS uniq_30d
            `,
            // Top 10 pages
            sql`
              SELECT path, count(*)::int AS n
              FROM page_events
              GROUP BY path
              ORDER BY n DESC, path
              LIMIT 10
            `,
            // Top 10 referrers (empty excluded)
            sql`
              SELECT referrer, count(*)::int AS n
              FROM page_events
              WHERE referrer <> ''
              GROUP BY referrer
              ORDER BY n DESC, referrer
              LIMIT 10
            `,
            // Last 24h, one row per hour (empty hours filled with 0)
            sql`
              SELECT h.h AS hour, count(e.id)::int AS n
              FROM generate_series(
                     date_trunc('hour', now() - interval '23 hours'),
                     date_trunc('hour', now()),
                     interval '1 hour'
                   ) AS h(h)
              LEFT JOIN page_events e ON date_trunc('hour', e.created_at) = h.h
              GROUP BY h.h
              ORDER BY h.h
            `,
            // Last 20 events
            sql`
              SELECT id, visitor_id, path, referrer, created_at
              FROM page_events
              ORDER BY created_at DESC
              LIMIT 20
            `,
          ]);
          return Response.json({
            counts: counts[0] ?? null,
            topPages,
            topReferrers: topRefs,
            hourly: hourly.map((h: any) => ({
              hour: String(h.hour),
              n: h.n ?? 0,
            })),
            recent: recent.map((e: any) => ({
              id: e.id,
              visitor_id: e.visitor_id,
              path: e.path,
              referrer: e.referrer,
              created_at: String(e.created_at),
            })),
          });
        } catch (error) {
          console.error("Failed to load analytics", error);
          return Response.json({ error: "Unable to load analytics" }, { status: 500 });
        }
      },
    },
  },
});
