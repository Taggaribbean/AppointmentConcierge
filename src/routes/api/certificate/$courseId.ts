import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { buildCertificatePdf } from "~/lib/certificate";
import { slugify } from "~/lib/slugify";

/**
 * GET /api/certificate/$courseId?email=…&lang=it|en
 *
 * Streams a branded PDF certificate of attendance when (and only when):
 *   - the caller presents a registered user email (auth: same pattern as the
 *     other dashboard APIs — unknown email → 401), and
 *   - that user has an ACTIVE enrollment in the course (403 otherwise), and
 *   - every lesson of the course is marked complete in lesson_progress (403
 *     otherwise, with progress info so the client can explain why).
 *
 * The certificate wording is the owner-confirmed text (12/08):
 *   IT: "Certificato di Frequenza — Si certifica che [Nome] ha completato con
 *        successo il corso [Titolo] presso Elevate Hub. [Data]"
 *   EN: "Certificate of Attendance — This certifies that [Name] has
 *        successfully completed the course [Title] at Elevate Hub. [Date]"
 */
export const Route = createFileRoute("/api/certificate/$courseId")({ server: { handlers: {
  GET: async ({ request, params }) => {
    try {
      const url = new URL(request.url);
      const email = (url.searchParams.get("email") || "").trim().toLowerCase();
      const lang = url.searchParams.get("lang") === "en" ? "en" : "it";
      const courseId = params.courseId;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return Response.json({ error: "Autenticazione richiesta" }, { status: 401 });
      }
      const users = await sql`SELECT id, name FROM users WHERE email = ${email} LIMIT 1`;
      if (!users.length) return Response.json({ error: "Autenticazione richiesta" }, { status: 401 });
      const user = users[0];

      const enr = await sql`
        SELECT id FROM enrollments
        WHERE email = ${email} AND course_id = ${courseId} AND status = 'active'
        LIMIT 1`;
      if (!enr.length) {
        return Response.json({ error: "Nessuna iscrizione attiva per questo corso" }, { status: 403 });
      }

      const course = await sql`
        SELECT id, title, title_it FROM courses WHERE id = ${courseId} LIMIT 1`;
      if (!course.length) return Response.json({ error: "Corso non trovato" }, { status: 404 });
      const c = course[0];

      const lessons = await sql`
        SELECT ml.id FROM module_lessons ml
        JOIN course_modules cm ON cm.id = ml.module_id
        WHERE cm.course_id = ${courseId}`;
      const total = lessons.length;
      if (!total) return Response.json({ error: "Il corso non ha ancora lezioni" }, { status: 403 });

      const done = await sql`
        SELECT lp.lesson_id FROM lesson_progress lp
        JOIN module_lessons ml ON ml.id = lp.lesson_id
        JOIN course_modules cm ON cm.id = ml.module_id
        WHERE lp.user_id = ${user.id} AND cm.course_id = ${courseId}`;
      const completed = done.length;
      if (completed < total) {
        return Response.json(
          { error: "Completa tutte le lezioni prima di scaricare il certificato", completed, total },
          { status: 403 }
        );
      }

      // Name: real account name when set, else a human-readable fallback from
      // the email local-part ("tages.meini@gmail.com" → "Tages Meini").
      let name = (user.name || "").trim();
      if (!name) {
        name = email
          .split("@")[0]
          .split(/[._-]+/)
          .filter(Boolean)
          .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");
      }

      // Course title in the requested language, mirroring the dashboard's
      // pickField(lang, title, title_it) convention.
      const courseTitle = lang === "it" && c.title_it ? c.title_it : c.title;

      const dateLabel = new Date().toLocaleDateString(
        lang === "it" ? "it-IT" : "en-GB",
        { day: "numeric", month: "long", year: "numeric" }
      );

      const pdf = await buildCertificatePdf({ lang, name, courseTitle, dateLabel });
      const filename = `${lang === "it" ? "Certificato" : "Certificate"}_ElevateHub_${slugify(courseTitle)}.pdf`;
      return new Response(pdf, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Content-Length": String(pdf.length),
          "Cache-Control": "no-store",
        },
      });
    } catch (e) {
      console.error("certificate error:", e);
      return Response.json({ error: "Impossibile generare il certificato" }, { status: 500 });
    }
  },
} } });
