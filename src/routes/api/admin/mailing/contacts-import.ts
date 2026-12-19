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

export const Route = createFileRoute("/api/admin/mailing/contacts-import")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          if (!guard(request)) return jsonError("Unauthorized", 401);
          const b = await request.json().catch(() => ({}));
          const list = Array.isArray(b.contacts) ? b.contacts : null;
          if (!list) return jsonError("contacts array is required");
          if (list.length > 2000) return jsonError("Max 2000 contacts per import");
          let imported = 0, duplicates = 0, invalid = 0;
          const seen = new Set<string>();
          for (const c of list) {
            const email = normalizeEmail(c?.email);
            if (!email) { invalid++; continue; }
            if (seen.has(email)) { duplicates++; continue; }
            seen.add(email);
            const name = String(c?.name ?? "").trim() || null;
            await sql`
              INSERT INTO mailing_contacts (email, name, source)
              VALUES (${email}, ${name}, 'import')
              ON CONFLICT (email) DO UPDATE SET name = COALESCE(EXCLUDED.name, mailing_contacts.name)`;
            imported++;
          }
          return Response.json({ imported, duplicates, invalid });
        } catch {
          return jsonError("Unable to import contacts", 500);
        }
      },
    },
  },
});
