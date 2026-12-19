/**
 * Deterministic renumbering of numbered module titles after a merge.
 *
 * When a module is merged into the one above and deleted, every remaining
 * module that sat BELOW it shifts up by one position. For those shifted
 * modules only, if the title carries a chapter-like number we rewrite that
 * number to the module's new 1-based position so the sequence stays coherent
 * (no gaps like "Capitolo 1, Capitolo 2, Capitolo 4").
 *
 * Match rules (all case-insensitive), tried in order:
 *   1. "Volume X · Capitolo Y" (also "-", "–", "—", ",") → renumber Y only.
 *   2. "<label> N" where label ∈ Capitolo, Cap., Cap, Chapter, Ch., Ch,
 *      Modulo, Mod., Mod, Module, Sezione, Section, Parte, Part, Unità,
 *      Unita, Unit, Lezione, Lesson, Blocco, Fase, Step → renumber N.
 *   3. Bare leading number with punctuation ("3. Introduzione", "1 — titolo")
 *      → renumber it. A bare digits-only title is renumbered only if it is
 *      1-2 digits (so "2024" is never mistaken for a chapter number).
 *
 * Anything else (words like "Prefazione", "Appendice", years inside text,
 * a lone "Volume X") is left untouched: returns null.
 */
const VOLUME_CHAPTER = /^((?:Vol(?:ume)?\.?\s+\d+\s*[·,.\-–—]\s*)(?:Capitolo|Chapter)\s+)(\d+)(.*)$/i;
const CHAPTER_LABEL =
  /^((?:Capitolo|Cap\.?|Chapter|Ch\.?|Modulo|Mod\.?|Module|Sezione|Section|Parte|Part|Unità|Unita|Unit|Lezione|Lesson|Blocco|Fase|Step)\s+)(\d+)(.*)$/i;
const BARE_NUMBER = /^(\d+)(\s*[.:)\]\-–—·]+.*)?$/;

export function renumberModuleTitle(title: string, newIndex: number): string | null {
  if (!title) return null;
  const t = String(title);
  const idx = String(newIndex);
  let m = VOLUME_CHAPTER.exec(t);
  if (m) return m[1] + idx + (m[3] ?? "");
  m = CHAPTER_LABEL.exec(t);
  if (m) return m[1] + idx + (m[3] ?? "");
  m = BARE_NUMBER.exec(t);
  if (m && (m[2] !== undefined || m[1].length <= 2)) return idx + (m[2] ?? "");
  return null;
}
