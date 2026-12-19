import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

async function authorized(request: Request) { const key = request.headers.get("x-api-key"); if (!key) return false; const rows = await sql()`SELECT value FROM settings WHERE key = 'admin_api_key'`; return rows[0]?.value === key; }
function error(message: string, status = 400) { return Response.json({ error: message }, { status }); }
export const Route = createFileRoute("/api/admin/jobs/$id")({ server: { handlers: {
  PUT: async ({ request, params }) => { try { if (!(await authorized(request))) return error("Unauthorized", 401); const b = await request.json(); const rows = await sql()`UPDATE jobs SET title = COALESCE(${b.title ?? null}, title), company = COALESCE(${b.company ?? null}, company), description = COALESCE(${b.description ?? null}, description), perks = COALESCE(${Array.isArray(b.perks) ? b.perks : null}, perks), referral_url = COALESCE(${b.referral_url ?? null}, referral_url), image_url = COALESCE(${b.image_url ?? null}, image_url), source = COALESCE(${b.source ?? null}, source), is_active = COALESCE(${typeof b.is_active === "boolean" ? b.is_active : null}, is_active), updated_at = now() WHERE id = ${params.id} RETURNING *`; if (!rows[0]) return error("Job not found", 404); return Response.json({ job: rows[0] }); } catch { return error("Unable to update job", 500); } },
  DELETE: async ({ request, params }) => { try { if (!(await authorized(request))) return error("Unauthorized", 401); const rows = await sql()`UPDATE jobs SET is_active = false, updated_at = now() WHERE id = ${params.id} RETURNING *`; if (!rows[0]) return error("Job not found", 404); return Response.json({ job: rows[0] }); } catch { return error("Unable to delete job", 500); } },
} } });
