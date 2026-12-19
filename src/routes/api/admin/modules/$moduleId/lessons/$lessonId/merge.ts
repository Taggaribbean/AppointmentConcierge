import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });
/**
 * Append B's content to A's with a clean visual separator. Both inputs are
 * already-sanitized HTML stored by the admin APIs (RichTextEditor → sanitizeHtml),
 * and `<br>` is in the sanitizer allowlist, so the concatenation stays safe.
 * Empty sides are handled gracefully (empty + empty → "", empty + B → B).
 */
function appendContent(a: string, b: string): string {
  const A = (a ?? "").trim();
  const B = (b ?? "").trim();
  if (!A && !B) return "";
  if (!A) return B;
  if (!B) return A;
  return A + "<br><br>" + B;
}
// POST /api/admin/modules/$moduleId/lessons/$lessonId/merge → merge lesson B
// into the lesson immediately above it (same module, previous sort_order).
// Runs atomically in a single non-interactive DB transaction:
//   1. B's content (base/_it/_en) is appended to A's with a <br><br> separator
//      (titles are NOT touched — A's title stays),
//   2. A inherits B's video_url/pdf_url when it has none; durations are summed
//      when both are > 0, otherwise the non-zero one is inherited,
//   3. B is deleted (cascades to any dependencies),
//   4. sort_order of every remaining lesson in the module is renumbered 1..N.
export const Route = createFileRoute("/api/admin/modules/$moduleId/lessons/$lessonId/merge")({ server: { handlers: {
  POST: async ({ params, request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      const bRows = await sql`SELECT id, module_id, sort_order FROM module_lessons WHERE id = ${params.lessonId}`;
      if (!bRows.length) return err("Lesson not found", 404);
      const found = bRows[0];
      if (found.module_id !== params.moduleId) return err("Lesson not found in this module", 404);
      // Lessons in display order (same as the admin GET list).
      const lessons: any[] = await sql`SELECT * FROM module_lessons WHERE module_id = ${found.module_id} ORDER BY sort_order ASC, created_at ASC`;
      const bIdx = lessons.findIndex((l: any) => l.id === found.id);
      if (bIdx < 0) return err("Lesson not found", 404);
      if (bIdx === 0) return err("Cannot merge the first lesson: no lesson above it", 400);
      // IMPORTANT: take B from `lessons`, NOT from `bRows` - `bRows` only selects
      // id/module_id/sort_order, so B content columns would be undefined and the
      // content append would silently no-op.
      const B = lessons[bIdx];
      const A = lessons[bIdx - 1];
      // Compute the merged values in JS (we have all columns via SELECT *).
      const content = appendContent(A.content_text, B.content_text);
      const contentIt = appendContent(A.content_text_it, B.content_text_it);
      const contentEn = appendContent(A.content_text_en, B.content_text_en);
      const videoUrl = A.video_url || B.video_url || "";
      const pdfUrl = A.pdf_url || B.pdf_url || "";
      let duration = A.duration_minutes || 0;
      if (duration > 0 && (B.duration_minutes || 0) > 0) duration = duration + B.duration_minutes;
      else if (duration === 0) duration = B.duration_minutes || 0;
      const stmts: any[] = [];
      // 1. Append B's content to A's (base + localized). Titles untouched.
      stmts.push(sql`UPDATE module_lessons
        SET content_text = ${content},
            content_text_it = ${contentIt},
            content_text_en = ${contentEn},
            video_url = ${videoUrl},
            pdf_url = ${pdfUrl},
            duration_minutes = ${duration},
            updated_at = now()
        WHERE id = ${A.id}`);
      // 2. Delete B (cascades to any leftover dependencies).
      stmts.push(sql`DELETE FROM module_lessons WHERE id = ${B.id}`);
      // 3. Renumber sort_order of the remaining lessons 1..N.
      const remaining = lessons.filter((l: any) => l.id !== B.id);
      remaining.forEach((l: any, i: number) => {
        stmts.push(sql`UPDATE module_lessons SET sort_order = ${i + 1}, updated_at = now() WHERE id = ${l.id}`);
      });
      // Get the raw client (works whether or not the bundled `sql` wrapper
      // exposes the transaction property) and run all statements atomically.
      const client = (sql as any)();
      await client.transaction(stmts);
      return Response.json({ ok: true, targetLessonId: A.id, deletedLessonId: B.id, remainingLessons: remaining.length });
    } catch {
      return err("Unable to merge lesson", 500);
    }
  },
} } });
