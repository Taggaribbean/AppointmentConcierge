import { createFileRoute } from "@tanstack/react-router";
import { sql as database } from "~/db";

export const Route = createFileRoute("/api/transcription/orders")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const email = (url.searchParams.get("email") || "").trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return Response.json({ error: "A valid email is required" }, { status: 400 });
        }
        try {
          const query = database();
          // Optional additional filter: if a user_id is passed (or can be derived
          // from the email), also match it. Orders created before the account was
          // linked (user_id IS NULL) for the same email are kept so nothing is lost.
          const requestedUserId = (url.searchParams.get("user_id") || "").trim();
          let userId: string | null = requestedUserId || null;
          if (!userId) {
            const users = await query`SELECT id FROM users WHERE lower(email) = lower(${email}) LIMIT 1`;
            if (users.length) userId = String(users[0].id);
          }
          const rows = userId
            ? await query`
                SELECT id, customer_email, customer_name, file_url, language, turnaround_time,
                       text_format, number_of_speakers, status, gotranscript_order_id,
                       order_total, delivery_estimate, transcription_url, created_at
                FROM transcription_orders
                WHERE lower(customer_email) = lower(${email}) AND (user_id = ${userId} OR user_id IS NULL)
                ORDER BY created_at DESC`
            : await query`
                SELECT id, customer_email, customer_name, file_url, language, turnaround_time,
                       text_format, number_of_speakers, status, gotranscript_order_id,
                       order_total, delivery_estimate, transcription_url, created_at
                FROM transcription_orders
                WHERE lower(customer_email) = lower(${email})
                ORDER BY created_at DESC`;
          return Response.json({ orders: rows });
        } catch (error) {
          console.error("Transcription orders error", error);
          return Response.json({ error: "Unable to load orders" }, { status: 500 });
        }
      },
    },
  },
});
