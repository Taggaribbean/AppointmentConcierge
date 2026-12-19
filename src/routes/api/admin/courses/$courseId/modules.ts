import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });
// GET /api/admin/courses/$courseId/modules  → list modules (with lessons, incl. _it fields)
// POST /api/admin/courses/$courseId/modules → create a module
export const Route = createFileRoute("/api/admin/courses/$courseId/modules")({ server: { handlers: {
  GET: async ({ params, request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      const mods = await sql`SELECT * FROM course_modules WHERE course_id = ${params.courseId} ORDER BY sort_order ASC, created_at ASC`;
      const modules = await Promise.all(mods.map(async (m: any) => {
        const lessons = await sql`SELECT * FROM module_lessons WHERE module_id = ${m.id} ORDER BY sort_order ASC, created_at ASC`;
        return { ...m, lessons };
      }));
      return Response.json({ modules });
    } catch { return err("Unable to load modules", 500); }
  },
  POST: async ({ params, request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      const b = await request.json();
      if (!b.title) return err("Title is required");
      const count = await sql`SELECT count(*)::int AS n FROM course_modules WHERE course_id = ${params.courseId}`;
      const nextOrder = (count[0]?.n || 0) + 1;
      const rows = await sql`INSERT INTO course_modules (course_id, title, description, title_it, description_it, title_en, description_en, sort_order) VALUES (${params.courseId}, ${b.title}, ${b.description || ""}, ${b.title_it || ""}, ${b.description_it || ""}, ${b.title_en || ""}, ${b.description_en || ""}, ${Number(b.sort_order) || nextOrder}) RETURNING *`;
      return Response.json({ module: rows[0] }, { status: 201 });
    } catch { return err("Unable to create module", 500); }
  },
} } });
