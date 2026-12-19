import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";
function guard(request: Request) {
  return request.headers.get("x-api-key") === ADMIN_KEY;
}
function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
function normalizeEmail(v: unknown): string | null {
  const e = String(v ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export const Route = createFileRoute("/api/admin/mailing/contacts")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const rows = await sql`SELECT id, email, name, source, created_at FROM mailing_contacts ORDER BY created_at DESC LIMIT 1000`;
          return Response.json({ contacts: rows });
        } catch {
          return jsonError("Unable to load contacts", 500);
        }
      },
      POST: async ({ request }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const b = await request.json().catch(() => ({}));
          const email = normalizeEmail(b.email);
          if (!email) return jsonError("Valid email is required");
          const name = String(b.name ?? "").trim() || null;
          const rows = await sql`
            INSERT INTO mailing_contacts (email, name, source)
            VALUES (${email}, ${name}, 'manual')
            ON CONFLICT (email) DO UPDATE SET name = COALESCE(EXCLUDED.name, mailing_contacts.name)
            RETURNING id, email, name, source, created_at`;
          return Response.json({ contact: rows[0] }, { status: 201 });
        } catch {
          return jsonError("Unable to save contact", 500);
        }
      },
    },
  },
});
