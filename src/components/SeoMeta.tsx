import { useEffect } from "react";
import { useLang } from "~/lib/i18n";
import { strings } from "~/lib/i18n-strings";

/**
 * Client-side per-page SEO (title, description, Open Graph, Twitter Card,
 * canonical, JSON-LD) for Elevate Hub.
 *
 * The site is bilingual with the language stored in localStorage (NOT in the
 * URL), so the SSR <head> can only carry one static language (Italian, the
 * default). This component re-applies every SEO tag in the ACTIVE language as
 * soon as the page hydrates, and again whenever the visitor switches language.
 * Crawlers that execute JavaScript (Google, Bing, Meta/Facebook crawler) see
 * the fully-localized tags; the static SSR head is the graceful fallback.
 *
 * Usage (in a page component):
 *   <SeoMeta
 *     path="/training"
 *     title={t("meta.training.title")}
 *     description={t("meta.training.description")}
 *     type="website"
 *     jsonLd={orgLd}
 *   />
 */
export const SITE_BASE = "https://site-phi-six-14.vercel.app";
export const DEFAULT_OG_IMAGE = `${SITE_BASE}/images/og-image.png`;

export type SeoMetaProps = {
  /** Path WITHOUT trailing slash, e.g. "/training" or "/courses/corso-x" ("" for home). */
  path: string;
  /** Localized page title (already passed through t()). */
  title: string;
  /** Localized page description (already passed through t()). */
  description: string;
  /** og:type — "website" for marketing pages, "article" for course pages. */
  type?: "website" | "article";
  /** Absolute or site-root-relative image URL for og:image / twitter:image. */
  image?: string;
  /** JSON-LD payload to inject (Organization on home, Course on course pages). */
  jsonLd?: Record<string, unknown> | null;
};

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function removeCanonical() {
  document.head.querySelectorAll('link[rel="canonical"]').forEach((el) => el.remove());
}

function upsertJsonLd(id: string, payload: Record<string, unknown> | null | undefined) {
  document.head.querySelectorAll(`script[data-seo-jsonld="${id}"]`).forEach((el) => el.remove());
  if (!payload) return;
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.setAttribute("data-seo-jsonld", id);
  script.textContent = JSON.stringify(payload);
  document.head.appendChild(script);
}

export function SeoMeta({ path, title, description, type = "website", image, jsonLd }: SeoMetaProps) {
  const { t, lang } = useLang();

  useEffect(() => {
    const url = `${SITE_BASE}${path === "/" ? "" : path}`;
    const img = image ? (image.startsWith("http") ? image : `${SITE_BASE}${image}`) : DEFAULT_OG_IMAGE;

    // Title: register the per-page override so the i18n provider (which rewrites
    // document.title on every language switch) keeps our page-specific title.
    document.documentElement.dataset.pageTitle = title;
    document.title = title;
    upsertMeta("name", "description", description);

    // Open Graph
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:type", type);
    upsertMeta("property", "og:url", url);
    upsertMeta("property", "og:image", img);
    // Twitter Card
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);
    upsertMeta("name", "twitter:image", img);
    // Canonical
    upsertCanonical(url);
    // JSON-LD
    upsertJsonLd("page", jsonLd);

    return () => {
      delete document.documentElement.dataset.pageTitle;
      const generic = strings[lang]?.["meta.title"] ?? strings.en["meta.title"];
      const genericDesc = strings[lang]?.["meta.description"] ?? strings.en["meta.description"];
      document.title = generic;
      upsertMeta("name", "description", genericDesc);
      removeCanonical();
      upsertJsonLd("page", null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, path, title, description, type, image, t]);

  return null;
}
