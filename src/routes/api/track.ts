import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

/**
 * Anonymous page-view tracking (GDPR-friendly).
 *
 * POST /api/track  { visitor_id, path, referrer, user_agent }
 *   → INSERT one row into page_events and return { ok: true }.
 *
 * Privacy: visitor_id is an anonymous UUID generated client-side and kept in
 * localStorage (NOT a cookie). No IP address or email is ever stored.
 */
export const Route = createFileRoute("/api/track")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          let body: any = {};
          try {
            body = await request.json();
          } catch {
            return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
          }

          const visitorId = typeof body?.visitor_id === "string" ? body.visitor_id.trim() : "";
          const path = typeof body?.path === "string" ? body.path.trim() : "";
          const referrer = typeof body?.referrer === "string" ? body.referrer.trim() : "";
          const userAgent = typeof body?.user_agent === "string" ? body.user_agent.trim() : "";

          // Basic validation
          if (!visitorId || visitorId.length > 64) {
            return Response.json({ ok: false, error: "visitor_id required (max 64 chars)" }, { status: 400 });
          }
          if (!path.startsWith("/")) {
            return Response.json({ ok: false, error: "path must start with /" }, { status: 400 });
          }
          if (path.length > 500) {
            return Response.json({ ok: false, error: "path too long" }, { status: 400 });
          }
          // Defend the API: never record admin or API traffic even if asked.
          if (path.startsWith("/api/") || path.startsWith("/admin")) {
            return Response.json({ ok: true }); // silently ignore
          }

          await sql`
            INSERT INTO page_events (visitor_id, path, referrer, user_agent)
            VALUES (${visitorId}, ${path}, ${referrer.slice(0, 500)}, ${userAgent.slice(0, 500)})
          `;
          return Response.json({ ok: true });
        } catch (error) {
          console.error("Failed to record page event", error);
          // Fire-and-forget analytics: never fail the page over tracking.
          return Response.json({ ok: true }, { status: 200 });
        }
      },
    },
  },
});
