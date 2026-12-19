import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sanitizeHtml } from "~/lib/sanitize-html";
import { emailOf, userFor, isActiveCreator, moduleOwnedBy } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET  /api/creator/modules/$moduleId/lessons → lessons of one of the caller's modules
// POST /api/creator/modules/$moduleId/lessons → create a lesson
export const Route = createFileRoute("/api/creator/modules/$moduleId/lessons")({ server: { handlers: {
  GET: async ({ params, request }) => {
    try {
      const url = new URL(request.url);
      const user = await userFor(emailOf(url.searchParams.get("email") || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await moduleOwnedBy(params.moduleId, user.id))) return err("Modulo non trovato", 404);
      const lessons = await sql`
        SELECT * FROM module_lessons WHERE module_id = ${params.moduleId}
        ORDER BY sort_order ASC, created_at ASC`;
      return Response.json({ lessons });
    } catch {
      return err("Impossibile caricare le lezioni", 500);
    }
  },
  POST: async ({ params, request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await moduleOwnedBy(params.moduleId, user.id))) return err("Modulo non trovato", 404);
      if (!b.title) return err("Title is required");
      const count = await sql`SELECT count(*)::int AS n FROM module_lessons WHERE module_id = ${params.moduleId}`;
      const nextOrder = (count[0]?.n || 0) + 1;
      const rows = await sql`
        INSERT INTO module_lessons (module_id, title, description, video_url, content_text, pdf_url, duration_minutes, sort_order, title_it, description_it, content_text_it, title_en, description_en, content_text_en)
        VALUES (${params.moduleId}, ${b.title}, ${b.description || ""}, ${b.video_url || ""}, ${sanitizeHtml(b.content_text) || ""}, ${b.pdf_url || ""}, ${Number(b.duration_minutes) || 0}, ${Number(b.sort_order) || nextOrder}, ${b.title_it || ""}, ${b.description_it || ""}, ${sanitizeHtml(b.content_text_it) || ""}, ${b.title_en || ""}, ${b.description_en || ""}, ${sanitizeHtml(b.content_text_en) || ""})
        RETURNING *`;
      return Response.json({ lesson: rows[0] }, { status: 201 });
    } catch {
      return err("Impossibile creare la lezione", 500);
    }
  },
} } });
