import { useEffect, useRef, useState } from "react";

/**
 * Dependency-free WYSIWYG rich-text editor (contentEditable + execCommand).
 *
 * SSR-safe: renders a plain <textarea> until mounted, then swaps in the
 * contentEditable editor so hydration never sees mismatched markup.
 *
 * Toolbar: bold, italic, underline, strikethrough, H1, H2, paragraph, bullet
 * list, ordered list, link (prompt for URL), remove formatting, font family
 * and font size selects.
 *
 * The HTML string (innerHTML) is emitted via onChange on every input.
 */

const FONT_FAMILIES = ["Arial", "Georgia", "Times New Roman", "Courier New", "Verdana", "Trebuchet MS"];

/** px labels align with the classic HTML font-size table (1-7), so the value
 *  saved is exactly what the sanitizer maps back on the public site. */
const FONT_SIZES: { label: string; htmlSize: string }[] = [
  { label: "10px", htmlSize: "1" },
  { label: "13px", htmlSize: "2" },
  { label: "16px", htmlSize: "3" },
  { label: "18px", htmlSize: "4" },
  { label: "24px", htmlSize: "5" },
  { label: "32px", htmlSize: "6" },
];

const TOOLBAR_BTN =
  "flex h-7 min-w-7 items-center justify-center rounded border border-slate-200 bg-white px-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:border-slate-300";
const TOOLBAR_SELECT =
  "h-7 rounded border border-slate-200 bg-white px-1 text-xs text-slate-700 hover:border-slate-300";

const hasVisibleText = (html: string) =>
  html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim().length > 0;

/** Old plain-text values contain \n — show them as real line breaks in the editor. */
const toEditableHtml = (html: string) => (html || "").replace(/\r\n/g, "\n").replace(/\n/g, "<br>");

export default function RichTextEditor({
  value,
  onChange,
  placeholder,
  minHeight = "140px",
  className = "",
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  const [fontSel, setFontSel] = useState("");
  const [sizeSel, setSizeSel] = useState("");

  onChangeRef.current = onChange;

  useEffect(() => setMounted(true), []);

  // Keep the editor in sync with external value changes (edit a different
  // lesson / course, reset form, ...) without clobbering the caret mid-typing.
  useEffect(() => {
    if (!mounted || !ref.current) return;
    const target = toEditableHtml(value);
    if (ref.current.innerHTML !== target) {
      ref.current.innerHTML = target;
    }
  }, [value, mounted]);

  const emit = () => {
    if (!ref.current) return;
    onChangeRef.current(ref.current.innerHTML);
  };

  const exec = (cmd: string, val?: string) => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    // Font family/size with a collapsed caret would only affect newly typed
    // text (looks like "nothing happened"). Like a word processor, expand the
    // selection to the current block so the chosen font/size visibly applies
    // to the paragraph the caret is in.
    if (cmd === "fontName" || cmd === "fontSize") {
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && sel.anchorNode && el.contains(sel.anchorNode)) {
        const node = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : (sel.anchorNode as Element);
        const block = node?.closest?.("p,div,li,h1,h2,h3,h4");
        if (block) {
          const r = document.createRange();
          r.selectNodeContents(block);
          sel.removeAllRanges();
          sel.addRange(r);
        }
      }
    }
    try {
      document.execCommand("styleWithCSS", false, "true");
    } catch {
      /* Firefox ignores styleWithCSS — falls back to <font> tags, which the
         sanitizer normalizes to safe <span style> on render. */
    }
    document.execCommand(cmd, false, val);
    emit();
  };

  const insertLink = () => {
    const url = window.prompt("Link URL (https://...)", "https://");
    if (url === null) return;
    exec("createLink", url.trim() || "https://");
  };

  const onToolbarMouseDown = (e: React.MouseEvent) => e.preventDefault();

  if (!mounted) {
    return (
      <div className={className}>
        <textarea
          className="w-full rounded-lg border px-3 py-2 text-sm"
          style={{ minHeight }}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    );
  }

  return (
    <div className={`overflow-hidden rounded-lg border border-slate-300 bg-white ${className}`}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
        <button type="button" title="Bold (Ctrl+B)" onMouseDown={onToolbarMouseDown} onClick={() => exec("bold")} className={`${TOOLBAR_BTN} font-black`}>B</button>
        <button type="button" title="Italic (Ctrl+I)" onMouseDown={onToolbarMouseDown} onClick={() => exec("italic")} className={`${TOOLBAR_BTN} italic`}>I</button>
        <button type="button" title="Underline (Ctrl+U)" onMouseDown={onToolbarMouseDown} onClick={() => exec("underline")} className={`${TOOLBAR_BTN} underline`}>U</button>
        <button type="button" title="Strikethrough" onMouseDown={onToolbarMouseDown} onClick={() => exec("strikeThrough")} className={`${TOOLBAR_BTN} line-through`}>S</button>
        <span className="mx-1 h-5 w-px bg-slate-300" />
        <button type="button" title="Heading 1" onMouseDown={onToolbarMouseDown} onClick={() => exec("formatBlock", "h1")} className={TOOLBAR_BTN}>H1</button>
        <button type="button" title="Heading 2" onMouseDown={onToolbarMouseDown} onClick={() => exec("formatBlock", "h2")} className={TOOLBAR_BTN}>H2</button>
        <button type="button" title="Paragraph" onMouseDown={onToolbarMouseDown} onClick={() => exec("formatBlock", "p")} className={TOOLBAR_BTN}>¶</button>
        <span className="mx-1 h-5 w-px bg-slate-300" />
        <button type="button" title="Bullet list" onMouseDown={onToolbarMouseDown} onClick={() => exec("insertUnorderedList")} className={TOOLBAR_BTN}>•≡</button>
        <button type="button" title="Numbered list" onMouseDown={onToolbarMouseDown} onClick={() => exec("insertOrderedList")} className={TOOLBAR_BTN}>1≡</button>
        <span className="mx-1 h-5 w-px bg-slate-300" />
        <button type="button" title="Insert link" onMouseDown={onToolbarMouseDown} onClick={insertLink} className={TOOLBAR_BTN}>🔗</button>
        <button type="button" title="Remove formatting" onMouseDown={onToolbarMouseDown} onClick={() => exec("removeFormat")} className={TOOLBAR_BTN}>⌫</button>
        <span className="mx-1 h-5 w-px bg-slate-300" />
        <select
          title="Font family"
          value={fontSel}
          onMouseDown={onToolbarMouseDown}
          onChange={(e) => {
            const v = e.target.value;
            setFontSel(v);
            if (v) exec("fontName", v);
            setTimeout(() => setFontSel(""), 0);
          }}
          className={TOOLBAR_SELECT}
        >
          <option value="">Font</option>
          {FONT_FAMILIES.map((f) => (
            <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
          ))}
        </select>
        <select
          title="Font size"
          value={sizeSel}
          onMouseDown={onToolbarMouseDown}
          onChange={(e) => {
            const v = e.target.value;
            setSizeSel(v);
            if (v) exec("fontSize", v);
            setTimeout(() => setSizeSel(""), 0);
          }}
          className={TOOLBAR_SELECT}
        >
          <option value="">Size</option>
          {FONT_SIZES.map((s) => (
            <option key={s.label} value={s.htmlSize} style={{ fontSize: s.label }}>{s.label}</option>
          ))}
        </select>
      </div>
      {/* Editable area */}
      <div className="relative">
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          onInput={emit}
          onBlur={emit}
          className="rte-content min-h-[60px] w-full overflow-y-auto px-3 py-2 text-sm leading-relaxed text-slate-800 focus:outline-none"
          style={{ minHeight }}
          data-placeholder={placeholder || ""}
        />
        {placeholder && !hasVisibleText(value) && (
          <div className="pointer-events-none absolute inset-0 px-3 py-2 text-sm text-slate-400">{placeholder}</div>
        )}
      </div>
    </div>
  );
}
