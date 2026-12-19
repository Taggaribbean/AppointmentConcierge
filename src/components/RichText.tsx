import { useMemo } from "react";
import { sanitizeHtml } from "~/lib/sanitize-html";

/**
 * Safely render a rich-text (HTML) string coming from the database.
 * The HTML is run through the allowlist sanitizer before being injected, so
 * script tags / event handlers / javascript: URLs can never execute.
 * Plain text without HTML is returned as-is (escaped) — keep the surrounding
 * container styled with `whitespace-pre-line` to preserve legacy \n breaks.
 */
export default function RichText({ html, className }: { html: string; className?: string }) {
  const clean = useMemo(() => sanitizeHtml(html), [html]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: clean }} />;
}
