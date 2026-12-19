import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";
function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

function toInt(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export const Route = createFileRoute("/api/admin/paintings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          if (request.headers.get("x-api-key") !== ADMIN_KEY) return jsonError("Unauthorized", 401);
          const paintings = await sql`SELECT * FROM paintings ORDER BY sort_order ASC, created_at DESC`;
          return Response.json({ paintings });
        } catch {
          return jsonError("Unable to load paintings", 500);
        }
      },
      POST: async ({ request }) => {
        try {
          if (request.headers.get("x-api-key") !== ADMIN_KEY) return jsonError("Unauthorized", 401);
          const b = await request.json();
          const {
            title, description = null, image_url = null,
            price_original_cents = null, price_canvas_cents = null, price_poster_cents = null,
            pa_link = null, canvas_link = null, poster_link = null,
            delivery_time = null, is_active = true, sort_order = 0,
          } = b;
          if (!title || !String(title).trim()) return jsonError("Title is required");
          const rows = await sql`
            INSERT INTO paintings
              (title, description, image_url, price_original_cents, price_canvas_cents, price_poster_cents,
               pa_link, canvas_link, poster_link, delivery_time, is_active, sort_order)
            VALUES
              (${String(title).trim()}, ${description}, ${image_url},
               ${toInt(price_original_cents)}, ${toInt(price_canvas_cents)}, ${toInt(price_poster_cents)},
               ${pa_link}, ${canvas_link}, ${poster_link}, ${delivery_time}, ${Boolean(is_active)},
               ${toInt(sort_order) ?? 0})
            RETURNING *`;
          return Response.json({ painting: rows[0] }, { status: 201 });
        } catch (error) {
          console.error(error);
          return jsonError("Unable to create painting", 500);
        }
      },
    },
  },
});
