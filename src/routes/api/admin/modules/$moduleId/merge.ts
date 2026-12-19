import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { renumberModuleTitle } from "~/lib/module-title";
const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

/**
 * Append B's description to A's with a clean visual separator. Both inputs are
 * already-sanitized HTML stored by the admin APIs (RichTextEditor → sanitizeHtml),
 * and `<br>` is in the sanitizer allowlist, so the concatenation stays safe.
 * Empty sides are handled gracefully (empty + empty → "", empty + B → B).
 */
function appendDesc(a: string, b: string): string {
  const A = (a ?? "").trim();
  const B = (b ?? "").trim();
  if (!A && !B) return "";
  if (!A) return B;
  if (!B) return A;
  return A + "<br><br>" + B;
}

// POST /api/admin/modules/$moduleId/merge → merge this module into the module
// immediately above it (same course, previous sort_order). Runs atomically in a
// single non-interactive DB transaction:
//   1. all lessons of B move into A, appended after A's lessons (sort_order
//      renumbered sequentially), 2. A's descriptions (base/_it/_en) get B's
//      appended with a <br><br> separator, 3. B is deleted,
//   4. sort_order of every remaining module is renumbered 1..N,
//   5. titles matching a numbered chapter pattern are renumbered to the new
//      chapter-sequential number (only for modules that sat below B).
export const Route = createFileRoute("/api/admin/modules/$moduleId/merge")({ server: { handlers: {
  POST: async ({ params, request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      const bRows = await sql`SELECT id, course_id, sort_order FROM course_modules WHERE id = ${params.moduleId}`;
      if (!bRows.length) return err("Module not found", 404);
      const found = bRows[0];

      // Course modules in display order (same as the admin GET list).
      const mods: any[] = await sql`SELECT id, course_id, title, description, description_it, description_en, sort_order, title_it, title_en
        FROM course_modules WHERE course_id = ${found.course_id} ORDER BY sort_order ASC, created_at ASC`;
      const bIdx = mods.findIndex((m: any) => m.id === found.id);
      if (bIdx < 0) return err("Module not found", 404);
      if (bIdx === 0) return err("Cannot merge the first module: no module above it", 400);
      // IMPORTANT: take B from `mods`, NOT from `bRows` - `bRows` only selects
      // id/course_id/sort_order, so B description columns would be undefined and
      // the description append would silently no-op.
      const B = mods[bIdx];
      const A = mods[bIdx - 1];

      const lessons: any[] = await sql`SELECT id FROM module_lessons WHERE module_id = ${B.id} ORDER BY sort_order ASC, created_at ASC`;
      const cnt = await sql`SELECT count(*)::int AS n FROM module_lessons WHERE module_id = ${A.id}`;
      const baseOrder = cnt[0]?.n ?? 0;

      const stmts: any[] = [];
      // 1. Move B's lessons into A, appended after A's existing ones.
      lessons.forEach((l: any, i: number) => {
        stmts.push(sql`UPDATE module_lessons SET module_id = ${A.id}, sort_order = ${baseOrder + i + 1}, updated_at = now() WHERE id = ${l.id}`);
      });
      // 2. Append B's descriptions to A's (base + localized).
      stmts.push(sql`UPDATE course_modules
        SET description = ${appendDesc(A.description, B.description)},
            description_it = ${appendDesc(A.description_it, B.description_it)},
            description_en = ${appendDesc(A.description_en, B.description_en)},
            updated_at = now()
        WHERE id = ${A.id}`);
      // 3. Delete B (cascades to any leftover lessons, none expected).
      stmts.push(sql`DELETE FROM course_modules WHERE id = ${B.id}`);
      // 4+5. Renumber sort_order 1..N and renumber numbered titles of modules
      // that sat below B. Titles are renumbered CHAPTER-SEQUENTIALLY (the new
      // number is the count of numbered modules up to and including this one),
      // not by absolute position - so "Prefazione, Capitolo 1, Capitolo 2,
      // Capitolo 3" merged on "Capitolo 2" yields "Prefazione, Capitolo 1,
      // Capitolo 2" with no gap. Only modules below B (which shift up) change.
      const isNumbered = (t: string | null) => (t ? renumberModuleTitle(t, 1) !== null : false);
      const remaining = mods.filter((m: any) => m.id !== B.id);
      let numberedCount = 0;
      remaining.forEach((m: any, i: number) => {
        const wasBelow = i + 1 > bIdx; // bIdx is B's old 0-based index; modules after it shift down
        const newOrder = i + 1;
        if (isNumbered(m.title) || isNumbered(m.title_it) || isNumbered(m.title_en)) numberedCount++;
        const newNum = numberedCount;
        const newTitle = wasBelow && isNumbered(m.title) ? renumberModuleTitle(m.title, newNum) : null;
        const newTitleIt = wasBelow && isNumbered(m.title_it) ? renumberModuleTitle(m.title_it, newNum) : null;
        const newTitleEn = wasBelow && isNumbered(m.title_en) ? renumberModuleTitle(m.title_en, newNum) : null;
        stmts.push(sql`UPDATE course_modules
          SET sort_order = ${newOrder},
              title = COALESCE(${newTitle}, title),
              title_it = COALESCE(${newTitleIt}, title_it),
              title_en = COALESCE(${newTitleEn}, title_en),
              updated_at = now()
          WHERE id = ${m.id}`);
      });

      // Get the raw client (works whether or not the bundled `sql` wrapper
      // exposes the transaction property) and run all statements atomically.
      const client = (sql as any)();
      await client.transaction(stmts);
      return Response.json({ ok: true, targetModuleId: A.id, deletedModuleId: B.id, movedLessons: lessons.length, remainingModules: remaining.length });
    } catch {
      return err("Unable to merge module", 500);
    }
  },
} } });
