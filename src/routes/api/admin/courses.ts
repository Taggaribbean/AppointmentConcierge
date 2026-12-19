import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sanitizeHtml } from "~/lib/sanitize-html";
import { slugify, uniqueSlug } from "~/lib/slugify";
const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s=400) => Response.json({error:m},{status:s});
export const Route = createFileRoute("/api/admin/courses")({ server: { handlers: {
 GET: async ({request}) => { if (!auth(request)) return err("Unauthorized",401); try { const courses=await sql`SELECT * FROM courses ORDER BY sort_order ASC, created_at DESC`; return Response.json({courses}); } catch { return err("Unable to load courses",500); } },
 POST: async ({request}) => { if (!auth(request)) return err("Unauthorized",401); try { const b=await request.json(); if(!b.title) return err("Title is required"); const pdfUrls = Array.isArray(b.pdf_urls) ? b.pdf_urls : [];
 const pdfUrlsIt = Array.isArray(b.pdf_urls_it) ? b.pdf_urls_it : [];
 let slug = slugify(String(b.slug || "")) || slugify(String(b.title)) || "";
 const taken = async (s: string) => (await sql`SELECT id FROM courses WHERE slug=${s}`).length > 0;
 slug = await uniqueSlug(slug, taken);
 const rows=await sql`INSERT INTO courses (slug,title,subtitle,description,category,price_cents,is_active,sort_order,image_url,video_url,pdf_url,pdf_urls,title_it,subtitle_it,description_it,video_url_it,pdf_urls_it,title_en,subtitle_en,description_en,image_url_en) VALUES (${slug},${b.title},${b.subtitle||""},${sanitizeHtml(b.description)||""},${b.category||"digital_marketing"},${Number(b.price_cents)||0},${b.is_active !== false},${Number(b.sort_order)||0},${b.image_url||""},${b.video_url||""},${b.pdf_url||""},${JSON.stringify(pdfUrls)}::jsonb,${b.title_it||""},${b.subtitle_it||""},${sanitizeHtml(b.description_it)||""},${b.video_url_it||""},${JSON.stringify(pdfUrlsIt)}::jsonb,${b.title_en||""},${b.subtitle_en||""},${sanitizeHtml(b.description_en)||""},${b.image_url_en||""}) RETURNING *`;
 return Response.json({course:rows[0]},{status:201}); } catch { return err("Unable to create course",500); } }
} } });
