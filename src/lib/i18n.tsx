import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { strings } from "./i18n-strings";

/**
 * Bilingual i18n for Elevate Hub.
 * - Language persisted in localStorage under `elevate_lang`; default `'it'`.
 * - `t(key, vars?)` looks up the active-language dictionary and falls back to
 *   English (so missing keys never render blank). Supports {placeholder}
 *   interpolation: t("apply.title", { title: job.title }).
 * - `LanguageSwitcher` renders the compact IT | EN segmented pill used in the
 *   shared Navbar and the dashboard shell.
 */

export type Lang = "it" | "en";
const KEY = "elevate_lang";

type I18nContextValue = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLang(): Lang {
  if (typeof window === "undefined") return "it";
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "en" || saved === "it" ? saved : "it";
  } catch {
    return "it";
  }
}

function interp(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang);

  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* storage unavailable — keep in-memory */
    }
  };

  // Keep <html lang> and <title> in sync with the active language.
  // A route can override the generic title by setting `data-page-title` on
  // <html> (used by /creator for its own IT/EN meta title).
  useEffect(() => {
    try {
      document.documentElement.lang = lang;
      document.title =
        document.documentElement.dataset.pageTitle || (strings[lang]["meta.title"] ?? strings.en["meta.title"]);
    } catch {
      /* no-op on SSR */
    }
  }, [lang]);

  const t = (key: string, vars?: Record<string, string | number>): string => {
    const dict = strings[lang];
    const value = dict && dict[key] !== undefined ? dict[key] : strings.en[key] ?? key;
    return interp(value, vars);
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>
  );
}

export function useLang(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useLang must be used inside LanguageProvider");
  return value;
}

/** Compact IT | EN segmented pill (amber highlight on the active language). */
export function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { lang, setLang } = useLang();
  const base =
    "rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide transition-colors";
  const on = "bg-amber-500 text-slate-900";
  const off = dark ? "text-slate-400 hover:text-white" : "text-slate-500 hover:text-slate-900";
  return (
    <div
      className={`flex shrink-0 items-center rounded-full border p-0.5 ${
        dark ? "border-slate-700 bg-slate-800" : "border-gray-200 bg-white"
      }`}
      aria-label="Language switcher"
    >
      <button
        type="button"
        onClick={() => setLang("it")}
        className={`${base} ${lang === "it" ? on : off}`}
        aria-pressed={lang === "it"}
      >
        IT
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        className={`${base} ${lang === "en" ? on : off}`}
        aria-pressed={lang === "en"}
      >
        EN
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Course-field helpers (Italian content with English fallback)       */
/* ------------------------------------------------------------------ */

/**
 * Picks the localized value of a course/module/lesson field.
 * - lang 'it': prefers `it || base` (Italian overrides the base column).
 * - lang 'en': prefers `en || base` — English content when provided, otherwise
 *   the base column (which today holds the Italian/imported content), so pages
 *   never show blank text while translations are still missing.
 * Calls with 3 arguments (base, it) keep working exactly as before.
 */
export function pickField(
  lang: Lang,
  base: string | null | undefined,
  it: string | null | undefined,
  en?: string | null,
): string {
  const b = base ?? "";
  if (lang === "it") return it && it.length ? it : b;
  return en && en.length ? en : b;
}

/**
 * Picks the localized course image URL. For lang 'en' returns the dedicated
 * English image when one is set, otherwise falls back to the base image.
 */
export function pickImage(
  lang: Lang,
  baseUrl: string | null | undefined,
  enUrl?: string | null,
): string {
  const b = baseUrl ?? "";
  if (lang === "en" && enUrl && enUrl.length) return enUrl;
  return b;
}

/** JSONB-aware PDF list picker: pdf_urls_it (when set) or pdf_urls. */
export function pickPdfUrls(
  lang: Lang,
  base: string[] | string | null | undefined,
  it: string[] | string | null | undefined,
): string[] {
  const parse = (v: string[] | string | null | undefined): string[] => {
    if (Array.isArray(v)) return v;
    if (typeof v === "string" && v.trim()) {
      try {
        const p = JSON.parse(v);
        if (Array.isArray(p)) return p;
      } catch {
        /* ignore */
      }
    }
    return [];
  };
  const b = parse(base);
  if (lang === "it") {
    const i = parse(it);
    return i.length ? i : b;
  }
  return b;
}
