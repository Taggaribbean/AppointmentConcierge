import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sanitizeHtml } from "~/lib/sanitize-html";
const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });
// POST /api/admin/modules/$moduleId/lessons → create a lesson inside a module
export const Route = createFileRoute("/api/admin/modules/$moduleId/lessons")({ server: { handlers: {
  POST: async ({ params, request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      const b = await request.json();
      if (!b.title) return err("Title is required");
      const count = await sql`SELECT count(*)::int AS n FROM module_lessons WHERE module_id = ${params.moduleId}`;
      const nextOrder = (count[0]?.n || 0) + 1;
      const rows = await sql`INSERT INTO module_lessons (module_id, title, description, video_url, content_text, pdf_url, duration_minutes, sort_order, title_it, description_it, content_text_it, title_en, description_en, content_text_en)
        VALUES (${params.moduleId}, ${b.title}, ${b.description || ""}, ${b.video_url || ""}, ${sanitizeHtml(b.content_text) || ""}, ${b.pdf_url || ""}, ${Number(b.duration_minutes) || 0}, ${Number(b.sort_order) || nextOrder}, ${b.title_it || ""}, ${b.description_it || ""}, ${sanitizeHtml(b.content_text_it) || ""}, ${b.title_en || ""}, ${b.description_en || ""}, ${sanitizeHtml(b.content_text_en) || ""}) RETURNING *`;
      return Response.json({ lesson: rows[0] }, { status: 201 });
    } catch { return err("Unable to create lesson", 500); }
  },
} } });
