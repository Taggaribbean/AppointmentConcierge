import { createFileRoute } from "@tanstack/react-router";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { emailOf, userFor, isActiveCreator } from "~/lib/creator-api";

const MAX_SIZE = 50 * 1024 * 1024;
const TYPES: Record<string, string[]> = {
  image: ["jpg", "jpeg", "png", "gif", "webp", "svg"],
  video: ["mp4", "webm"],
  document: ["pdf"],
};
const MIME_TYPES: Record<string, string[]> = {
  jpg: ["image/jpeg"], jpeg: ["image/jpeg"], png: ["image/png"], gif: ["image/gif"], webp: ["image/webp"], svg: ["image/svg+xml", "image/svg"],
  mp4: ["video/mp4"], webm: ["video/webm"], pdf: ["application/pdf"],
};
const err = (message: string, status = 400) => Response.json({ error: message }, { status });

// POST /api/creator/upload — multipart form: file + email field.
// Same rules as /api/admin/upload but gated on an ACTIVE creator user instead
// of the admin key. Files land in public/uploads (same directory).
export const Route = createFileRoute("/api/creator/upload")({ server: { handlers: {
  POST: async ({ request }) => {
    try {
      const data = await request.formData();
      const email = emailOf(String(data.get("email") || ""));
      const user = await userFor(email);
      if (!user) return err("Autenticazione richiesta", 401);
      if (!(await isActiveCreator(user.id))) return err("Account creator non attivo", 403);
      const entries = [...data.entries()].filter(([, value]) => typeof value !== "string");
      if (entries.length !== 1) return err("A single file is required");
      const file = entries[0]?.[1];
      if (!(file instanceof File)) return err("A valid file is required");
      if (file.size > MAX_SIZE) return err("File is too large (maximum 50MB)", 413);
      const original = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const ext = original.toLowerCase().split(".").pop() || "";
      if (!Object.values(TYPES).some((extensions) => extensions.includes(ext))) return err("File type is not allowed");
      if (!MIME_TYPES[ext]?.includes(file.type || "application/octet-stream")) return err("File type does not match its extension");
      const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${original}`;
      const directory = join(process.cwd(), "public", "uploads");
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, filename), Buffer.from(await file.arrayBuffer()));
      return Response.json({ url: `/uploads/${filename}` });
    } catch {
      return err("Unable to save file", 400);
    }
  },
} } });
