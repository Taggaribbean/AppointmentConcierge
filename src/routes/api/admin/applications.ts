import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

async function authorized(request: Request) {
  const key = request.headers.get("x-api-key");
  if (!key) return false;
  const rows = await sql()`SELECT value FROM settings WHERE key = 'admin_api_key'`;
  return rows[0]?.value === key;
}

export const Route = createFileRoute("/api/admin/applications")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          if (!(await authorized(request))) {
            return Response.json({ error: "Unauthorized" }, { status: 401 });
          }
          const apps = await sql()`
            SELECT ja.id, ja.job_id, j.title AS job_title, j.company AS job_company,
                   ja.applicant_name, ja.applicant_email, ja.applicant_message,
                   ja.resume_url, ja.status, ja.created_at
            FROM job_applications ja
            LEFT JOIN jobs j ON j.id = ja.job_id
            ORDER BY ja.created_at DESC
          `;
          return Response.json({
            applications: apps.map((a) => ({ ...a, created_at: String(a.created_at) })),
          });
        } catch {
          return Response.json({ error: "Failed to load applications" }, { status: 500 });
        }
      },
    },
  },
});
