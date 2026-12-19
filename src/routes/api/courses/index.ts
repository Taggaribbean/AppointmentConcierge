import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
export const Route=createFileRoute("/api/courses/")({server:{handlers:{GET:async()=>{try{const courses=await sql`SELECT id,slug,title,subtitle,description,category,price_cents,image_url,video_url,pdf_url,pdf_urls,gallery_images,title_it,subtitle_it,description_it,video_url_it,pdf_urls_it,title_en,subtitle_en,description_en,image_url_en FROM courses WHERE is_active=true ORDER BY sort_order ASC,created_at DESC`;return Response.json({courses})}catch{return Response.json({courses:[]})}}}}}); 
