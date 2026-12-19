import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";

interface Settings {
  privacy_consent_title: string;
  privacy_consent_text: string;
  privacy_consent_title_it: string;
  privacy_consent_text_it: string;
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(?:^|; )" + name.replace(/([.$?*|{}()\[\]\\\/+^])/g, "\\$1") + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

function setCookie(name: string, value: string, days: number) {
  const d = new Date();
  d.setTime(d.getTime() + days * 86400000);
  document.cookie = name + "=" + encodeURIComponent(value) + ";expires=" + d.toUTCString() + ";path=/;SameSite=Lax";
}

export default function PrivacyConsent() {
  const { lang, t } = useLang();
  const [visible, setVisible] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [settings, setSettings] = useState<Settings>({
    privacy_consent_title: "",
    privacy_consent_text: "",
    privacy_consent_title_it: "",
    privacy_consent_text_it: "",
  });

  useEffect(() => {
    const consent = getCookie("privacy_consent");
    if (!consent && !sessionStorage.getItem("eh_pc_shown")) {
      // Il popup esce solo sulla prima pagina visitata nella sessione corrente:
      // sessionStorage sopravvive al cambio pagina ma non alle nuove sessioni/tab.
      sessionStorage.setItem("eh_pc_shown", "1");
      // Delay for smooth entrance
      setTimeout(() => {
        setAnimating(true);
        setVisible(true);
      }, 200);
      // Block body scroll
      document.body.style.overflow = "hidden";
    }
    // Fetch settings
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) {
          setSettings((prev) => ({ ...prev, ...d.settings }));
        }
      })
      .catch(() => {});
  }, []);

  function accept() {
    setCookie("privacy_consent", "accepted", 365);
    setVisible(false);
    setAnimating(false);
    document.body.style.overflow = "";
  }

  if (!visible) return null;

  const title = lang === "it"
    ? (settings.privacy_consent_title_it || t("pc.title"))
    : (settings.privacy_consent_title || t("pc.title"));
  const text = lang === "it"
    ? (settings.privacy_consent_text_it || t("pc.text"))
    : (settings.privacy_consent_text || t("pc.text"));

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center p-4 transition-all duration-300 ${
        animating ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* Dark overlay */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Modal card */}
      <div className="relative z-10 w-full max-w-[600px] rounded-2xl bg-white p-8 shadow-2xl animate-[scaleIn_0.3s_ease-out]">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-slate-900">{title}</h2>
        </div>

        <div className="prose prose-slate max-w-none">
          <p className="text-slate-600 leading-relaxed whitespace-pre-line">{text}</p>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            onClick={accept}
            className="flex-1 rounded-lg bg-amber-500 px-6 py-3 font-bold text-slate-900 shadow transition-all hover:bg-amber-400"
          >
            {t("pc.accept")}
          </button>
          <a
            href="/privacy"
            className="rounded-lg border border-slate-300 px-6 py-3 text-center font-semibold text-slate-700 transition-all hover:bg-slate-50"
          >
            {t("pc.learnMore")}
          </a>
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">
          {t("pc.agree")}
        </p>
      </div>
    </div>
  );
}
