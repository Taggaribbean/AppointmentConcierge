import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });
// GET /api/admin/courses/$courseId/modules  → list modules (with lessons, incl. _it fields)
// POST /api/admin/courses/$courseId/modules → create a module
export const Route = createFileRoute("/api/admin/courses/modules")({ server: { handlers: {
  GET: async ({ params, request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      // Two queries instead of the previous 1+N (one lesson query per module).
      // Each `sql` call is a separate HTTP request through Neon's serverless
      // proxy, so the old per-module loop cost 19–25 round trips for the
      // imported courses (measured ~850 ms warm for the 24-module Sales course)
      // vs 2 here. Response shape is unchanged: [{ ...module, lessons }] with
      // lessons ordered by sort_order/created_at exactly as the per-module
      // query did (ORDER BY module_id only groups rows; the JS regroup below
      // discards that group order).
      const mods = await sql`SELECT * FROM course_modules WHERE course_id = ${params.courseId} ORDER BY sort_order ASC, created_at ASC`;
      const lessons = mods.length
        ? await sql`SELECT * FROM module_lessons WHERE module_id IN (SELECT id FROM course_modules WHERE course_id = ${params.courseId}) ORDER BY module_id, sort_order ASC, created_at ASC`
        : [];
      const byModule = new Map<string, any[]>();
      for (const l of lessons) {
        const key = String(l.module_id);
        const arr = byModule.get(key);
        if (arr) arr.push(l);
        else byModule.set(key, [l]);
      }
      const modules = mods.map((m: any) => ({ ...m, lessons: byModule.get(String(m.id)) || [] }));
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
