import { useLang } from "~/lib/i18n";
import { usePwaInstall } from "~/lib/usePwaInstall";

const DISMISS_KEY = "elevate_install_dismiss_student";

/**
 * Dismissible install banner shown at the top of the student dashboard.
 * - Chrome/Edge/Android: triggers the native install prompt.
 * - iOS Safari (no `beforeinstallprompt`): shows manual "Add to Home Screen"
 *   instructions.
 * - Already installed (standalone) or unsupported browsers: hidden.
 */
export default function PwaInstallCard() {
  const { t } = useLang();
  const { canInstall, installed, isIOS, dismissed, dismiss, install } = usePwaInstall(DISMISS_KEY);

  if (installed || dismissed || (!canInstall && !isIOS)) return null;

  const manual = isIOS;

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-r from-slate-900 to-slate-800 p-5 text-white shadow-lg sm:flex sm:items-center sm:justify-between sm:gap-6">
      <div className="flex items-start gap-4 sm:items-center">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-2xl">
          📲
        </span>
        <div>
          <h2 className="text-lg font-bold text-white">{t("install.app.title")}</h2>
          <p className="mt-0.5 text-sm text-slate-300">{t("install.app.desc")}</p>
          {manual && (
            <p className="mt-1 text-xs text-slate-400">
              {isIOS ? t("install.app.fallback.ios") : t("install.app.fallback.desktop")}
            </p>
          )}
        </div>
      </div>
      <div className="mt-4 flex shrink-0 items-center gap-2 sm:mt-0">
        {!manual && (
          <button
            type="button"
            onClick={() => void install()}
            className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-900 transition-colors hover:bg-amber-400"
          >
            {t("install.app.btn")}
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          className="rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
        >
          {t("install.app.close")}
        </button>
      </div>
    </section>
  );
}
