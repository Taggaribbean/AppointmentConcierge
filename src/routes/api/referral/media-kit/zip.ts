import { createFileRoute } from "@tanstack/react-router";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "~/db";

async function getUserId(request: Request): Promise<string | null> {
  const auth = request.headers.get("Authorization");
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const email = auth.slice(7);
  const rows = await sql()`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
  return rows.length ? rows[0].id : null;
}

export const Route = createFileRoute("/api/referral/media-kit/zip")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const userId = await getUserId(request);
          if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

          const rows = await sql`
            SELECT filename, original_name FROM media_kit_files ORDER BY created_at ASC
          `;
          if (rows.length === 0) return Response.json({ error: "No files yet" }, { status: 404 });

          const zip = new JSZip();
          const dir = join(process.cwd(), "public", "uploads", "media-kit");
          for (const row of rows) {
            const data = await readFile(join(dir, row.filename)).catch(() => null);
            if (data) zip.file(row.original_name, data);
          }
          if (Object.keys(zip.files).length === 0)
            return Response.json({ error: "No files found on disk" }, { status: 404 });

          const buffer = await zip.generateAsync({ type: "nodebuffer" });
          return new Response(new Uint8Array(buffer), {
            status: 200,
            headers: {
              "Content-Type": "application/zip",
              "Content-Disposition": 'attachment; filename="elevate-hub-media-kit.zip"',
              "Content-Length": String(buffer.length),
            },
          });
        } catch {
          return Response.json({ error: "Failed to build media kit archive" }, { status: 500 });
        }
      },
    },
  },
});
