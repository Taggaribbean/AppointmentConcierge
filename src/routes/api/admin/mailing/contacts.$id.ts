import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";

export const Route = createFileRoute("/api/admin/mailing/contacts/$id")({
  server: {
    handlers: {
      DELETE: async ({ request, params }) => {
        try {
          if (request.headers.get("x-api-key") !== ADMIN_KEY)
            return Response.json({ error: "Unauthorized" }, { status: 401 });
          const rows = await sql`DELETE FROM mailing_contacts WHERE id = ${params.id} RETURNING id`;
          if (!rows[0]) return Response.json({ error: "Contact not found" }, { status: 404 });
          return Response.json({ ok: true });
        } catch {
          return Response.json({ error: "Unable to delete contact" }, { status: 500 });
        }
      },
    },
  },
});
