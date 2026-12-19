import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

export const Route = createFileRoute("/api/jobs/apply")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const { job_id, name, email, message, resume_url } = body;

          if (!job_id || !name || !email) {
            return Response.json({ error: "job_id, name, and email are required" }, { status: 400 });
          }

          // Verify job exists and is active
          const jobRows = await sql()`SELECT id FROM jobs WHERE id = ${job_id} AND is_active = true`;
          if (!jobRows.length) {
            return Response.json({ error: "Job not found or inactive" }, { status: 404 });
          }

          const result = await sql()`
            INSERT INTO job_applications (job_id, applicant_name, applicant_email, applicant_message, resume_url)
            VALUES (${job_id}, ${name}, ${email}, ${message || null}, ${resume_url || null})
            RETURNING id, status, created_at
          `;

          return Response.json({
            success: true,
            application: {
              id: result[0].id,
              status: result[0].status,
              created_at: String(result[0].created_at),
            },
          }, { status: 201 });
        } catch (error) {
          console.error("Job application error:", error);
          return Response.json({ error: "Failed to submit application" }, { status: 500 });
        }
      },
    },
  },
});
