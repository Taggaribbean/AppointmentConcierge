import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sanitizeHtml } from "~/lib/sanitize-html";
import { emailOf, userFor, isActiveCreator, lessonOwnedBy } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// PUT    /api/creator/lessons/$lessonId → update a lesson of one of the caller's courses
// DELETE /api/creator/lessons/$lessonId → delete a lesson
export const Route = createFileRoute("/api/creator/lessons/$lessonId")({ server: { handlers: {
  PUT: async ({ params, request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await lessonOwnedBy(params.lessonId, user.id))) return err("Lezione non trovata", 404);
      if (b.title !== undefined && !String(b.title).trim()) return err("Title cannot be empty");
      const rows = await sql`
        UPDATE module_lessons
        SET title = COALESCE(${b.title ?? null}, title),
            description = COALESCE(${b.description ?? null}, description),
            video_url = COALESCE(${b.video_url ?? null}, video_url),
            content_text = COALESCE(${b.content_text === undefined ? null : sanitizeHtml(b.content_text)}, content_text),
            pdf_url = COALESCE(${b.pdf_url ?? null}, pdf_url),
            duration_minutes = COALESCE(${b.duration_minutes !== undefined ? Number(b.duration_minutes) : null}, duration_minutes),
            sort_order = COALESCE(${b.sort_order !== undefined ? Number(b.sort_order) : null}, sort_order),
            title_it = COALESCE(${b.title_it === undefined ? null : String(b.title_it)}, title_it),
            description_it = COALESCE(${b.description_it === undefined ? null : String(b.description_it)}, description_it),
            content_text_it = COALESCE(${b.content_text_it === undefined ? null : sanitizeHtml(b.content_text_it)}, content_text_it),
            title_en = COALESCE(${b.title_en === undefined ? null : String(b.title_en)}, title_en),
            description_en = COALESCE(${b.description_en === undefined ? null : String(b.description_en)}, description_en),
            content_text_en = COALESCE(${b.content_text_en === undefined ? null : sanitizeHtml(b.content_text_en)}, content_text_en),
            updated_at = now()
        WHERE id = ${params.lessonId}
        RETURNING *`;
      if (!rows.length) return err("Lezione non trovata", 404);
      return Response.json({ lesson: rows[0] });
    } catch {
      return err("Impossibile aggiornare la lezione", 500);
    }
  },
  DELETE: async ({ params, request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await lessonOwnedBy(params.lessonId, user.id))) return err("Lezione non trovata", 404);
      await sql`DELETE FROM module_lessons WHERE id = ${params.lessonId}`;
      return Response.json({ ok: true });
    } catch {
      return err("Impossibile eliminare la lezione", 500);
    }
  },
} } });
