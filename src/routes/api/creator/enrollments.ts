import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { emailOf, userFor, isActiveCreator } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET /api/creator/enrollments?email=…
// Students enrolled (status active|pending) in the caller's own courses.
// v1: list only — NO email sending (owner decision pending).
export const Route = createFileRoute("/api/creator/enrollments")({ server: { handlers: {
  GET: async ({ request }) => {
    try {
      const url = new URL(request.url);
      const user = await userFor(emailOf(url.searchParams.get("email") || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      const rows = await sql`
        SELECT c.title, c.title_it, c.title_en, e.email AS student_email, e.status, e.created_at
        FROM enrollments e
        JOIN courses c ON c.id = e.course_id
        WHERE c.owner_user_id = ${user.id} AND e.status IN ('active', 'pending')
        ORDER BY e.created_at DESC`;
      return Response.json({
        enrollments: rows.map((r: any) => ({
          course_title: r.title,
          course_title_it: r.title_it,
          course_title_en: r.title_en,
          student_email: r.student_email,
          status: r.status,
          created_at: r.created_at,
        })),
      });
    } catch {
      return err("Impossibile caricare gli iscritti", 500);
    }
  },
} } });
