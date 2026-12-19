import { createFileRoute } from "@tanstack/react-router";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";
const MAX_SIZE = 50 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
};
const err = (message: string, status = 400) => Response.json({ error: message }, { status });
const auth = (request: Request) => request.headers.get("x-api-key") === ADMIN_KEY;

export const Route = createFileRoute("/api/admin/media-kit")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!auth(request)) return err("Unauthorized", 401);
        try {
          const rows = await sql`
            SELECT id, filename, original_name, file_type, size_bytes, created_at
            FROM media_kit_files
            ORDER BY created_at DESC
          `;
          return Response.json({
            files: rows.map((r) => ({
              ...r,
              created_at: String(r.created_at),
              size_bytes: Number(r.size_bytes),
            })),
          });
        } catch (error) {
          console.error("Media kit list failed", error);
          return err(error instanceof Error ? error.message : "Unable to load media kit files", 500);
        }
      },
      POST: async ({ request }) => {
        if (!auth(request)) return err("Unauthorized", 401);
        try {
          const data = await request.formData();
          const entries = [...data.entries()].filter(([, value]) => typeof value !== "string");
          if (entries.length === 0) return err("At least one file is required");
          const files = entries.map(([, value]) => value as File);

          const dir = join(process.cwd(), "public", "uploads", "media-kit");
          await mkdir(dir, { recursive: true });

          const saved: { id: string; filename: string; original_name: string; file_type: string; size_bytes: number }[] = [];
          for (const file of files) {
            if (!(file instanceof File)) continue;
            if (file.size > MAX_SIZE) return err("File is too large (maximum 50MB)", 413);
            const original = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
            const ext = original.toLowerCase().split(".").pop() || "";
            if (!ALLOWED[ext]) return err(`File type "${ext}" is not allowed — only PDF and PNG`);
            if (file.type && file.type !== ALLOWED[ext]) return err("File type does not match its extension");
            const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${original}`;
            await writeFile(join(dir, filename), Buffer.from(await file.arrayBuffer()));
            const rows = await sql`
              INSERT INTO media_kit_files (filename, original_name, file_type, size_bytes)
              VALUES (${filename}, ${original}, ${ext}, ${file.size})
              RETURNING id, filename, original_name, file_type, size_bytes
            `;
            saved.push({ ...rows[0], size_bytes: Number(rows[0].size_bytes) });
          }
          return Response.json({ files: saved }, { status: 201 });
        } catch (error) {
          console.error("Media kit upload failed", error);
          return err(error instanceof Error ? error.message : "Unable to save files", 400);
        }
      },
      DELETE: async ({ request }) => {
        if (!auth(request)) return err("Unauthorized", 401);
        try {
          const body = (await request.json().catch(() => ({}))) as { id?: string };
          if (!body.id) return err("File id is required");
          const rows = await sql`SELECT filename FROM media_kit_files WHERE id = ${body.id}`;
          if (rows.length === 0) return err("File not found", 404);
          await sql`DELETE FROM media_kit_files WHERE id = ${body.id}`;
          const path = join(process.cwd(), "public", "uploads", "media-kit", rows[0].filename);
          await unlink(path).catch(() => {});
          return Response.json({ ok: true });
        } catch (error) {
          console.error("Media kit delete failed", error);
          return err(error instanceof Error ? error.message : "Unable to delete file", 500);
        }
      },
    },
  },
});
