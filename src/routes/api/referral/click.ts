import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

export const Route = createFileRoute("/api/referral/click")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const { code } = body;
          if (!code) return Response.json({ error: "Missing referral code" }, { status: 400 });
          await sql()`UPDATE referrals SET clicks = clicks + 1 WHERE code = ${code}`;
          return Response.json({ success: true });
        } catch {
          return Response.json({ error: "Failed to record click" }, { status: 500 });
        }
      },
    },
  },
});
