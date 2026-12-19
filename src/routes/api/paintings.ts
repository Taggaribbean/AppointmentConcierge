import { createFileRoute } from "@tanstack/react-router";
import { sql as database } from "~/db";

export const Route = createFileRoute("/api/paintings")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const query = database();
          const paintings = await query`
            SELECT id, title, description, image_url,
                   price_original_cents, price_canvas_cents, price_poster_cents,
                   pa_link, canvas_link, poster_link, delivery_time, sort_order
            FROM paintings
            WHERE is_active = true
            ORDER BY sort_order ASC, created_at DESC`;
          return Response.json({ paintings });
        } catch (error) {
          console.error("Public paintings API error", error);
          return Response.json({ paintings: [], error: "Unable to load paintings" }, { status: 500 });
        }
      },
    },
  },
});
