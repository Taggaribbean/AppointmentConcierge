/**
 * Minimal allowlist HTML sanitizer (pure regex/string based — no DOM, so it
 * works in SSR and on the server). Keeps only safe formatting tags; anything
 * else (script, img, iframe, event handlers, javascript: URLs, ...) is escaped
 * to inert text.
 *
 * Allowed tags: p, br, b, strong, i, em, u, s, h1..h4, ul, ol, li, a[href],
 * span[style], div, img[src=/uploads|https]. Legacy <font> produced by
 * execCommand('fontName'/'fontSize') in browsers without styleWithCSS is
 * normalized into a safe <span style>.
 */

const ALLOWED_TAGS = new Set([
  "p", "br", "b", "strong", "i", "em", "u", "s",
  "h1", "h2", "h3", "h4", "ul", "ol", "li", "a", "span", "div", "img",
]);
const VOID_TAGS = new Set(["br", "img"]);
/** img src must be same-origin (relative/absolute path) or https. */
const SAFE_IMG_SRC = /^\/(?!\/)|^https:\/\//i;

/** HTML <font size="1..7"> → px (matches the classic browser mapping). */
const FONT_SIZE_MAP: Record<string, string> = {
  "1": "10px", "2": "13px", "3": "16px", "4": "18px", "5": "24px", "6": "32px", "7": "48px",
};
/** CSS keyword sizes produced by styleWithCSS + fontSize → px. */
const CSS_SIZE_MAP: Record<string, string> = {
  "x-small": "10px", "small": "13px", "medium": "16px", "large": "18px",
  "x-large": "24px", "xx-large": "32px", "xxx-large": "48px",
};

const SAFE_CSS_PROPS = new Set([
  "font-family", "font-size", "font-weight", "font-style", "line-height",
  "color", "background-color", "text-align", "text-decoration", "text-transform",
  "letter-spacing", "white-space", "margin", "margin-top", "margin-bottom",
  "margin-left", "margin-right", "padding", "padding-top", "padding-bottom",
  "padding-left", "padding-right", "width", "height", "display", "float",
]);

/** hrefs must be http(s), mailto, tel, anchors, or relative paths. */
const SAFE_HREF = /^(https?:|mailto:|tel:|#|\/(?!\/)|\.\.?\/)/i;

/** Escape text but preserve existing valid entities (&amp;, &#39;, &nbsp;, …). */
function escapeHtml(s: string): string {
  return s
    .replace(/&(?!(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Keep only a small allowlist of CSS declarations. Rejects anything that
 *  could smuggle in URLs, expressions, or CSS escapes. */
export function sanitizeStyle(raw: string): string {
  if (!raw) return "";
  if (/url\s*\(|expression|javascript:|@import|-moz-binding|behavior\s*:|[&\\{}]/i.test(raw)) return "";
  const out: string[] = [];
  for (const decl of raw.split(";")) {
    const i = decl.indexOf(":");
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    let val = decl.slice(i + 1).trim();
    if (!SAFE_CSS_PROPS.has(prop) || !val) continue;
    if (/[;&\\{}]/.test(val)) continue;
    if (prop === "font-size") {
      const keyword = val.toLowerCase().replace(/["']/g, "");
      if (CSS_SIZE_MAP[keyword]) val = CSS_SIZE_MAP[keyword];
    }
    out.push(`${prop}: ${val}`);
  }
  return out.join("; ");
}

/** Parse a tag's raw attribute string against a per-tag allowlist. */
function sanitizeAttrs(tagName: string, attrsRaw: string): string {
  const out: string[] = [];
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(attrsRaw)) !== null) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    if (/^on/i.test(name)) continue; // never allow event handlers
    if (tagName === "a") {
      if (name === "href") {
        const v = value.trim();
        if (v && !SAFE_HREF.test(v)) continue; // drop javascript: / data: etc.
        out.push(`href="${escapeHtml(v)}"`);
      } else if (name === "title") {
        out.push(`title="${escapeHtml(value)}"`);
      } else if (name === "target" && /^_(blank|self|parent|top)$/i.test(value)) {
        out.push(`target="${escapeHtml(value)}"`);
      }
    } else if (tagName === "img") {
      if (name === "src") {
        const v = value.trim();
        if (!SAFE_IMG_SRC.test(v)) continue; // only same-origin or https images
        out.push(`src="${escapeHtml(v)}"`);
      } else if (name === "alt" || name === "title") {
        out.push(`${name}="${escapeHtml(value)}"`);
      } else if (name === "width" || name === "height") {
        const v = value.trim();
        if (/^\d+(\.\d+)?$/.test(v)) out.push(`${name}="${v}"`);
        else if (/^\d+(\.\d+)?px$/.test(v)) out.push(`${name}="${v}"`);
      } else if (name === "class" && /^rich-img(\s|$)/.test(value.trim())) {
        out.push(`class="${escapeHtml(value.trim())}"`);
      }
    } else if ((tagName === "span" || tagName === "div") && name === "style") {
      const css = sanitizeStyle(value);
      if (css) out.push(`style="${escapeHtml(css)}"`);
    }
    // every other tag/attr combination is dropped
  }
  return out.length ? " " + out.join(" ") : "";
}

/** Normalize legacy <font face/size/color> into a safe <span style="...">. */
function fontToSpan(attrsRaw: string): string | null {
  const faceRe = /\bface\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
  const sizeRe = /\bsize\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
  const colorRe = /\bcolor\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
  const pick = (re: RegExp): string | null => {
    const m = re.exec(attrsRaw);
    if (!m) return null;
    return (m[1] ?? m[2] ?? m[3] ?? "").trim();
  };
  const face = pick(faceRe);
  const size = pick(sizeRe);
  const color = pick(colorRe);
  if (!face && !size && !color) return null;
  const css: string[] = [];
  if (face) css.push(`font-family: ${face.replace(/["']/g, "")}`);
  if (size) css.push(`font-size: ${FONT_SIZE_MAP[size] ?? size}`);
  if (color && /^#[0-9a-fA-F]{3,8}$/.test(color)) css.push(`color: ${color}`);
  if (!css.length) return null;
  return `<span style="${escapeHtml(css.join("; "))}">`;
}

/**
 * Sanitize a rich-text HTML string. Plain text (no HTML) passes through
 * unchanged (escaped), so legacy plain-text values with \n still render fine —
 * pair with `whitespace-pre-line` on the rendering container to keep breaks.
 */
export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return "";
  const raw = String(input);
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^<>]*?)?)(\/?)>/g;
  let out = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(raw)) !== null) {
    out += escapeHtml(raw.slice(last, m.index));
    const closing = m[1] === "/";
    const name = m[2].toLowerCase();
    const attrsRaw = m[3];
    const selfClosing = m[4] === "/";
    last = m.index + m[0].length;

    if (name === "font") {
      // <font> (opening) produced by execCommand in browsers without
      // styleWithCSS → normalize to a safe <span style>; </font> → </span>.
      if (closing) out += "</span>";
      else out += fontToSpan(attrsRaw) ?? escapeHtml(m[0]);
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) {
      out += escapeHtml(m[0]); // escape whole disallowed tag → inert text
      continue;
    }
    if (closing) {
      out += `</${name}>`;
      continue;
    }
    out += `<${name}${sanitizeAttrs(name, attrsRaw)}>`;
    if (selfClosing && !VOID_TAGS.has(name)) out += `</${name}>`;
  }
  out += escapeHtml(raw.slice(last));
  return out;
}

/** Plain-text preview: strip every tag and decode common entities. The result
 *  is always rendered through React as a text node (auto-escaped), so it can
 *  never execute. */
export function stripHtml(input: string | null | undefined): string {
  if (!input) return "";
  return String(input)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
