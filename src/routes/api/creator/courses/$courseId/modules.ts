import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { emailOf, userFor, isActiveCreator, courseOwnedBy } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET  /api/creator/courses/$courseId/modules → modules (with lessons) of one of the caller's courses
// POST /api/creator/courses/$courseId/modules → create a module
export const Route = createFileRoute("/api/creator/courses/$courseId/modules")({ server: { handlers: {
  GET: async ({ params, request }) => {
    try {
      const url = new URL(request.url);
      const user = await userFor(emailOf(url.searchParams.get("email") || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await courseOwnedBy(params.courseId, user.id))) return err("Corso non trovato", 404);
      const mods = await sql`
        SELECT * FROM course_modules WHERE course_id = ${params.courseId}
        ORDER BY sort_order ASC, created_at ASC`;
      const modules = await Promise.all(mods.map(async (m: any) => {
        const lessons = await sql`
          SELECT * FROM module_lessons WHERE module_id = ${m.id}
          ORDER BY sort_order ASC, created_at ASC`;
        return { ...m, lessons };
      }));
      return Response.json({ modules });
    } catch {
      return err("Impossibile caricare i moduli", 500);
    }
  },
  POST: async ({ params, request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await courseOwnedBy(params.courseId, user.id))) return err("Corso non trovato", 404);
      if (!b.title) return err("Title is required");
      const count = await sql`SELECT count(*)::int AS n FROM course_modules WHERE course_id = ${params.courseId}`;
      const nextOrder = (count[0]?.n || 0) + 1;
      const rows = await sql`
        INSERT INTO course_modules (course_id, title, description, title_it, description_it, title_en, description_en, sort_order)
        VALUES (${params.courseId}, ${b.title}, ${b.description || ""}, ${b.title_it || ""}, ${b.description_it || ""}, ${b.title_en || ""}, ${b.description_en || ""}, ${Number(b.sort_order) || nextOrder})
        RETURNING *`;
      return Response.json({ module: rows[0] }, { status: 201 });
    } catch {
      return err("Impossibile creare il modulo", 500);
    }
  },
} } });
