import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sanitizeHtml } from "~/lib/sanitize-html";
import { emailOf, userFor, isActiveCreator, courseOwnedBy } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// PUT    /api/creator/courses/$courseId → update one of the caller's courses
// DELETE /api/creator/courses/$courseId → physical delete, only with no enrollments/orders
export const Route = createFileRoute("/api/creator/courses/$courseId")({ server: { handlers: {
  PUT: async ({ params, request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await courseOwnedBy(params.courseId, user.id))) return err("Corso non trovato", 404);
      const rows = await sql`
        UPDATE courses SET
          title = COALESCE(${b.title ?? null}, title),
          subtitle = COALESCE(${b.subtitle ?? null}, subtitle),
          description = COALESCE(${b.description === undefined ? null : sanitizeHtml(b.description)}, description),
          category = COALESCE(${b.category ?? null}, category),
          price_cents = COALESCE(${b.price_cents === undefined ? null : Number(b.price_cents)}, price_cents),
          is_active = COALESCE(${b.is_active === undefined ? null : Boolean(b.is_active)}, is_active),
          image_url = COALESCE(${b.image_url === undefined ? null : String(b.image_url)}, image_url),
          sales_link = COALESCE(${b.sales_link === undefined ? null : String(b.sales_link)}, sales_link),
          title_it = COALESCE(${b.title_it === undefined ? null : String(b.title_it)}, title_it),
          subtitle_it = COALESCE(${b.subtitle_it === undefined ? null : String(b.subtitle_it)}, subtitle_it),
          description_it = COALESCE(${b.description_it === undefined ? null : sanitizeHtml(b.description_it)}, description_it),
          title_en = COALESCE(${b.title_en === undefined ? null : String(b.title_en)}, title_en),
          subtitle_en = COALESCE(${b.subtitle_en === undefined ? null : String(b.subtitle_en)}, subtitle_en),
          description_en = COALESCE(${b.description_en === undefined ? null : sanitizeHtml(b.description_en)}, description_en),
          updated_at = now()
        WHERE id = ${params.courseId} AND owner_user_id = ${user.id}
        RETURNING *`;
      if (!rows.length) return err("Corso non trovato", 404);
      return Response.json({ course: rows[0] });
    } catch {
      return err("Impossibile aggiornare il corso", 500);
    }
  },
  DELETE: async ({ params, request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!(await courseOwnedBy(params.courseId, user.id))) return err("Corso non trovato", 404);
      const enr = await sql`SELECT count(*)::int AS n FROM enrollments WHERE course_id = ${params.courseId}`;
      if ((enr[0]?.n || 0) > 0) return err("Non puoi eliminare un corso che ha iscrizioni", 400);
      const ord = await sql`SELECT count(*)::int AS n FROM tier_orders WHERE course_id = ${params.courseId}`;
      if ((ord[0]?.n || 0) > 0) return err("Non puoi eliminare un corso che ha ordini registrati", 400);
      await sql`DELETE FROM courses WHERE id = ${params.courseId} AND owner_user_id = ${user.id}`;
      return Response.json({ ok: true });
    } catch {
      return err("Impossibile eliminare il corso", 500);
    }
  },
} } });
