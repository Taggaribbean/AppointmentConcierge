import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { emailOf, userFor, isActiveCreator, moduleOwnedBy } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// PUT    /api/creator/modules/$moduleId → update a module of one of the caller's courses
// DELETE /api/creator/modules/$moduleId → delete (cascades to lessons)
export const Route = createFileRoute("/api/creator/modules/$moduleId")({ server: { handlers: {
  PUT: async ({ params, request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await moduleOwnedBy(params.moduleId, user.id))) return err("Modulo non trovato", 404);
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
      if (!rows.length) return err("Modulo non trovato", 404);
      return Response.json({ module: rows[0] });
    } catch {
      return err("Impossibile aggiornare il modulo", 500);
    }
  },
  DELETE: async ({ params, request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await moduleOwnedBy(params.moduleId, user.id))) return err("Modulo non trovato", 404);
      await sql`DELETE FROM course_modules WHERE id = ${params.moduleId}`;
      return Response.json({ ok: true });
    } catch {
      return err("Impossibile eliminare il modulo", 500);
    }
  },
} } });
