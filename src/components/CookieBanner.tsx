import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";
interface Settings {
  cookie_banner_title: string;
  cookie_banner_text: string;
  cookie_banner_title_it: string;
  cookie_banner_text_it: string;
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
export default function CookieBanner() {
  const { lang, t } = useLang();
  const [visible, setVisible] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefs, setPrefs] = useState({ essential: true, analytics: false, marketing: false });
  const [settings, setSettings] = useState<Settings>({
    cookie_banner_title: "",
    cookie_banner_text: "",
    cookie_banner_title_it: "",
    cookie_banner_text_it: "",
  });
  useEffect(() => {
    // Check if consent already given
    const consent = getCookie("cookie_consent");
    if (!consent && !sessionStorage.getItem("eh_cb_shown")) {
      // Il banner esce solo sulla prima pagina visitata nella sessione corrente
      sessionStorage.setItem("eh_cb_shown", "1");
      // Small delay for slide-up animation
      setTimeout(() => setVisible(true), 300);
    }
    // Fetch configurable settings
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) {
          setSettings((prev) => ({ ...prev, ...d.settings }));
        }
      })
      .catch(() => {});
  }, []);
  function acceptAll() {
    setCookie("cookie_consent", "accepted", 365);
    setCookie("cookie_prefs", JSON.stringify({ essential: true, analytics: true, marketing: true }), 365);
    setVisible(false);
  }
  function essentialOnly() {
    setCookie("cookie_consent", "accepted", 365);
    setCookie("cookie_prefs", JSON.stringify({ essential: true, analytics: false, marketing: false }), 365);
    setVisible(false);
  }
  function savePrefs() {
    setCookie("cookie_consent", "accepted", 365);
    setCookie("cookie_prefs", JSON.stringify(prefs), 365);
    setVisible(false);
    setShowPrefs(false);
  }
  if (!visible) return null;

  const title = lang === "it"
    ? (settings.cookie_banner_title_it || t("cookie.title"))
    : (settings.cookie_banner_title || t("cookie.title"));
  const text = lang === "it"
    ? (settings.cookie_banner_text_it || t("cookie.text"))
    : (settings.cookie_banner_text || t("cookie.text"));

  return (
    <>
      {/* Overlay backdrop when preferences panel is open */}
      {showPrefs && (
        <div
          className="fixed inset-0 z-[60] bg-black/40"
          onClick={() => setShowPrefs(false)}
        />
      )}
      {/* Preferences panel */}
      {showPrefs && (
        <div className="fixed bottom-0 left-0 right-0 z-[70] mx-auto max-w-lg rounded-t-2xl bg-white p-6 shadow-2xl animate-[slideUp_0.3s_ease-out] sm:bottom-6 sm:left-1/2 sm:right-auto sm:w-full sm:-translate-x-1/2 sm:rounded-2xl">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            <button
              onClick={() => setShowPrefs(false)}
              className="text-slate-400 hover:text-slate-600 text-xl leading-none"
            >
              &times;
            </button>
          </div>
          <p className="mt-2 text-sm text-slate-600">{text}</p>
          <div className="mt-5 space-y-4">
            <label className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <span className="font-semibold text-slate-800">{t("cookie.essential")}</span>
                <p className="text-xs text-slate-500">{t("cookie.essentialDesc")}</p>
              </div>
              <input
                type="checkbox"
                checked={prefs.essential}
                disabled
                className="h-5 w-5 rounded accent-amber-500 opacity-60"
              />
            </label>
            <label className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <span className="font-semibold text-slate-800">{t("cookie.analytics")}</span>
                <p className="text-xs text-slate-500">{t("cookie.analyticsDesc")}</p>
              </div>
              <input
                type="checkbox"
                checked={prefs.analytics}
                onChange={(e) => setPrefs({ ...prefs, analytics: e.target.checked })}
                className="h-5 w-5 rounded accent-amber-500"
              />
            </label>
            <label className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <span className="font-semibold text-slate-800">{t("cookie.marketing")}</span>
                <p className="text-xs text-slate-500">{t("cookie.marketingDesc")}</p>
              </div>
              <input
                type="checkbox"
                checked={prefs.marketing}
                onChange={(e) => setPrefs({ ...prefs, marketing: e.target.checked })}
                className="h-5 w-5 rounded accent-amber-500"
              />
            </label>
          </div>
          <div className="mt-5 flex gap-3">
            <button
              onClick={savePrefs}
              className="flex-1 rounded-lg bg-amber-500 px-4 py-2.5 font-bold text-slate-900 hover:bg-amber-400 transition-colors"
            >
              {t("cookie.save")}
            </button>
          </div>
        </div>
      )}
      {/* Main cookie banner */}
      <div className="fixed bottom-0 left-0 right-0 z-50 animate-[slideUp_0.4s_ease-out] p-4 sm:p-6">
        <div className="mx-auto max-w-3xl rounded-2xl bg-slate-900/95 p-6 shadow-2xl backdrop-blur-sm ring-1 ring-white/10 text-white">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1">
              <h3 className="font-bold text-white">{title}</h3>
              <p className="mt-1 text-sm text-gray-300 leading-relaxed">
                {text}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={essentialOnly}
                className="rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                {t("cookie.essentialOnly")}
              </button>
              <button
                onClick={() => setShowPrefs(true)}
                className="rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                {t("cookie.preferences")}
              </button>
              <button
                onClick={acceptAll}
                className="rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-900 hover:bg-amber-400 transition-colors"
              >
                {t("cookie.acceptAll")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
