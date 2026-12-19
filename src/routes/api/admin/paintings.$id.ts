import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";
function error(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
function toInt(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export const Route = createFileRoute("/api/admin/paintings/$id")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        try {
          if (request.headers.get("x-api-key") !== ADMIN_KEY) return error("Unauthorized", 401);
          const b = await request.json();
          const rows = await sql`
            UPDATE paintings SET
              title = COALESCE(${b.title ?? null}, title),
              description = COALESCE(${b.description ?? null}, description),
              image_url = COALESCE(${b.image_url ?? null}, image_url),
              price_original_cents = COALESCE(${toInt(b.price_original_cents)}, price_original_cents),
              price_canvas_cents = COALESCE(${toInt(b.price_canvas_cents)}, price_canvas_cents),
              price_poster_cents = COALESCE(${toInt(b.price_poster_cents)}, price_poster_cents),
              pa_link = COALESCE(${b.pa_link ?? null}, pa_link),
              canvas_link = COALESCE(${b.canvas_link ?? null}, canvas_link),
              poster_link = COALESCE(${b.poster_link ?? null}, poster_link),
              delivery_time = COALESCE(${b.delivery_time ?? null}, delivery_time),
              is_active = COALESCE(${typeof b.is_active === "boolean" ? b.is_active : null}, is_active),
              sort_order = COALESCE(${toInt(b.sort_order)}, sort_order),
              updated_at = now()
            WHERE id = ${params.id}
            RETURNING *`;
          if (!rows[0]) return error("Painting not found", 404);
          return Response.json({ painting: rows[0] });
        } catch {
          return error("Unable to update painting", 500);
        }
      },
      DELETE: async ({ request, params }) => {
        try {
          if (request.headers.get("x-api-key") !== ADMIN_KEY) return error("Unauthorized", 401);
          const rows = await sql`
            UPDATE paintings SET is_active = false, updated_at = now()
            WHERE id = ${params.id} RETURNING *`;
          if (!rows[0]) return error("Painting not found", 404);
          return Response.json({ painting: rows[0] });
        } catch {
          return error("Unable to delete painting", 500);
        }
      },
    },
  },
});
