import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";

type SettingsMap = Record<string, string>;

export const Route = createFileRoute("/admin/settings")({ component: Settings });

function Settings() {
  const { t } = useLang();
  const k = () => sessionStorage.getItem("elevate_admin_key") || "";
  const [form, setForm] = useState<SettingsMap>({
    cookie_banner_title: "",
    cookie_banner_text: "",
    privacy_consent_title: "",
    privacy_consent_text: "",
    cookie_banner_title_it: "",
    cookie_banner_text_it: "",
    privacy_consent_title_it: "",
    privacy_consent_text_it: "",
    admin_notify_email: "",
  });
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [previewType, setPreviewType] = useState<"cookie" | "privacy" | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings", { headers: { "x-api-key": k() } })
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) {
          setForm((prev) => ({ ...prev, ...d.settings }));
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const r = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "x-api-key": k(), "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    if (r.ok) {
      setMsg(t("admin.settings.saved"));
    } else {
      setMsg(t("admin.settings.fail"));
    }
  }

  function update(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  if (loading) {
    return <p className="text-slate-500">{t("admin.messages.loading")}</p>;
  }

  const msgOk = !msg.includes("Impossibile") && !msg.includes("Could not");

  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">{t("admin.settings.config")}</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-900">{t("admin.settings.title")}</h2>
        </div>
      </div>

      {msg && (
        <p className={`mt-4 rounded-lg p-3 ${msgOk ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
          {msg}
        </p>
      )}

      <form onSubmit={save} className="mt-6 space-y-8">
        {/* Cookie Banner Settings */}
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">{t("admin.settings.cookie")}</h3>
            <button
              type="button"
              onClick={() => setPreviewType(previewType === "cookie" ? null : "cookie")}
              className="rounded-lg border border-amber-300 px-3 py-1.5 text-sm font-semibold text-amber-700 hover:bg-amber-50"
            >
              {previewType === "cookie" ? t("admin.settings.hidePreview") : t("admin.settings.preview")}
            </button>
          </div>
          <div className="mt-4 grid gap-4">
            <label className="block">
              <span className="text-sm font-semibold text-slate-700">{t("admin.settings.cookieTitle")}</span>
              <input
                value={form.cookie_banner_title}
                onChange={(e) => update("cookie_banner_title", e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2"
                placeholder="Cookie Preferences"
              />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-slate-700">{t("admin.settings.cookieText")}</span>
              <textarea
                value={form.cookie_banner_text}
                onChange={(e) => update("cookie_banner_text", e.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border px-3 py-2"
                placeholder="This website uses cookies..."
              />
            </label>
            <div className="rounded-lg bg-amber-50 p-3">
              <label className="block">
                <span className="text-sm font-semibold text-amber-800">{t("admin.settings.cookieTitleIt")}</span>
                <input
                  value={form.cookie_banner_title_it}
                  onChange={(e) => update("cookie_banner_title_it", e.target.value)}
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                  placeholder="Preferenze sui cookie"
                />
              </label>
              <label className="mt-3 block">
                <span className="text-sm font-semibold text-amber-800">{t("admin.settings.cookieTextIt")}</span>
                <textarea
                  value={form.cookie_banner_text_it}
                  onChange={(e) => update("cookie_banner_text_it", e.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                  placeholder="Questo sito utilizza cookie..."
                />
              </label>
            </div>
          </div>

          {/* Cookie preview */}
          {previewType === "cookie" && (
            <div className="mt-4 rounded-xl bg-slate-900 p-4 text-white">
              <p className="text-xs uppercase tracking-wide text-slate-400">{t("admin.settings.livePreview")}</p>
              <p className="mt-1 font-bold">{form.cookie_banner_title || "Cookie Preferences"}</p>
              <p className="mt-1 text-sm text-gray-300">{form.cookie_banner_text || "This website uses cookies..."}</p>
              <div className="mt-3 flex gap-2">
                <span className="rounded border border-white/20 px-3 py-1 text-xs">{t("cookie.essentialOnly")}</span>
                <span className="rounded border border-white/20 px-3 py-1 text-xs">{t("cookie.preferences")}</span>
                <span className="rounded bg-amber-500 px-3 py-1 text-xs font-bold text-slate-900">{t("cookie.acceptAll")}</span>
              </div>
            </div>
          )}
        </div>

        {/* Privacy Consent Settings */}
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">{t("admin.settings.privacy")}</h3>
            <button
              type="button"
              onClick={() => setPreviewType(previewType === "privacy" ? null : "privacy")}
              className="rounded-lg border border-amber-300 px-3 py-1.5 text-sm font-semibold text-amber-700 hover:bg-amber-50"
            >
              {previewType === "privacy" ? t("admin.settings.hidePreview") : t("admin.settings.preview")}
            </button>
          </div>
          <div className="mt-4 grid gap-4">
            <label className="block">
              <span className="text-sm font-semibold text-slate-700">{t("admin.settings.popupTitle")}</span>
              <input
                value={form.privacy_consent_title}
                onChange={(e) => update("privacy_consent_title", e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2"
                placeholder="Privacy & Data Protection"
              />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-slate-700">{t("admin.settings.popupText")}</span>
              <textarea
                value={form.privacy_consent_text}
                onChange={(e) => update("privacy_consent_text", e.target.value)}
                rows={4}
                className="mt-1 w-full rounded-lg border px-3 py-2"
                placeholder="We value your privacy..."
              />
            </label>
            <div className="rounded-lg bg-amber-50 p-3">
              <label className="block">
                <span className="text-sm font-semibold text-amber-800">{t("admin.settings.popupTitleIt")}</span>
                <input
                  value={form.privacy_consent_title_it}
                  onChange={(e) => update("privacy_consent_title_it", e.target.value)}
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                  placeholder="Privacy e protezione dei dati"
                />
              </label>
              <label className="mt-3 block">
                <span className="text-sm font-semibold text-amber-800">{t("admin.settings.popupTextIt")}</span>
                <textarea
                  value={form.privacy_consent_text_it}
                  onChange={(e) => update("privacy_consent_text_it", e.target.value)}
                  rows={4}
                  className="mt-1 w-full rounded-lg border px-3 py-2"
                  placeholder="La tua privacy è importante per noi..."
                />
              </label>
            </div>
          </div>

          {/* Privacy preview */}
          {previewType === "privacy" && (
            <div className="mt-4 rounded-xl border bg-white p-5 shadow-lg">
              <p className="text-xs uppercase tracking-wide text-slate-400">{t("admin.settings.livePreview")}</p>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xl">🛡️</span>
                <p className="font-bold text-slate-900">{form.privacy_consent_title || "Privacy & Data Protection"}</p>
              </div>
              <p className="mt-2 text-sm text-slate-600 whitespace-pre-line">{form.privacy_consent_text || "We value your privacy..."}</p>
              <div className="mt-4 flex gap-3">
                <span className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-900">{t("pc.accept")}</span>
                <span className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700">{t("pc.learnMore")}</span>
              </div>
            </div>
          )}
        </div>

        {/* Email notifications settings */}
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900">{t("admin.settings.notifications")}</h3>
          <label className="mt-4 block">
            <span className="text-sm font-semibold text-slate-700">{t("admin.settings.notifyEmail")}</span>
            <input
              type="email"
              value={form.admin_notify_email}
              onChange={(e) => update("admin_notify_email", e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2"
              placeholder="tages.meini@libero.it"
            />
            <span className="mt-1 block text-xs text-slate-500">{t("admin.settings.notifyEmailHint")}</span>
          </label>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-amber-500 px-6 py-3 font-bold text-slate-900 hover:bg-amber-400 transition-colors"
        >
          {t("admin.settings.save")}
        </button>
      </form>
    </>
  );
}
