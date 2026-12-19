import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

/**
 * Lesson-completion tracking for students.
 *
 * GET  /api/progress?email=…&courseId=…   → per-course progress summary:
 *       { lesson_ids: string[], completed: n, total: n, percent: n, all_complete: bool }
 * POST /api/progress { email, lessonId }  → toggles completion for a lesson:
 *       { completed: bool } (true = now marked complete)
 *
 * Auth: same pattern as the existing dashboard APIs — the caller must present
 * the email of a registered user (a user row is created at first login via
 * /api/auth/login). Unknown email → 401; no active enrollment in the course
 * → 403. Progress is only ever read/written for the caller's own user row.
 */

function emailOf(raw: string): string {
  return (raw || "").trim().toLowerCase();
}

async function userFor(email: string): Promise<{ id: string; name: string } | null> {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const rows = await sql`SELECT id, name FROM users WHERE email = ${email} LIMIT 1`;
  return rows.length ? rows[0] : null;
}

/** True when the user has an active enrollment in this course. */
async function hasActiveEnrollment(email: string, courseId: string): Promise<boolean> {
  const rows = await sql`
    SELECT id FROM enrollments
    WHERE email = ${email} AND course_id = ${courseId} AND status = 'active'
    LIMIT 1`;
  return rows.length > 0;
}

/** All lesson ids of a course (via modules), plus the user's completed subset. */
async function courseProgress(userId: string, courseId: string) {
  const lessons = await sql`
    SELECT ml.id FROM module_lessons ml
    JOIN course_modules cm ON cm.id = ml.module_id
    WHERE cm.course_id = ${courseId}
    ORDER BY cm.sort_order ASC, ml.sort_order ASC`;
  const done = await sql`
    SELECT lp.lesson_id FROM lesson_progress lp
    JOIN module_lessons ml ON ml.id = lp.lesson_id
    JOIN course_modules cm ON cm.id = ml.module_id
    WHERE lp.user_id = ${userId} AND cm.course_id = ${courseId}`;
  const total = lessons.length;
  const completed = done.length;
  return {
    lesson_ids: done.map((d: any) => String(d.lesson_id)),
    completed,
    total,
    percent: total ? Math.round((completed / total) * 100) : 0,
    all_complete: total > 0 && completed >= total,
  };
}

export const Route = createFileRoute("/api/progress")({ server: { handlers: {
  GET: async ({ request }) => {
    try {
      const url = new URL(request.url);
      const email = emailOf(url.searchParams.get("email") || "");
      const courseId = (url.searchParams.get("courseId") || "").trim();
      const user = await userFor(email);
      if (!user) return Response.json({ error: "Autenticazione richiesta" }, { status: 401 });
      if (!courseId) return Response.json({ error: "courseId è obbligatorio" }, { status: 400 });
      if (!(await hasActiveEnrollment(email, courseId))) {
        return Response.json({ error: "Iscrizione attiva non trovata per questo corso" }, { status: 403 });
      }
      const progress = await courseProgress(user.id, courseId);
      return Response.json(progress);
    } catch {
      return Response.json({ error: "Impossibile caricare il progresso" }, { status: 500 });
    }
  },
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const email = emailOf(b?.email || "");
      const lessonId = (b?.lessonId || "").trim();
      const user = await userFor(email);
      if (!user) return Response.json({ error: "Autenticazione richiesta" }, { status: 401 });
      if (!lessonId) return Response.json({ error: "lessonId è obbligatorio" }, { status: 400 });
      // Which course does this lesson belong to?
      const lesson = await sql`
        SELECT cm.course_id FROM module_lessons ml
        JOIN course_modules cm ON cm.id = ml.module_id
        WHERE ml.id = ${lessonId} LIMIT 1`;
      if (!lesson.length) return Response.json({ error: "Lezione non trovata" }, { status: 404 });
      const courseId = lesson[0].course_id;
      if (!(await hasActiveEnrollment(email, String(courseId)))) {
        return Response.json({ error: "Iscrizione attiva non trovata per questo corso" }, { status: 403 });
      }
      // Toggle: row exists → remove (un-complete); else insert (complete).
      const existing = await sql`
        SELECT 1 FROM lesson_progress WHERE user_id = ${user.id} AND lesson_id = ${lessonId} LIMIT 1`;
      if (existing.length) {
        await sql`DELETE FROM lesson_progress WHERE user_id = ${user.id} AND lesson_id = ${lessonId}`;
        return Response.json({ completed: false });
      }
      await sql`
        INSERT INTO lesson_progress (user_id, lesson_id)
        VALUES (${user.id}, ${lessonId})
        ON CONFLICT (user_id, lesson_id) DO NOTHING`;
      return Response.json({ completed: true });
    } catch {
      return Response.json({ error: "Impossibile aggiornare il progresso" }, { status: 500 });
    }
  },
} } });
