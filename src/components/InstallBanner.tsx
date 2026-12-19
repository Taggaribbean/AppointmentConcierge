import { useLang } from "~/lib/i18n";
import { usePwaInstall } from "~/lib/usePwaInstall";

const DISMISS_KEY = "elevate_install_dismiss_transcription";

/**
 * Bottom banner on the transcription page inviting the user to install the
 * PWA. Shown only when the browser fires `beforeinstallprompt` and the app
 * is not already installed; dismissal is persisted in localStorage.
 */
export default function InstallBanner() {
  const { t } = useLang();
  const { canInstall, dismissed, dismiss, install } = usePwaInstall(DISMISS_KEY);

  if (!canInstall || dismissed) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 p-4">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 rounded-2xl border border-amber-500/30 bg-slate-800/95 px-5 py-4 shadow-2xl backdrop-blur sm:flex-row sm:justify-between">
        <div className="flex items-center gap-3">
          <img src="/icons/icon-192.png" alt="" className="h-10 w-10 rounded-xl" />
          <div>
            <p className="font-semibold text-white">{t("install.title")}</p>
            <p className="text-sm text-slate-400">{t("install.desc")}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={() => void install()}
            className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-900 transition-colors hover:bg-amber-400"
          >
            {t("install.btn")}
          </button>
          <button
            onClick={dismiss}
            aria-label={t("install.close")}
            className="rounded-lg border border-slate-600 p-2.5 text-slate-300 transition-colors hover:bg-slate-700"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
