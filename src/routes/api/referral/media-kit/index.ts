import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

async function getUserId(request: Request): Promise<string | null> {
  // Same auth as /api/referral/dashboard: Bearer <email>
  const auth = request.headers.get("Authorization");
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const email = auth.slice(7);
  const rows = await sql()`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
  return rows.length ? rows[0].id : null;
}

export const Route = createFileRoute("/api/referral/media-kit/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const userId = await getUserId(request);
          if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
          const rows = await sql`
            SELECT id, filename, original_name, file_type, size_bytes, created_at
            FROM media_kit_files
            ORDER BY created_at ASC
          `;
          return Response.json({
            files: rows.map((r) => ({
              ...r,
              created_at: String(r.created_at),
              size_bytes: Number(r.size_bytes),
            })),
          });
        } catch {
          return Response.json({ error: "Failed to fetch media kit" }, { status: 500 });
        }
      },
    },
  },
});
