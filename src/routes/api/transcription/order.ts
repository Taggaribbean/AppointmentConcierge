import { createFileRoute } from "@tanstack/react-router";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { sql as database } from "~/db";
import { createTranscription, isTestMode, publicBaseUrl } from "~/lib/transcription";

const CALLBACK = `${publicBaseUrl()}/api/transcription/callback`;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Route = createFileRoute("/api/transcription/order")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const { email, name, file_url, language = "english", turnaround_time = "5_days", text_format = "clean_verbatim", speakers = "1_or_2", comment, mode = "test", order_id, user_id } = body;
          if (!email || !emailPattern.test(email)) return Response.json({ error: "A valid email is required" }, { status: 400 });
          if (!file_url || !/^https?:\/\//i.test(file_url)) return Response.json({ error: "A public file URL is required" }, { status: 400 });

          const query = database();
          const live = mode === "live" && !isTestMode();

          // Optional linkage to a logged-in user: use the user_id sent by the
          // client, or derive it from the email if a matching account exists.
          const requestedUserId = String(user_id || "").trim();
          let userId: string | null = requestedUserId || null;
          if (!userId) {
            const users = await query`SELECT id FROM users WHERE lower(email) = lower(${email}) LIMIT 1`;
            if (users.length) userId = String(users[0].id);
          }

          // If the order already exists (created by /api/transcription/upload),
          // submit the stored file to GoTranscript and update the row in place.
          if (order_id) {
            const existing = await query`SELECT id FROM transcription_orders WHERE id::text = ${String(order_id)} AND lower(customer_email) = lower(${email}) LIMIT 1`;
            if (!existing.length) return Response.json({ error: "Order not found" }, { status: 404 });
            const quote = await createTranscription({ file_url, language, turnaround_time, text_format, speakers, comment, callback_url: CALLBACK, mode: live ? "live" : "test" });
            const rows = await query`
              UPDATE transcription_orders
              SET language = ${language}, turnaround_time = ${turnaround_time}, text_format = ${text_format},
                  number_of_speakers = ${speakers}, comment = ${comment || null}, status = ${live ? "submitted" : "quoted"},
                  gotranscript_order_id = ${quote.order_id ?? null}, order_total = ${quote.order_total ?? null},
                  delivery_estimate = ${quote.delivery_estimate ?? null}, user_id = COALESCE(user_id, ${userId ?? null})
              WHERE id::text = ${String(order_id)} AND lower(customer_email) = lower(${email})
              RETURNING id, status, order_total, delivery_estimate, gotranscript_order_id`;
            return Response.json({ status: rows[0].status, order_id: rows[0].id, gotranscript_order_id: rows[0].gotranscript_order_id, order_total: quote.order_total, seconds: quote.seconds, delivery_estimate: quote.delivery_estimate, test_mode: isTestMode() });
          }

          // Legacy flow: quote first, then persist the order.
          const quote = await createTranscription({ file_url, language, turnaround_time, text_format, speakers, comment, callback_url: CALLBACK, mode: live ? "live" : "test" });
          const rows = await query`INSERT INTO transcription_orders (customer_email, customer_name, file_url, language, turnaround_time, text_format, number_of_speakers, comment, status, gotranscript_order_id, order_total, delivery_estimate, user_id) VALUES (${email}, ${name || null}, ${file_url}, ${language}, ${turnaround_time}, ${text_format}, ${speakers}, ${comment || null}, ${live ? "submitted" : "quoted"}, ${quote.order_id ?? null}, ${quote.order_total ?? null}, ${quote.delivery_estimate ?? null}, ${userId ?? null}) RETURNING id, status, order_total, delivery_estimate, gotranscript_order_id`;
          return Response.json({ status: rows[0].status, order_id: rows[0].id, gotranscript_order_id: rows[0].gotranscript_order_id, order_total: quote.order_total, seconds: quote.seconds, delivery_estimate: quote.delivery_estimate, test_mode: isTestMode() });
        } catch (error) {
          console.error("Transcription order error", error);
          return Response.json({ error: error instanceof Error ? error.message : "Unable to place order" }, { status: 500 });
        }
      },
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const email = url.searchParams.get("email");
        const orderId = url.searchParams.get("order_id");
        if (!email || !orderId) return Response.json({ error: "Email and order ID are required" }, { status: 400 });
        try {
          const query = database();
          const rows = await query`SELECT id, customer_email, customer_name, language, turnaround_time, text_format, status, order_total, delivery_estimate, transcription_url, created_at FROM transcription_orders WHERE id::text = ${orderId} AND lower(customer_email) = lower(${email}) LIMIT 1`;
          return rows.length ? Response.json({ order: rows[0] }) : Response.json({ error: "Order not found" }, { status: 404 });
        } catch {
          return Response.json({ error: "Unable to check order status" }, { status: 500 });
        }
      },
      DELETE: async ({ request }) => {
        try {
          const body = await request.json();
          const { email, order_id } = body;
          if (!email || !emailPattern.test(email)) return Response.json({ error: "A valid email is required" }, { status: 400 });
          if (!order_id) return Response.json({ error: "Order ID is required" }, { status: 400 });

          const query = database();
          const rows = await query`SELECT id, status, file_url FROM transcription_orders WHERE id::text = ${String(order_id)} AND lower(customer_email) = lower(${email}) LIMIT 1`;
          if (!rows.length) return Response.json({ error: "Order not found" }, { status: 404 });
          const status = rows[0].status;
          if (status !== "quoted" && status !== "error") {
            return Response.json({ error: `Orders in status "${status}" cannot be deleted` }, { status: 409 });
          }

          await query`DELETE FROM transcription_orders WHERE id::text = ${String(order_id)} AND lower(customer_email) = lower(${email})`;

          // Best-effort cleanup of the uploaded audio file.
          const fileUrl: string = rows[0].file_url || "";
          const match = fileUrl.match(/^\/uploads\/([a-zA-Z0-9._-]+)$/);
          if (match) {
            unlink(join(process.cwd(), "public", "uploads", match[1])).catch(() => {});
          }
          return Response.json({ ok: true, order_id });
        } catch (error) {
          console.error("Transcription delete error", error);
          return Response.json({ error: error instanceof Error ? error.message : "Unable to delete order" }, { status: 500 });
        }
      },
    },
  },
});
