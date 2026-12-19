import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
// GET /api/courses/$courseId/modules → public curriculum for a course
// (modules with their lessons, ordered; includes _it fields for bilingual display).
export const Route = createFileRoute("/api/courses/$courseId/modules")({ server: { handlers: {
  GET: async ({ params }) => {
    try {
      const mods = await sql`SELECT id, title, description, sort_order, created_at, title_it, description_it, title_en, description_en FROM course_modules WHERE course_id = ${params.courseId} ORDER BY sort_order ASC, created_at ASC`;
      const modules = await Promise.all(mods.map(async (m: any) => {
        const lessons = await sql`SELECT id, title, description, video_url, content_text, pdf_url, duration_minutes, sort_order, title_it, description_it, content_text_it, title_en, description_en, content_text_en FROM module_lessons WHERE module_id = ${m.id} ORDER BY sort_order ASC, created_at ASC`;
        return { ...m, lessons };
      }));
      return Response.json({ modules });
    } catch {
      return Response.json({ modules: [] });
    }
  },
} } });
