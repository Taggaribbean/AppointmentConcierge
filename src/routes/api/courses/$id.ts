import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
const ADMIN_KEY = "elevate-admin-2026";
export const Route = createFileRoute("/api/courses/$id")({ server: { handlers: {
  GET: async ({ params, request }) => {
    const isAdmin = request.headers.get("x-api-key") === ADMIN_KEY;
    // Accepts both the course UUID and its human-readable slug. The id::text
    // comparison avoids a UUID cast error when the param is a slug.
    try {
      let rows;
      if (isAdmin) {
        rows = await sql`SELECT id,slug,title,subtitle,description,category,price_cents,image_url,video_url,pdf_url,pdf_urls,gallery_images,created_at,title_it,subtitle_it,description_it,video_url_it,pdf_urls_it,title_en,subtitle_en,description_en,image_url_en FROM courses WHERE id::text = ${params.id} OR slug = ${params.id}`;
      } else {
        rows = await sql`SELECT id,slug,title,subtitle,description,category,price_cents,image_url,video_url,pdf_url,pdf_urls,gallery_images,created_at,title_it,subtitle_it,description_it,video_url_it,pdf_urls_it,title_en,subtitle_en,description_en,image_url_en FROM courses WHERE (id::text = ${params.id} OR slug = ${params.id}) AND is_active=true`;
      }
      if (!rows.length) return Response.json({ error: "Not found" }, { status: 404 });
      return Response.json({ course: rows[0] });
    } catch {
      return Response.json({ error: "Unable to load course" }, { status: 500 });
    }
  }
} } });
