// Canonical SEO endpoints (robots.txt / sitemap.xml) shared by BOTH servers:
//  - serve.ts         (Bun dev/preview server on :3000, used by `bun run publish`)
//  - vercel-entry.ts  (Vercel Build Output API function entry, used by go-live.sh)
//
// TanStack's file-based router treats dots in route filenames as path separators
// (robots.txt.ts -> /robots/txt), so these are served explicitly in the fetch
// handlers, BEFORE the TanStack middleware sees the request — Google requires the
// canonical /robots.txt and /sitemap.xml paths.
//
// Keeping the data + query in ONE module (imported by both entries) is what stops
// the sitemap SQL and the host URL from drifting between the two runtimes.

import { sql } from "./db.ts";

// Canonical production host. Keep in sync with the Vercel project alias; every
// URL emitted here (robots Sitemap line + every sitemap <loc>) must be absolute
// on this host so crawlers get a stable canonical target.
export const SITEMAP_BASE = "https://site-phi-six-14.vercel.app";

export const ROBOTS_TXT = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /dashboard
Disallow: /api
Sitemap: ${SITEMAP_BASE}/sitemap.xml
`;

export const SITEMAP_STATIC_PATHS = [
  "",
  "/training",
  "/jobs",
  "/transcription",
  "/creator",
  "/referral",
  "/sales",
  "/sales-ciglia",
  "/opportunita",
  "/pittore",
  "/privacy",
  "/login",
];

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function sitemapResponse(): Promise<Response> {
  const urls: string[] = [...SITEMAP_STATIC_PATHS];
  try {
    const rows = await sql`SELECT slug, id, is_active FROM courses WHERE is_active = true`;
    for (const r of rows) {
      urls.push(`/courses/${r.slug || r.id}`);
    }
  } catch {
    // Deliberate: fail loud rather than serve a sitemap missing half the URLs.
    return new Response("500 Internal Server Error", { status: 500 });
  }
  const items = urls
    .map((p) => {
      const loc = `${SITEMAP_BASE}${p}`;
      return `  <url>\n    <loc>${xmlEscape(loc)}</loc>\n  </url>`;
    })
    .join("\n");
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
