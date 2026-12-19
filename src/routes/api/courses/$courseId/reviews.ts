import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
const ADMIN_KEY = "elevate-admin-2026";
// GET  /api/courses/$courseId/reviews           -> public, newest first
// POST /api/courses/$courseId/reviews           -> admin only (x-api-key)
// DELETE /api/courses/$courseId/reviews?id=<id> -> admin only (x-api-key)
// $courseId may be the course UUID or its slug.
export const Route = createFileRoute("/api/courses/$courseId/reviews")({ server: { handlers: {
  GET: async ({ params }) => {
    try {
      const reviews = await sql`SELECT id, student_name, rating, text, created_at FROM course_reviews WHERE course_id::text = ${params.courseId} ORDER BY created_at DESC`;
      return Response.json({ reviews });
    } catch {
      return Response.json({ reviews: [] });
    }
  },
  POST: async ({ params, request }) => {
    if (request.headers.get("x-api-key") !== ADMIN_KEY) return Response.json({ error: "Unauthorized" }, { status: 401 });
    try {
      const b = await request.json();
      if (!b.student_name || !b.text) return Response.json({ error: "student_name and text are required" }, { status: 400 });
      const rating = Number(b.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return Response.json({ error: "rating must be an integer between 1 and 5" }, { status: 400 });
      const rows = await sql`INSERT INTO course_reviews (course_id, student_name, rating, text) SELECT id, ${String(b.student_name).slice(0, 200)}, ${rating}, ${String(b.text).slice(0, 2000)} FROM courses WHERE id::text = ${params.courseId} OR slug = ${params.courseId} LIMIT 1 RETURNING id, student_name, rating, text, created_at`;
      if (!rows.length) return Response.json({ error: "Course not found" }, { status: 404 });
      return Response.json({ review: rows[0] }, { status: 201 });
    } catch {
      return Response.json({ error: "Unable to add review" }, { status: 500 });
    }
  },
  DELETE: async ({ params, request }) => {
    if (request.headers.get("x-api-key") !== ADMIN_KEY) return Response.json({ error: "Unauthorized" }, { status: 401 });
    try {
      const url = new URL(request.url);
      const id = url.searchParams.get("id");
      if (!id) return Response.json({ error: "Missing review id" }, { status: 400 });
      const rows = await sql`DELETE FROM course_reviews WHERE id = ${id} AND course_id::text = ${params.courseId} RETURNING id`;
      if (!rows.length) return Response.json({ error: "Not found" }, { status: 404 });
      return Response.json({ ok: true });
    } catch {
      return Response.json({ error: "Unable to delete review" }, { status: 500 });
    }
  },
} } });
