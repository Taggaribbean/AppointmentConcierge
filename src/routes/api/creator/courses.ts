import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sanitizeHtml } from "~/lib/sanitize-html";
import { slugify, uniqueSlug } from "~/lib/slugify";
import { emailOf, userFor, isActiveCreator } from "~/lib/creator-api";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// Creator course CRUD — everything is scoped to owner_user_id = the caller's user id.
// GET  /api/creator/courses?email=…          → the creator's own courses
// POST /api/creator/courses { email, ... }   → create a course owned by the caller
export const Route = createFileRoute("/api/creator/courses")({ server: { handlers: {
  GET: async ({ request }) => {
    try {
      const url = new URL(request.url);
      const user = await userFor(emailOf(url.searchParams.get("email") || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      const courses = await sql`
        SELECT * FROM courses WHERE owner_user_id = ${user.id}
        ORDER BY sort_order ASC, created_at DESC`;
      return Response.json({ courses });
    } catch {
      return err("Impossibile caricare i corsi", 500);
    }
  },
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const user = await userFor(emailOf(b?.email || ""));
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      if (!b.title) return err("Title is required");
      let slug = slugify(String(b.slug || "")) || slugify(String(b.title)) || "";
      const taken = async (s: string) => (await sql`SELECT id FROM courses WHERE slug=${s}`).length > 0;
      slug = await uniqueSlug(slug, taken);
      const rows = await sql`
        INSERT INTO courses (
          slug, title, subtitle, description, category, price_cents, is_active,
          sort_order, image_url, title_it, subtitle_it, description_it,
          title_en, subtitle_en, description_en, owner_user_id, sales_link
        ) VALUES (
          ${slug}, ${String(b.title).trim()}, ${b.subtitle || ""},
          ${sanitizeHtml(b.description) || ""}, ${b.category || "digital_marketing"},
          ${Number(b.price_cents) || 0}, ${b.is_active !== false}, 0,
          ${b.image_url || ""}, ${b.title_it || ""}, ${b.subtitle_it || ""},
          ${sanitizeHtml(b.description_it) || ""}, ${b.title_en || ""},
          ${b.subtitle_en || ""}, ${sanitizeHtml(b.description_en) || ""},
          ${user.id}, ${b.sales_link ? String(b.sales_link) : null}
        ) RETURNING *`;
      return Response.json({ course: rows[0] }, { status: 201 });
    } catch {
      return err("Impossibile creare il corso", 500);
    }
  },
} } });
