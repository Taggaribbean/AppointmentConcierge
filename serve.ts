// Production server for the built site. The TanStack Start build emits a portable
// fetch handler (dist/server/server.js) plus static client assets (dist/client);
// this wraps them in a Bun server on port 3000 — static files first, SSR for the
// rest. Run `bun run build` before starting. Restart it with `bun run publish`.
//
// Starting a new instance supersedes the old one: it frees the port no matter
// which user owns the current server (provisioning starts it as `engine`; a team
// member's `bun run publish` runs as their own user), so publish never collides
// with an already-running server. Every sandbox user has passwordless sudo, so
// the takeover works across user boundaries.
import handler from "./dist/server/server.js";
import { sql } from "./src/db.ts";
// Canonical SEO endpoints (robots/sitemap) + the canonical host URL live in the
// shared module src/seo-endpoints.ts, imported by BOTH this Bun server and
// vercel-entry.ts, so the two runtimes serve identical robots content, sitemap
// data and absolute URLs.
import { ROBOTS_TXT, SITEMAP_BASE, sitemapResponse } from "./src/seo-endpoints.ts";
// Private per-studio iCal feed (/api/studio/calendar.ics?token=...) — served
// here (and in vercel-entry.ts) before the TanStack router because the router
// maps dotted filenames to slash paths. Token in the query string = auth.
import { calendarIcsResponse } from "./src/lib/calendar-feed.ts";
import { appointmentIcsResponse } from "./src/lib/appointment-ics.ts";


// ---- Course Open Graph (SSR) ---------------------------------------------
// Crawlers (WhatsApp/Telegram/Facebook link previews) don't execute JS, so the
// per-page SeoMeta component (client-side) never reaches them and the course
// route's head is a static generic. For /courses/* we patch the SSR HTML right
// here — same process that already queries courses for the sitemap — with the
// course's own image/title. Unknown slugs fall through unchanged (the route
// still renders its own not-found page), and non-course pages are untouched.
const DEFAULT_OG_IMAGE = `${SITEMAP_BASE}/images/og-image.png`;
const COURSE_PAGE_RE = /^\/courses\/([^/]+)$/;
const GENERIC_COURSE_DESC_IT =
  "Corso online professionale su ElevateHUB: formazione digitale, lezioni video, materiali PDF e certificazione.";
const COURSE_OG_TITLE_SUFFIX = " – Corso Online | ElevateHUB";

function htmlEscapeAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
function stripHtmlTags(s: string): string {
  return s.replace(/<[^>]*>/g, " ");
}
function truncateText(s: string, max: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (!t.length) return "";
  return t.length <= max ? t : `${t.slice(0, max).trimEnd()}…`;
}
/** Replace the content of <meta name/property="key" content="…"/> in the SSR HTML. */
function replaceMetaContent(html: string, attr: string, key: string, value: string): string {
  const re = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*("\\s*/>)`);
  return html.replace(re, `$1${htmlEscapeAttr(value)}$2`);
}
/**
 * Rewrites the SSR head of a course page to carry the course's own Open Graph
 * tags + JSON-LD Course. Returns the input unchanged when the course is missing
 * (keeps the route's own 404/not-found behaviour) or on DB errors.
 */
async function courseSeoHtml(html: string, slugOrId: string): Promise<string> {
  if (!html.includes("</head>")) return html;
  let rows;
  try {
    rows = await sql`SELECT id, slug, title, subtitle, description, price_cents, image_url, image_url_en, title_it, subtitle_it, description_it FROM courses WHERE (id::text = ${slugOrId} OR slug = ${slugOrId}) AND is_active = true`;
  } catch {
    return html;
  }
  const c = rows[0];
  if (!c) return html;
  // Default lang is IT: prefer the _it columns, fall back to the base columns.
  const title = c.title_it && c.title_it.trim() ? c.title_it : c.title || "";
  const subtitle =
    c.subtitle_it && c.subtitle_it.trim() ? c.subtitle_it : c.subtitle || "";
  const descHtml =
    c.description_it && c.description_it.trim() ? c.description_it : c.description || "";
  const metaDesc =
    truncateText(subtitle, 160) ||
    truncateText(stripHtmlTags(descHtml), 160) ||
    GENERIC_COURSE_DESC_IT;
  const slug = c.slug && c.slug.trim() ? c.slug : slugOrId;
  const courseUrl = `${SITEMAP_BASE}/courses/${slug}`;
  const ogTitle = `${title}${COURSE_OG_TITLE_SUFFIX}`;
  const rawImage =
    c.image_url && c.image_url.trim()
      ? c.image_url
      : c.image_url_en && c.image_url_en.trim()
        ? c.image_url_en
        : "";
  const imgAbs = rawImage.startsWith("http")
    ? rawImage
    : rawImage
      ? `${SITEMAP_BASE}${rawImage}`
      : DEFAULT_OG_IMAGE;
  const price =
    typeof c.price_cents === "number" && c.price_cents > 0
      ? (c.price_cents / 100).toFixed(2)
      : null;
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: title,
    description: metaDesc,
    url: courseUrl,
    image: imgAbs,
    provider: { "@type": "Organization", name: "ElevateHUB", url: SITEMAP_BASE },
  };
  if (price) {
    jsonLd.offers = {
      "@type": "Offer",
      price: Number(price),
      priceCurrency: "EUR",
      url: courseUrl,
    };
  }
  let out = html;
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${htmlEscapeAttr(ogTitle)}</title>`);
  out = replaceMetaContent(out, "name", "description", metaDesc);
  out = replaceMetaContent(out, "property", "og:title", ogTitle);
  out = replaceMetaContent(out, "property", "og:description", metaDesc);
  out = replaceMetaContent(out, "property", "og:url", courseUrl);
  out = replaceMetaContent(out, "property", "og:image", imgAbs);
  out = replaceMetaContent(out, "name", "twitter:title", ogTitle);
  out = replaceMetaContent(out, "name", "twitter:description", metaDesc);
  out = replaceMetaContent(out, "name", "twitter:image", imgAbs);
  out = out.replace(
    /<link rel="canonical" href="[^"]*"\/>/,
    `<link rel="canonical" href="${htmlEscapeAttr(courseUrl)}"/>`,
  );
  const ldScript = `<script type="application/ld+json" data-seo-jsonld="ssr-course">${JSON.stringify(jsonLd)}</script>`;
  out = out.replace("</head>", `${ldScript}</head>`);
  return out;
}


// Pinned, NOT read from the environment. The published preview URL
// (<label>.<PUBLIC_SITE_DOMAIN>) is reverse-proxied to 0.0.0.0:3000 inside the
// sandbox, so the default site MUST bind there. Bun auto-loads .env files, so
// honouring process.env.PORT/HOST would let a stray env var or a .env in the site
// dir silently move the site off :3000 (or onto loopback) and break the public URL.
const PORT = 3000;
const HOST = "0.0.0.0";
const CLIENT_DIR = `${import.meta.dir}/dist/client`;
const PUBLIC_DIR = `${import.meta.dir}/public`;

// Free PORT regardless of which user owns the current listener. lsof runs under
// sudo so it can see (and the kill can signal) a process owned by another user;
// the loop waits for the socket to actually release before we bind.
const freePort =
  `for _ in $(seq 1 25); do ` +
  `pids=$(lsof -t -iTCP:${String(PORT)} -sTCP:LISTEN 2>/dev/null || true); ` +
  `if [ -z "$pids" ]; then exit 0; fi; ` +
  `kill $pids 2>/dev/null || true; sleep 0.2; ` +
  `done`;

// Take over the port, re-freeing and retrying if another publish grabbed it in the
// gap between freeing and binding (last publish wins). Bun.serve throws EADDRINUSE
// synchronously, so without this a raced publish would die while the shell already
// reported success.
for (let attempt = 1; ; attempt++) {
  await Bun.$`sudo sh -c ${freePort}`.quiet().nothrow();
  try {
    Bun.serve({
      port: PORT,
      hostname: HOST,
      // Default idleTimeout is 10s — too short for a cold Neon serverless DB
      // connection on the first request after idle (the request was killed at
      // 10s and the public proxy returned 503 "Upstream unavailable", which
      // made client-side pages like /training fail to load their data).
      // 60s absorbs cold starts while still bounding truly stuck requests.
      idleTimeout: 60,
      async fetch(req) {
        const { pathname } = new URL(req.url);
        // Canonical SEO endpoints — must win over the TanStack router (which
        // would otherwise 404 these) and over any stray static file of the same
        // name, so crawlers always get the real robots.txt / sitemap.xml.
        if (pathname === "/robots.txt") {
          return new Response(ROBOTS_TXT, {
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
        if (pathname === "/sitemap.xml") {
          return sitemapResponse();
        }
        if (pathname === "/api/studio/calendar.ics") {
          const ical = await calendarIcsResponse(req);
          if (ical) return ical;
        }
        if (pathname === "/api/studio/appointment.ics") {
          const single = await appointmentIcsResponse(req);
          if (single) return single;
        }
        if (pathname !== "/") {
          const file = Bun.file(CLIENT_DIR + pathname);
          if (await file.exists()) return new Response(file);
          // Runtime uploads (transcription audio, course media) live in
          // public/ and aren't part of the build — serve them directly so
          // files written after publish are still reachable at their public URL.
          const pub = Bun.file(PUBLIC_DIR + pathname);
          if (await pub.exists()) return new Response(pub);
        }
        // Course pages: patch the SSR HTML with the course's own Open Graph meta
        // so crawlers (WhatsApp/Telegram/Facebook link previews) see the course
        // image and title without executing JS. GET-only; unknown slugs return
        // the HTML untouched (the route renders its own not-found page).
        const courseMatch = req.method === "GET" ? pathname.match(COURSE_PAGE_RE) : null;
        if (courseMatch) {
          const res = await (
            handler as { fetch: (r: Request) => Response | Promise<Response> }
          ).fetch(req);
          const ct = res.headers.get("content-type") ?? "";
          if (res.status === 200 && ct.includes("text/html")) {
            const html = await res.text();
            let slugOrId = courseMatch[1];
            try {
              slugOrId = decodeURIComponent(slugOrId);
            } catch {
              /* keep the raw segment */
            }
            const patched = await courseSeoHtml(html, slugOrId);
            if (patched !== html) {
              const headers = new Headers(res.headers);
              headers.delete("content-length");
              headers.delete("transfer-encoding");
              return new Response(patched, {
                status: res.status,
                statusText: res.statusText,
                headers,
              });
            }
          }
          return res;
        }
        return (
          handler as { fetch: (r: Request) => Response | Promise<Response> }
        ).fetch(req);
      },
    });
    break;
  } catch (err) {
    if (attempt >= 10) throw err;
    await Bun.sleep(200);
  }
}

console.log(`team-site serving on http://${HOST}:${String(PORT)}`);

// Best-effort Neon compute warmup. The first DB query after the compute idles
// out pays a cold-start wake (seconds, and the old 10s idleTimeout used to turn
// that into 503s). Firing one trivial query at boot means the first DB-backed
// request right after a publish usually finds the compute already awake.
// Deliberately NOT awaited: the server must bind immediately (publish.sh waits
// on the socket, not on the DB), and a failure here is harmless — traffic warms
// the compute anyway. This only covers boot; the compute still sleeps after
// ~5 min of no queries, so the true first-request-after-idle penalty remains.
(async () => {
  try {
    await sql`SELECT 1`;
  } catch {
    /* best-effort warmup; ignore failures */
  }
})();
