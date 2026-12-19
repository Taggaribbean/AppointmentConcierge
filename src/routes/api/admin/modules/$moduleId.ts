import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });
// PUT /api/admin/modules/$moduleId    → update module (incl. sort_order + _it fields)
// DELETE /api/admin/modules/$moduleId → delete module (cascades to lessons)
export const Route = createFileRoute("/api/admin/modules/$moduleId")({ server: { handlers: {
  PUT: async ({ params, request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      const b = await request.json();
      if (b.title !== undefined && !String(b.title).trim()) return err("Title cannot be empty");
      const rows = await sql`
        UPDATE course_modules
        SET title = COALESCE(${b.title ?? null}, title),
            description = COALESCE(${b.description ?? null}, description),
            title_it = COALESCE(${b.title_it === undefined ? null : String(b.title_it)}, title_it),
            description_it = COALESCE(${b.description_it === undefined ? null : String(b.description_it)}, description_it),
            title_en = COALESCE(${b.title_en === undefined ? null : String(b.title_en)}, title_en),
            description_en = COALESCE(${b.description_en === undefined ? null : String(b.description_en)}, description_en),
            sort_order = COALESCE(${b.sort_order !== undefined ? Number(b.sort_order) : null}, sort_order),
            updated_at = now()
        WHERE id = ${params.moduleId}
        RETURNING *`;
      if (!rows.length) return err("Module not found", 404);
      return Response.json({ module: rows[0] });
    } catch { return err("Unable to update module", 500); }
  },
  DELETE: async ({ params, request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      await sql`DELETE FROM course_modules WHERE id = ${params.moduleId}`;
      return Response.json({ ok: true });
    } catch { return err("Unable to delete module", 500); }
  },
} } });
