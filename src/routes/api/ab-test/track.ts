import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

export const Route = createFileRoute("/api/ab-test/track")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const { variant, action, session_id } = body;

          if (!variant || !action) {
            return Response.json({ error: "variant and action are required" }, { status: 400 });
          }

          await sql()`
            INSERT INTO ab_test_events (variant, action, session_id)
            VALUES (${variant}, ${action}, ${session_id || null})
          `;

          return Response.json({ success: true });
        } catch {
          return Response.json({ error: "Failed to track event" }, { status: 500 });
        }
      },
    },
  },
});
