import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sanitizeHtml } from "~/lib/sanitize-html";
import { slugify, uniqueSlug } from "~/lib/slugify";
const ADMIN_KEY = "elevate-admin-2026";
const bad=(m:string,s=400)=>Response.json({error:m},{status:s});
export const Route=createFileRoute("/api/admin/courses/$id")({server:{handlers:{
 PUT:async({request,params})=>{if(request.headers.get("x-api-key")!==ADMIN_KEY)return bad("Unauthorized",401);try{const b=await request.json();const pdfUrls = Array.isArray(b.pdf_urls) ? JSON.stringify(b.pdf_urls) : (b.pdf_urls === undefined ? null : JSON.stringify(b.pdf_urls));
 const extraPdfUrls = Array.isArray(b.extra_pdf_urls) ? JSON.stringify(b.extra_pdf_urls) : (b.extra_pdf_urls === undefined ? null : JSON.stringify(b.extra_pdf_urls));
 const pdfUrlsIt = Array.isArray(b.pdf_urls_it) ? JSON.stringify(b.pdf_urls_it) : (b.pdf_urls_it === undefined ? null : JSON.stringify(b.pdf_urls_it));
 // course_images: validate (array of strings, max 3, http(s)/relative URL entries) before persisting.
 let courseImages: string | null = null;
 if (b.course_images !== undefined) {
   if (!Array.isArray(b.course_images)) return bad("course_images must be an array of image URL strings");
   if (b.course_images.length > 3) return bad("course_images can contain at most 3 images");
   const clean: string[] = [];
   for (const img of b.course_images) {
     if (typeof img !== "string") return bad("course_images must be an array of image URL strings");
     const v = img.trim();
     if (!/^(https?:\/\/|\/)/i.test(v)) return bad("course_images entries must be image URLs (https://... or /uploads/...)");
     clean.push(v);
   }
   courseImages = JSON.stringify(clean);
 }
 // Slug: normalise if provided; auto-generate from title when empty; leave unchanged when not sent.
 let slugCol: string | null = null;
 if (b.slug !== undefined) {
   let s = slugify(String(b.slug));
   if (!s && b.title) s = slugify(String(b.title));
   if (s) {
     const taken = async (candidate: string) => (await sql`SELECT id FROM courses WHERE slug=${candidate} AND id::text <> ${params.id}`).length > 0;
     slugCol = await uniqueSlug(s, taken);
   }
 }
 const rows=await sql`UPDATE courses SET slug=COALESCE(${slugCol},slug),title=COALESCE(${b.title},title),subtitle=COALESCE(${b.subtitle},subtitle),description=COALESCE(${b.description === undefined ? null : sanitizeHtml(b.description)},description),category=COALESCE(${b.category},category),price_cents=COALESCE(${b.price_cents === undefined ? null : Number(b.price_cents)},price_cents),is_active=COALESCE(${b.is_active === undefined ? null : Boolean(b.is_active)},is_active),sort_order=COALESCE(${b.sort_order === undefined ? null : Number(b.sort_order)},sort_order),image_url=COALESCE(${b.image_url === undefined ? null : String(b.image_url)},image_url),video_url=COALESCE(${b.video_url === undefined ? null : String(b.video_url)},video_url),pdf_url=COALESCE(${b.pdf_url === undefined ? null : String(b.pdf_url)},pdf_url),pdf_urls=COALESCE(${pdfUrls}::jsonb,pdf_urls),
 title_it=COALESCE(${b.title_it === undefined ? null : String(b.title_it)},title_it),subtitle_it=COALESCE(${b.subtitle_it === undefined ? null : String(b.subtitle_it)},subtitle_it),description_it=COALESCE(${b.description_it === undefined ? null : sanitizeHtml(b.description_it)},description_it),video_url_it=COALESCE(${b.video_url_it === undefined ? null : String(b.video_url_it)},video_url_it),pdf_urls_it=COALESCE(${pdfUrlsIt}::jsonb,pdf_urls_it),title_en=COALESCE(${b.title_en === undefined ? null : String(b.title_en)},title_en),subtitle_en=COALESCE(${b.subtitle_en === undefined ? null : String(b.subtitle_en)},subtitle_en),description_en=COALESCE(${b.description_en === undefined ? null : sanitizeHtml(b.description_en)},description_en),image_url_en=COALESCE(${b.image_url_en === undefined ? null : String(b.image_url_en)},image_url_en),
extra_content_text=COALESCE(${b.extra_content_text === undefined ? null : sanitizeHtml(b.extra_content_text)},extra_content_text),extra_content_text_it=COALESCE(${b.extra_content_text_it === undefined ? null : sanitizeHtml(b.extra_content_text_it)},extra_content_text_it),extra_content_text_en=COALESCE(${b.extra_content_text_en === undefined ? null : sanitizeHtml(b.extra_content_text_en)},extra_content_text_en),extra_pdf_urls=COALESCE(${extraPdfUrls}::jsonb,extra_pdf_urls),course_images=COALESCE(${courseImages}::jsonb,course_images),
 updated_at=now() WHERE id=${params.id} RETURNING *`;if(!rows.length)return bad("Not found",404);return Response.json({course:rows[0]})}catch{return bad("Unable to update course",500)}},
 DELETE:async({request,params})=>{if(request.headers.get("x-api-key")!==ADMIN_KEY)return bad("Unauthorized",401);try{const rows=await sql`UPDATE courses SET is_active=false,updated_at=now() WHERE id=${params.id} RETURNING *`;if(!rows.length)return bad("Not found",404);return Response.json({course:rows[0]})}catch{return bad("Unable to delete course",500)}}
}}});
