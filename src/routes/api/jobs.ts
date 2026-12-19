import { createFileRoute } from "@tanstack/react-router";
import { sql as database } from "~/db";

export const Route = createFileRoute("/api/jobs")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const query = database();
          const jobs = await query`SELECT id, title, company, description, perks, referral_url, image_url, source, created_at, updated_at FROM jobs WHERE is_active = true ORDER BY created_at DESC`;
          return Response.json({ jobs });
        } catch (error) {
          console.error("Public jobs API error", error);
          return Response.json({ jobs: [], error: "Unable to load jobs" }, { status: 500 });
        }
      },
    },
  },
});
