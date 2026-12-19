import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

/**
 * Server-side branded PDF certificate for Elevate Hub.
 *
 * Owner-confirmed wording (12/08) — Italian:
 *   "Certificato di Frequenza — Si certifica che [Nome] ha completato con
 *    successo il corso [Titolo] presso Elevate Hub. [Data]"
 * English mirrors the same structure:
 *   "Certificate of Attendance — This certifies that [Name] has successfully
 *    completed the course [Title] at Elevate Hub. [Date]"
 *
 * It is an honest certificate of attendance/completion, not a formal
 * qualification: the body states exactly what was completed and where.
 */

// Brand palette (matches the site: slate-900 + amber).
const SLATE_900 = rgb(0.0588, 0.0902, 0.1647); // #0F172A
const SLATE_600 = rgb(0.2941, 0.3451, 0.4235); // #4B5563
const SLATE_400 = rgb(0.5804, 0.6392, 0.7216); // #94A3B8
const AMBER_600 = rgb(0.7686, 0.4706, 0.0549); // #D97706
const AMBER_500 = rgb(0.9608, 0.6196, 0.0431); // #F59E0B
const WHITE = rgb(1, 1, 1);

const PAGE_W = 595.28; // A4 portrait
const PAGE_H = 841.89;

/** Map smart punctuation / non-Latin-1 glyphs to safe WinAnsi equivalents. */
function toWinAnsi(text: string): string {
  return text
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[^\x00-\xFF]/g, (ch) => (ch === "€" ? "EUR" : ""));
}

function centerText(
  page: any,
  text: string,
  font: PDFFont,
  size: number,
  y: number,
  color: any,
  opts: { characterSpacing?: number } = {}
) {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, {
    x: (PAGE_W - width) / 2,
    y,
    size,
    font,
    color,
    ...(opts.characterSpacing ? { characterSpacing: opts.characterSpacing } : {}),
  });
  return width;
}

/** Wrap text to a max width, breaking on spaces. */
function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export type CertificateInput = {
  lang: "it" | "en";
  /** Student's full name (from the account) or a human-friendly fallback. */
  name: string;
  /** Course title in the requested language. */
  courseTitle: string;
  /** Today's date, pre-formatted for the requested language. */
  dateLabel: string;
};

export async function buildCertificatePdf(input: CertificateInput): Promise<Uint8Array> {
  const isIt = input.lang === "it";
  const doc = await PDFDocument.create();
  const page = doc.addPage([PAGE_W, PAGE_H]);

  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const helvBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);

  // ---- Decorative frame (double border: slate outer, amber inner) ----
  page.drawRectangle({ x: 26, y: 26, width: PAGE_W - 52, height: PAGE_H - 52, borderColor: SLATE_900, borderWidth: 2.2 });
  page.drawRectangle({ x: 34, y: 34, width: PAGE_W - 68, height: PAGE_H - 68, borderColor: AMBER_500, borderWidth: 1.2 });
  page.drawRectangle({ x: 40, y: 40, width: PAGE_W - 80, height: PAGE_H - 80, borderColor: AMBER_500, borderWidth: 0.6 });

  // ---- Logo + wordmark ----
  // NOTE: the PNG logo was removed from the PDF — pdf-lib's embedPng is
  // pathologically slow in the Bun runtime (tens of seconds), which would hang
  // the single-threaded server. The wordmark below keeps it fully branded.
  // "Elevate Hub" wordmark, two-tone ("Elevate" slate, "Hub" amber), centered.
  const wordmarkY = PAGE_H - 140;
  const wmElevate = "Elevate ";
  const wmHub = "Hub";
  const wmSize = 30;
  const totalW =
    helvBold.widthOfTextAtSize(wmElevate, wmSize) + helvBold.widthOfTextAtSize(wmHub, wmSize);
  const wmStartX = (PAGE_W - totalW) / 2;
  page.drawText(wmElevate, { x: wmStartX, y: wordmarkY, size: wmSize, font: helvBold, color: SLATE_900 });
  page.drawText(wmHub, {
    x: wmStartX + helvBold.widthOfTextAtSize(wmElevate, wmSize),
    y: wordmarkY,
    size: wmSize,
    font: helvBold,
    color: AMBER_600,
  });

  // Brand tagline
  centerText(page, "LEARN. WORK. EARN.", helv, 11, wordmarkY - 24, SLATE_400, { characterSpacing: 4 });

  // Divider line under the header
  page.drawRectangle({ x: 140, y: wordmarkY - 52, width: PAGE_W - 280, height: 0.8, color: AMBER_500 });

  // ---- Title ----
  const title = isIt ? "Certificato di Frequenza" : "Certificate of Attendance";
  centerText(page, title, helvBold, 32, wordmarkY - 108, SLATE_900, { characterSpacing: 1 });

  // ---- Body ----
  const bodyStartY = wordmarkY - 170;
  const bodyFont = helv;
  const bodySize = 15;
  const bodyColor = SLATE_600;

  centerText(page, toWinAnsi(isIt ? "Si certifica che" : "This certifies that"), bodyFont, bodySize, bodyStartY, bodyColor);

  // Student name — large serif, the visual anchor. Wrapped lines render
  // top→bottom (decreasing y; each baseline is lineH below the previous).
  const name = toWinAnsi(input.name);
  const nameSize = 34;
  const nameMax = PAGE_W - 200;
  const nameLines = wrapText(name, serifBold, nameSize, nameMax);
  const nameLineH = nameSize * 1.25;
  const nameTopBaseline = bodyStartY - 78;
  nameLines.forEach((l, i) => centerText(page, l, serifBold, nameSize, nameTopBaseline - i * nameLineH, SLATE_900));
  const nameBottomBaseline = nameTopBaseline - (nameLines.length - 1) * nameLineH;

  const completedLineY = nameBottomBaseline - 46;
  centerText(page, toWinAnsi(isIt ? "ha completato con successo il corso" : "has successfully completed the course"), bodyFont, bodySize, completedLineY, bodyColor);

  // Course title — bold amber, wrapped if needed.
  const courseTitle = toWinAnsi(input.courseTitle);
  const ctSize = 20;
  const ctMax = PAGE_W - 160;
  const ctLines = wrapText(courseTitle, helvBold, ctSize, ctMax);
  const ctLineH = ctSize * 1.3;
  const ctTopBaseline = completedLineY - 44;
  ctLines.forEach((l, i) => centerText(page, l, helvBold, ctSize, ctTopBaseline - i * ctLineH, AMBER_600));
  const ctBottomBaseline = ctTopBaseline - (ctLines.length - 1) * ctLineH;

  const pressoY = ctBottomBaseline - 44;
  centerText(page, toWinAnsi(isIt ? "presso Elevate Hub." : "at Elevate Hub."), bodyFont, bodySize, pressoY, bodyColor);

  // ---- Date ----
  centerText(page, toWinAnsi(input.dateLabel), helv, 14, pressoY - 52, SLATE_600);

  // ---- Footer ----
  centerText(page, "Elevate Hub - Learn. Work. Earn.", helv, 9, 58, SLATE_400);
  centerText(page, "www.site-phi-six-14.vercel.app", helv, 9, 46, SLATE_400);

  return doc.save();
}
