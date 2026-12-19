import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";

function jsonError(message: string, status = 400) { return Response.json({ error: message }, { status }); }

export const Route = createFileRoute("/api/admin/jobs")({
  server: { handlers: {
    GET: async ({ request }) => { try { 
      if (request.headers.get("x-api-key") !== ADMIN_KEY) return jsonError("Unauthorized", 401); 
      const jobs = await sql`SELECT * FROM jobs ORDER BY created_at DESC`; 
      return Response.json({ jobs }); 
    } catch { return jsonError("Unable to load jobs", 500); } },
    POST: async ({ request }) => { try { 
      if (request.headers.get("x-api-key") !== ADMIN_KEY) return jsonError("Unauthorized", 401); 
      const body = await request.json(); 
      const { title, company = "SME Careers", description, perks = [], referral_url, image_url = null, source = "sme.careers", is_active = true } = body; 
      if (!title || !description || !referral_url) return jsonError("Title, description and referral URL are required"); 
      const jobs = await sql`INSERT INTO jobs (title, company, description, perks, referral_url, image_url, source, is_active) VALUES (${title}, ${company}, ${description}, ${Array.isArray(perks) ? perks : []}, ${referral_url}, ${image_url}, ${source}, ${Boolean(is_active)}) RETURNING *`; 
      return Response.json({ job: jobs[0] }, { status: 201 }); 
    } catch (error) { console.error(error); return jsonError("Unable to create job", 500); } },
  } },
});
