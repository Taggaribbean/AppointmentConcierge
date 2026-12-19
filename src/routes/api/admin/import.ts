import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_IMPORT_DIR, importDocument, listImportFiles } from "~/lib/course-import";
const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET  /api/admin/import?path=...  → list .docx/.pdf files in a folder (default /home/team/shared)
// POST /api/admin/import           → { filePath?, courseId, modulePrefix?, fileName?, fileBase64? }
//                                    or multipart form-data (file + courseId + modulePrefix + filePath)
export const Route = createFileRoute("/api/admin/import")({ server: { handlers: {
  GET: async ({ request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    try {
      const url = new URL(request.url);
      const path = url.searchParams.get("path") || DEFAULT_IMPORT_DIR;
      const files = await listImportFiles(path);
      return Response.json({ files, dir: path });
    } catch (e) {
      return err(e instanceof Error ? e.message : "Unable to list directory", 400);
    }
  },
  POST: async ({ request }) => {
    if (!auth(request)) return err("Unauthorized", 401);
    let body: { filePath?: string; fileName?: string; fileBase64?: string; courseId?: string; modulePrefix?: string };
    try {
      const ct = request.headers.get("content-type") || "";
      if (ct.includes("multipart/form-data")) {
        const fd = await request.formData();
        body = {
          filePath: (fd.get("filePath") as string) || undefined,
          courseId: (fd.get("courseId") as string) || undefined,
          modulePrefix: (fd.get("modulePrefix") as string) || undefined,
        };
        const file = fd.get("file");
        if (file instanceof File) {
          body.fileName = file.name;
          body.fileBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
        }
      } else {
        body = await request.json();
      }
      if (!body?.courseId) return err("courseId is required", 400);
      if (!body.filePath && !body.fileBase64) return err("filePath or an uploaded file is required", 400);
      const summary = await importDocument({
        filePath: body.filePath,
        fileName: body.fileName,
        fileBase64: body.fileBase64,
        courseId: body.courseId,
        modulePrefix: body.modulePrefix,
      });
      return Response.json(summary);
    } catch (e) {
      console.error("Import failed", e);
      return err(e instanceof Error ? e.message : "Import failed", 500);
    }
  },
} } });
