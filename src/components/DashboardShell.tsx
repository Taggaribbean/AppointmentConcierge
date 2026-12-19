import { Link } from "@tanstack/react-router";
import { useAuth } from "~/lib/auth";
import { LanguageSwitcher, useLang } from "~/lib/i18n";

export function DashboardShell({ children, title }: { children: React.ReactNode; title: string }) {
  const { user, logout } = useAuth();
  const { t } = useLang();
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <Link to="/" className="text-xl font-bold text-slate-900">
            Elevate<span className="text-amber-500">Hub</span>
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <LanguageSwitcher />
            <span className="hidden text-slate-500 sm:block">{user?.email}</span>
            <button onClick={logout} className="font-semibold text-slate-700 hover:text-amber-600">
              {t("dash.logout")}
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 md:flex-row">
        <aside className="flex gap-2 overflow-auto md:w-56 md:flex-col">
          <Link to="/dashboard/student" className="rounded-xl px-4 py-3 font-semibold text-slate-700 hover:bg-amber-100">
            {t("dash.nav.courses")}
          </Link>
          <Link to="/dashboard/referral" className="rounded-xl px-4 py-3 font-semibold text-slate-700 hover:bg-amber-100">
            {t("dash.nav.referral")}
          </Link>
          <Link to="/transcription/dashboard" className="rounded-xl px-4 py-3 font-semibold text-slate-700 hover:bg-amber-100">
            {t("dash.nav.transcriptions")}
          </Link>
          <Link to="/dashboard/creator" className="rounded-xl px-4 py-3 font-semibold text-slate-700 hover:bg-amber-100">
            {t("dash.nav.creator")}
          </Link>
        </aside>
        <main className="min-w-0 flex-1">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-500">{t("dash.member")}</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">{title}</h1>
          {children}
        </main>
      </div>
    </div>
  );
}
