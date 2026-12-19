import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

export const Route = createFileRoute("/api/referral/stats")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const code = url.searchParams.get("code");
          if (!code) return Response.json({ error: "Missing referral code" }, { status: 400 });
          const rows = await sql()`SELECT code, clicks, conversions, earnings FROM referrals WHERE code = ${code} LIMIT 1`;
          if (!rows.length) return Response.json({ error: "Referral code not found" }, { status: 404 });
          return Response.json(rows[0]);
        } catch {
          return Response.json({ error: "Failed to fetch stats" }, { status: 500 });
        }
      },
    },
  },
});
