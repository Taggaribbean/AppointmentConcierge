/**
 * Course importer — parses .docx / .pdf files into course modules & lessons.
 *
 * Modes:
 *  - docx-structured: mammoth converts the document to HTML; Heading1 → module,
 *    Heading2/Heading3 → lesson, everything else → lesson content. Embedded
 *    images are extracted via mammoth's imageHandler and saved to
 *    public/uploads/imported/<courseId>_<hash>.<ext>.
 *  - docx-flat: documents without heading styles (plain Word files). The
 *    document.xml is inspected directly (paragraph style / bold / font size)
 *    and a tuned heuristic detects chapter markers ("Capitolo N"), sub-heading
 *    lesson titles (bold + larger font) and content. Images are extracted from
 *    the package via its r:embed → media relationship map.
 *  - pdf: best-effort text extraction per page (pdfjs-dist legacy build);
 *    images are NOT embedded (reported in the summary).
 *
 * Imports are append-only: existing modules/lessons of the target course are
 * never modified or deleted. All lesson HTML is sanitized with the shared
 * allowlist sanitizer before it is stored.
 */
import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, stat, writeFile } from "node:fs/promises";
import { basename, extname, isAbsolute, join, resolve } from "node:path";
import JSZip from "jszip";
import mammoth from "mammoth";
import { sql } from "~/db";
import { sanitizeHtml } from "~/lib/sanitize-html";

export const DEFAULT_IMPORT_DIR = "/home/team/shared";

export type LessonDraft = { title: string; contentHtml: string };
export type ModuleDraft = { title: string; lessons: LessonDraft[] };
export type ImportSummary = {
  file: string;
  mode: string;
  modulesCreated: number;
  lessonsCreated: number;
  imagesSaved: number;
  errors: string[];
  modules: { title: string; lessons: string[] }[];
};

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/bmp": "bmp",
  "image/tiff": "tif",
  "image/svg+xml": "svg",
  "image/x-emf": "emf",
  "image/x-wmf": "wmf",
};

async function saveImage(
  courseId: string,
  buf: Buffer,
  mime: string,
  saved: Set<string>,
): Promise<string | null> {
  const ext = (MIME_EXT[mime] ?? (mime || "").split("/")[1] ?? "png").toLowerCase();
  if (!/^[a-z0-9]{2,5}$/.test(ext)) return null;
  const hash = createHash("sha1").update(buf).digest("hex").slice(0, 12);
  const name = `${courseId}_${hash}.${ext}`;
  const dir = join(process.cwd(), "public", "uploads", "imported");
  await mkdir(dir, { recursive: true });
  if (!saved.has(name)) {
    await writeFile(join(dir, name), buf);
    saved.add(name);
  }
  return `/uploads/imported/${name}`;
}

/* ------------------------------------------------------------------ */
/* File listing                                                        */
/* ------------------------------------------------------------------ */

export async function listImportFiles(dir: string): Promise<{ name: string; size: number; path: string }[]> {
  const resolved = isAbsolute(dir) ? dir : resolve(dir);
  const entries = await readdir(resolved, { withFileTypes: true });
  const out: { name: string; size: number; path: string }[] = [];
  for (const e of entries) {
    if (!e.isFile()) continue;
    const lower = e.name.toLowerCase();
    if (lower.endsWith(".docx") || lower.endsWith(".pdf")) {
      const st = await stat(join(resolved, e.name));
      out.push({ name: e.name, size: st.size, path: join(resolved, e.name) });
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

/* ------------------------------------------------------------------ */
/* DOCX — mode detection + structured parsing (mammoth)                */
/* ------------------------------------------------------------------ */

export async function docxHasHeadingStyles(buffer: Buffer): Promise<boolean> {
  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file("word/document.xml")?.async("string");
  if (!docXml) return false;
  const styles = docXml.match(/<w:pStyle w:val="([^"]+)"/g) || [];
  let count = 0;
  for (const s of styles) {
    if (/Heading|Titolo|Titulo|Title/i.test(s)) {
      count += 1;
      if (count >= 2) return true;
    }
  }
  return false;
}

type HtmlBlock = { type: string; html: string; text: string };

function stripTags(s: string): string {
  return s.replace(/<[^>]*>/g, " ");
}

/** Split mammoth's flat HTML into top-level blocks (h1-h4, p, ul, ol, table, img). */
function tokenizeHtml(html: string): HtmlBlock[] {
  const blocks: HtmlBlock[] = [];
  const CONTAINERS = new Set(["ul", "ol", "table"]);
  const HEADINGS = new Set(["h1", "h2", "h3", "h4"]);
  let i = 0;
  const n = html.length;
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt < 0) break;
    const m = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)((?:[^<>]*?))(\/?)>/.exec(html.slice(lt));
    if (!m) break;
    const closing = m[1] === "/";
    const name = m[2].toLowerCase();
    const selfClosing = m[4] === "/";
    const tagEnd = lt + m[0].length;
    if (closing) { i = tagEnd; continue; }
    if (name === "img") {
      blocks.push({ type: "img", html: m[0], text: "" });
      i = tagEnd;
      continue;
    }
    if (HEADINGS.has(name)) {
      const closeIdx = html.indexOf(`</${name}>`, tagEnd);
      const end = closeIdx >= 0 ? closeIdx + name.length + 3 : tagEnd;
      const raw = html.slice(lt, end);
      blocks.push({ type: name, html: raw, text: stripTags(raw).replace(/\s+/g, " ").trim() });
      i = end;
      continue;
    }
    if (name === "p") {
      const closeIdx = html.indexOf("</p>", tagEnd);
      const end = closeIdx >= 0 ? closeIdx + 4 : tagEnd;
      const raw = html.slice(lt, end);
      blocks.push({ type: "p", html: raw, text: stripTags(raw).replace(/\s+/g, " ").trim() });
      i = end;
      continue;
    }
    if (CONTAINERS.has(name)) {
      let depth = 1;
      let j = tagEnd;
      while (j < n && depth > 0) {
        const next = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)[^<>]*?(\/?)>/.exec(html.slice(j));
        if (!next) break;
        const c = next[1] === "/";
        const tn = next[2].toLowerCase();
        if (!c && tn === name && next[3] !== "/") depth += 1;
        else if (c && tn === name) depth -= 1;
        j += next[0].length;
      }
      const raw = html.slice(lt, j);
      blocks.push({ type: name, html: raw, text: stripTags(raw).replace(/\s+/g, " ").trim() });
      i = j;
      continue;
    }
    i = tagEnd;
  }
  return blocks;
}

/** true when the whole lesson is a table-of-contents list of chapters. */
function isTocLesson(title: string, contentText: string): boolean {
  if (title && !/^Capitolo\s+\d+/i.test(title)) return false;
  const t = contentText.trim();
  if (!t || !/^Capitolo\s+\d+/i.test(t)) return false;
  const entries = t.split(/(?=Capitolo\s+\d+)/i).map((s) => s.trim()).filter(Boolean);
  const chapterCount = (t.match(/Capitolo\s+\d+/gi) || []).length;
  return entries.length >= 3 && entries.length === chapterCount;
}

export async function parseDocxStructured(
  buffer: Buffer,
  courseId: string,
  saved: Set<string>,
  errors: string[],
): Promise<ModuleDraft[]> {
  const result = await mammoth.convertToHtml({ buffer }, {
    convertImage: mammoth.images.imgElement(async (image) => {
      const ab = await image.readAsArrayBuffer();
      const src = await saveImage(courseId, Buffer.from(ab), image.contentType || "image/png", saved);
      if (!src) errors.push(`Image skipped: unsupported type ${image.contentType || "unknown"}`);
      return { src: src || "" };
    }),
  });
  for (const msg of result.messages) {
    if (msg.type === "warning") errors.push(`mammoth: ${msg.message}`);
  }
  const blocks = tokenizeHtml(result.value);
  const modules: ModuleDraft[] = [];
  let cur: ModuleDraft | null = null;
  let lesson: LessonDraft | null = null;
  const flushLesson = () => {
    if (lesson) {
      // drop title-only lessons (no content) — pure section headers
      if (!lesson.contentHtml.trim()) {
        const idx = cur!.lessons.indexOf(lesson);
        if (idx >= 0) cur!.lessons.splice(idx, 1);
      }
      lesson = null;
    }
  };
  for (const b of blocks) {
    if (b.type === "h1") {
      flushLesson();
      if (cur) modules.push(cur);
      cur = { title: b.text, lessons: [] };
      lesson = null;
    } else if (b.type === "h2" || b.type === "h3" || b.type === "h4") {
      flushLesson();
      if (!cur) cur = { title: "", lessons: [] };
      lesson = { title: b.text, contentHtml: "" };
      cur.lessons.push(lesson);
    } else {
      if (!cur) cur = { title: "", lessons: [] };
      if (!lesson) {
        lesson = { title: "", contentHtml: "" };
        cur.lessons.push(lesson);
      }
      lesson.contentHtml += (lesson.contentHtml ? "\n" : "") + b.html;
    }
  }
  flushLesson();
  if (cur) modules.push(cur);
  // drop empty/title-less modules and TOC modules ("Cosa Troverai in Questo Corso")
  return modules.filter((m) => {
    if (!m.title.trim() || m.lessons.length === 0) return false;
    if (m.lessons.length === 1 && !m.lessons[0].title && isTocLesson("", stripTags(m.lessons[0].contentHtml))) {
      errors.push(`Skipped TOC module: "${m.title}"`);
      return false;
    }
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* DOCX — flat-text heuristic (no heading styles)                      */
/* ------------------------------------------------------------------ */

type FlatPara = {
  text: string;
  style: string | null;
  bold: boolean;
  maxSz: number;
  rIds: string[];
};

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Plain text of a paragraph (bold markup stripped). */
function plainText(p: FlatPara): string {
  return p.text.replace(/<[^>]*>/g, "");
}

export function extractParagraphs(xml: string): FlatPara[] {
  const out: FlatPara[] = [];
  const pRe = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let m: RegExpExecArray | null;
  while ((m = pRe.exec(xml)) !== null) {
    const inner = m[1];
    // text with bold runs preserved
    let text = "";
    const runRe = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g;
    let rm: RegExpExecArray | null;
    while ((rm = runRe.exec(inner)) !== null) {
      const run = rm[1];
      const runText = (run.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [])
        .map((t) => /<w:t[^>]*>([^<]*)<\/w:t>/.exec(t)![1])
        .join("");
      if (!runText) continue;
      if (/<w:b(\s|\/|>)/.test(run)) text += `<strong>${escapeXml(runText)}</strong>`;
      else text += escapeXml(runText);
    }
    const styleM = /<w:pStyle w:val="([^"]+)"/.exec(inner);
    const bold = /<w:b(\s|\/|>)/.test(inner);
    const sizes = [...inner.matchAll(/<w:sz w:val="(\d+)"/g)].map((x) => Number(x[1]));
    const rIds = [...inner.matchAll(/r:embed="([^"]+)"/g)].map((x) => x[1]);
    out.push({
      text,
      style: styleM ? styleM[1] : null,
      bold,
      maxSz: sizes.length ? Math.max(...sizes) : 0,
      rIds,
    });
  }
  return out;
}

export async function parseDocxFlat(
  buffer: Buffer,
  courseId: string,
  saved: Set<string>,
  errors: string[],
): Promise<ModuleDraft[]> {
  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file("word/document.xml")?.async("string");
  if (!docXml) throw new Error("word/document.xml not found in the .docx package");
  const relsXml = await zip.file("word/_rels/document.xml.rels")?.async("string");
  const rels = new Map<string, string>();
  if (relsXml) {
    for (const rel of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
      rels.set(rel[1], rel[2]);
    }
  }
  const mediaCache = new Map<string, Buffer | null>();
  const mediaFor = async (rId: string): Promise<Buffer | null> => {
    const target = rels.get(rId);
    if (!target) return null;
    const path = "word/" + target.replace(/^\/+/, "");
    if (!mediaCache.has(path)) {
      const f = zip.file(path);
      mediaCache.set(path, f ? Buffer.from(await f.async("nodebuffer")) : null);
    }
    return mediaCache.get(path) ?? null;
  };

  const paras = extractParagraphs(docXml);
  const CHAP_RE = /^Capitolo\s+\d+/i;
  const startedAt = paras.findIndex((p) => CHAP_RE.test(p.text.trim()) && p.maxSz > 0 && p.maxSz <= 24 && p.text.trim().length <= 12);
  if (startedAt < 0) {
    // No chapter markers at all → single-module fallback with everything.
    const module: ModuleDraft = { title: "Contenuto del corso", lessons: [] };
    let lesson: LessonDraft | null = null;
    for (const p of paras) {
      if (!p.text.trim() && p.rIds.length === 0) continue;
      if (!lesson) { lesson = { title: "", contentHtml: "" }; module.lessons.push(lesson); }
      const html = await paraToHtml(p, mediaFor, courseId, saved);
      if (html) lesson.contentHtml += (lesson.contentHtml ? "\n" : "") + html;
    }
    return module.lessons.length ? [module] : [];
  }

  const modules: ModuleDraft[] = [];
  let cur: ModuleDraft | null = null;
  let lesson: LessonDraft | null = null;
  const flushLesson = () => {
    if (lesson) {
      // remove sub-heading lessons that ended up with no content
      if (!lesson.contentHtml.trim()) {
        const idx = cur!.lessons.indexOf(lesson);
        if (idx >= 0) cur!.lessons.splice(idx, 1);
      }
      lesson = null;
    }
  };

  for (let i = startedAt; i < paras.length; i++) {
    const p = paras[i];
    const text = p.text.trim();
    const plain = plainText(p).trim();
    // footer: cover/thanks page of the source booklet
    if (p.maxSz >= 24 && /^THE BEAUTY CIRCLE$/i.test(plain)) break;
    if (/^Grazie per aver completato/i.test(plain) && p.maxSz >= 30) break;

    const isChapterMarker = CHAP_RE.test(plain) && p.maxSz > 0 && p.maxSz <= 24 && plain.length <= 12;
    if (isChapterMarker) {
      flushLesson();
      if (cur) modules.push(cur);
      cur = { title: "", lessons: [] };
      lesson = null;
      // look ahead: chapter title (bold + large font, short) follows the marker
      for (let j = i + 1; j < paras.length; j++) {
        const q = paras[j];
        const qPlain = plainText(q).trim();
        if (!qPlain && q.rIds.length === 0) continue;
        if (q.maxSz >= 26 && qPlain.length <= 90) {
          cur.title = qPlain;
          i = j;
        }
        break;
      }
      const num = (plain.match(/\d+/) || ["1"])[0];
      if (!cur.title) cur.title = `Capitolo ${num}`;
      continue;
    }

    // sub-heading → new lesson (bold + larger font, short standalone line)
    const isSubHeading = p.bold && p.maxSz >= 23 && plain.length > 0 && plain.length <= 80;
    if (isSubHeading) {
      flushLesson();
      if (!cur) cur = { title: "Capitolo 1", lessons: [] };
      lesson = { title: plain, contentHtml: "" };
      cur.lessons.push(lesson);
      continue;
    }

    if (!cur || (!plain && p.rIds.length === 0)) continue;
    if (!lesson) {
      lesson = { title: "", contentHtml: "" };
      cur.lessons.push(lesson);
    }
    const html = await paraToHtml(p, mediaFor, courseId, saved);
    if (html) lesson.contentHtml += (lesson.contentHtml ? "\n" : "") + html;
  }
  flushLesson();
  if (cur) modules.push(cur);
  return modules.filter((m) => m.lessons.length > 0 || m.title.trim().length > 0);
}

async function paraToHtml(
  p: FlatPara,
  mediaFor: (rId: string) => Promise<Buffer | null>,
  courseId: string,
  saved: Set<string>,
): Promise<string> {
  let html = "";
  if (p.text.trim()) {
    const isBullet = p.style ? /elenco|list|bullet|Lista|Elenco/i.test(p.style) : false;
    html = isBullet ? `<p>• ${p.text.trim()}</p>` : `<p>${p.text.trim()}</p>`;
  }
  for (const rId of p.rIds) {
    try {
      const buf = await mediaFor(rId);
      if (!buf) continue;
      const mime = sniffMime(buf);
      const src = await saveImage(courseId, buf, mime, saved);
      if (src) html += `<img class="rich-img" src="${src}" alt="" />`;
    } catch {
      /* skip broken image */
    }
  }
  return html;
}

function sniffMime(buf: Buffer): string {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 6 && buf.slice(0, 6).toString("ascii") === "GIF87a") return "image/gif";
  if (buf.length >= 6 && buf.slice(0, 6).toString("ascii") === "GIF89a") return "image/gif";
  if (buf.length >= 12 && buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) return "image/bmp";
  if (buf.length >= 4 && buf.slice(0, 4).toString("ascii") === "\u00d0\u00cf\u0011\u00e0") return "image/x-emf";
  if (buf.length >= 4 && buf.slice(0, 4).toString("ascii") === "\u00d7\u00a6") return "image/x-wmf";
  return "image/png";
}

/* ------------------------------------------------------------------ */
/* PDF — best-effort text extraction (no images)                       */
/* ------------------------------------------------------------------ */

type PdfLine = { y: number; text: string };

export async function parsePdf(buffer: Buffer, errors: string[]): Promise<ModuleDraft[]> {
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!(globalThis as any).pdfjsWorker) {
    try {
      (globalThis as any).pdfjsWorker = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
    } catch {
      errors.push("PDF worker could not be loaded; text extraction may fail");
    }
  }
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;
  const pages: PdfLine[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const linesMap = new Map<number, string[]>();
    for (const item of tc.items as any[]) {
      if (typeof item.str !== "string" || !item.str.trim()) continue;
      const y = Math.round((item.transform?.[5] ?? 0) * 10) / 10;
      const arr = linesMap.get(y) ?? [];
      arr.push(item.str);
      linesMap.set(y, arr);
    }
    const lines: PdfLine[] = [...linesMap.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([y, parts]) => ({ y, text: parts.join(" ").replace(/\s+/g, " ").trim() }));
    pages.push(lines);
  }
  await doc.destroy();

  const modules: ModuleDraft[] = [];
  let cur: ModuleDraft | null = null;
  let lesson: LessonDraft | null = null;
  const isChapter = (t: string) =>
    /^(Capitolo\s+\d+|CAPITOLO\s+\d+)/i.test(t) ||
    /^\d+[.)]\s+[A-ZÀ-Ü]/.test(t);
  const isSubHeading = (t: string) =>
    t.length <= 70 &&
    /^[A-ZÀ-Ü][A-Za-zÀ-Ü0-9'’\s,.:;—–-]{2,}$/.test(t) &&
    !/[.!?]$/.test(t) &&
    t.split(" ").length <= 10 &&
    !isChapter(t);
  const flushLesson = () => {
    if (lesson) {
      if (lesson.contentHtml.trim()) cur!.lessons.push(lesson);
      lesson = null;
    }
  };
  for (const lines of pages) {
    for (const line of lines) {
      const t = line.text;
      if (!t) continue;
      if (isChapter(t)) {
        flushLesson();
        if (cur) modules.push(cur);
        cur = { title: t.replace(/^Capitolo\s+\d+[:\s-]*/i, "").trim() || t, lessons: [] };
        lesson = null;
        continue;
      }
      if (isSubHeading(t)) {
        flushLesson();
        if (!cur) cur = { title: "Contenuto", lessons: [] };
        lesson = { title: t, contentHtml: "" };
        cur.lessons.push(lesson);
        continue;
      }
      if (!cur) cur = { title: "Contenuto", lessons: [] };
      if (!lesson) {
        lesson = { title: "", contentHtml: "" };
        cur.lessons.push(lesson);
      }
      lesson.contentHtml += (lesson.contentHtml ? "\n" : "") + `<p>${t}</p>`;
    }
  }
  flushLesson();
  if (cur) modules.push(cur);
  return modules.filter((m) => m.lessons.length > 0);
}

/* ------------------------------------------------------------------ */
/* Main entry — parse + append to the live DB                          */
/* ------------------------------------------------------------------ */

export async function importDocument(opts: {
  filePath?: string;
  fileName?: string;
  fileBase64?: string;
  courseId: string;
  modulePrefix?: string;
}): Promise<ImportSummary> {
  if (!opts.courseId) throw new Error("courseId is required");
  let buffer: Buffer;
  let name: string;
  if (opts.fileBase64) {
    buffer = Buffer.from(opts.fileBase64, "base64");
    name = opts.fileName || "upload";
  } else if (opts.filePath) {
    buffer = await readFile(opts.filePath);
    name = basename(opts.filePath);
  } else {
    throw new Error("filePath or an uploaded file is required");
  }
  const ext = extname(name).toLowerCase();
  // trimStart only — a trailing space in the prefix (e.g. "Volume 1 · ") is intentional
  const prefix = (opts.modulePrefix || "").trimStart();
  const errors: string[] = [];
  const saved = new Set<string>();
  let modules: ModuleDraft[] = [];
  let mode = "unknown";

  if (ext === ".docx") {
    if (await docxHasHeadingStyles(buffer)) {
      mode = "docx-structured";
      modules = await parseDocxStructured(buffer, opts.courseId, saved, errors);
    } else {
      mode = "docx-flat";
      modules = await parseDocxFlat(buffer, opts.courseId, saved, errors);
    }
  } else if (ext === ".pdf") {
    mode = "pdf";
    modules = await parsePdf(buffer, errors);
  } else {
    throw new Error(`Unsupported file type: ${ext || "unknown"} (expected .docx or .pdf)`);
  }

  // Sanitize every lesson body through the shared allowlist sanitizer.
  for (const m of modules) {
    for (const l of m.lessons) {
      l.title = l.title.trim();
      l.contentHtml = sanitizeHtml(l.contentHtml);
    }
  }

  // Append-only DB insert: compute sort_order after the existing modules.
  const countRows = await sql`SELECT count(*)::int AS n FROM course_modules WHERE course_id = ${opts.courseId}`;
  let order = (countRows[0]?.n || 0) + 1;
  let modulesCreated = 0;
  let lessonsCreated = 0;
  const created: { title: string; lessons: string[] }[] = [];

  for (const m of modules) {
    const moduleTitle = prefix + (m.title || "Capitolo");
    const modRows = await sql`
      INSERT INTO course_modules (course_id, title, description, title_it, description_it, sort_order)
      VALUES (${opts.courseId}, ${moduleTitle}, '', ${moduleTitle}, '', ${order})
      RETURNING id`;
    const moduleId = modRows[0].id;
    modulesCreated += 1;
    const lessonTitles: string[] = [];
    let lessonOrder = 1;
    for (const l of m.lessons) {
      if (!l.title && !l.contentHtml.trim()) continue;
      await sql`
        INSERT INTO module_lessons (module_id, title, description, video_url, content_text, pdf_url, duration_minutes, sort_order, title_it, description_it, content_text_it)
        VALUES (${moduleId}, ${l.title}, '', '', ${l.contentHtml}, '', 0, ${lessonOrder}, ${l.title}, '', ${l.contentHtml})
        RETURNING id`;
      lessonsCreated += 1;
      lessonTitles.push(l.title || "(senza titolo)");
      lessonOrder += 1;
    }
    created.push({ title: moduleTitle, lessons: lessonTitles });
    order += 1;
  }

  return {
    file: name,
    mode,
    modulesCreated,
    lessonsCreated,
    imagesSaved: saved.size,
    errors,
    modules: created,
  };
}
