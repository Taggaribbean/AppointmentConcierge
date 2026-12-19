import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";
export const Route = createFileRoute("/admin")({ component: AdminLayout });

const items: [string, string][] = [
  ["/admin", "admin.nav.dashboard"],
  ["/admin/jobs", "admin.nav.jobs"],
  ["/admin/paintings", "admin.nav.paintings"],
  ["/admin/courses", "admin.nav.courses"],
  ["/admin/import", "admin.nav.import"],
  ["/admin/media-kit", "admin.nav.mediaKit"],
  ["/admin/concierge", "admin.nav.concierge"],
  ["/admin/analytics", "admin.nav.analytics"],
  ["/admin/messages", "admin.nav.messages"],
  ["/admin/mailing", "admin.nav.mailing"],
  ["/admin/transcription", "admin.nav.transcription"],
  ["/admin/referrals", "admin.nav.referrals"],
  ["/admin/settings", "admin.nav.settings"],
];

const comingSoonKeys = ["admin.nav.transcription", "admin.nav.referrals"];

function AdminLayout() {
  const { t } = useLang();
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState("");
  const [unread, setUnread] = useState(0);
  const path = useRouterState({ select: (s) => s.location.pathname });

  const loadUnread = async (k: string) => {
    try {
      const r = await fetch("/api/admin/messages", { headers: { "x-api-key": k } });
      if (!r.ok) return;
      const d = await r.json();
      setUnread(typeof d.unread === "number" ? d.unread : 0);
    } catch {
      setUnread(0);
    }
  };

  useEffect(() => {
    const k = sessionStorage.getItem("elevate_admin_key");
    if (k) {
      fetch("/api/admin/stats", { headers: { "x-api-key": k } })
        .then((r) => {
          if (r.ok) {
            setKey(k);
            setAuthed(true);
            loadUnread(k);
          }
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (authed && key) loadUnread(key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, key, path]);

  useEffect(() => {
    const onUnreadChanged = () => {
      if (authed && key) loadUnread(key);
    };
    window.addEventListener("elevate:unread-changed", onUnreadChanged);
    return () => window.removeEventListener("elevate:unread-changed", onUnreadChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, key]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch("/api/admin/stats", { headers: { "x-api-key": key } });
    if (r.ok) {
      sessionStorage.setItem("elevate_admin_key", key);
      setAuthed(true);
      loadUnread(key);
    } else setError(t("admin.invalidKey"));
  };

  if (!authed)
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <form onSubmit={login} className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
          <p className="font-bold text-amber-500">
            Elevate<span className="text-slate-900">Hub</span>
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{t("admin.access")}</h1>
          <input
            autoFocus
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={t("admin.apiKey")}
            className="mt-6 w-full rounded-lg border px-4 py-3"
          />
          <button className="mt-4 w-full rounded-lg bg-amber-500 px-4 py-3 font-bold">{t("admin.signIn")}</button>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        </form>
      </main>
    );

  return (
    <div className="min-h-screen bg-slate-100 lg:flex">
      <aside className="bg-slate-950 text-white lg:min-h-screen lg:w-64">
        <div className="flex items-center justify-between p-5">
          <Link to="/admin" className="text-xl font-bold">
            Elevate<span className="text-amber-400">Hub</span>
          </Link>
          <button
            className="lg:hidden"
            onClick={() => document.getElementById("admin-nav")?.classList.toggle("hidden")}
          >
            ☰
          </button>
        </div>
        <nav id="admin-nav" className="hidden space-y-1 px-3 pb-5 lg:block">
          {items.map(([to, labelKey]) => {
            const label = t(labelKey);
            const isMessages = labelKey === "admin.nav.messages";
            return (
              <Link
                key={to}
                to={to as any}
                className={`flex items-center justify-between rounded-lg px-4 py-3 text-sm font-semibold ${
                  path === to ? "bg-amber-500 text-slate-950" : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                <span>{label}</span>
                {isMessages && unread > 0 && (
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs font-bold ${
                      path === to ? "bg-slate-950 text-amber-400" : "bg-amber-500 text-slate-950"
                    }`}
                  >
                    {unread}
                  </span>
                )}
                {comingSoonKeys.includes(labelKey) && <span className="ml-2 text-xs opacity-60">{t("admin.soon")}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b bg-white px-5 py-4">
          <h1 className="font-bold text-slate-900">{t("admin.title")}</h1>
          <div className="flex items-center gap-4">
            {unread > 0 && (
              <Link
                to="/admin/messages"
                className="rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950"
              >
                {t("admin.newMessages", { n: unread })}
              </Link>
            )}
            <button
              onClick={() => {
                sessionStorage.removeItem("elevate_admin_key");
                setAuthed(false);
              }}
              className="text-sm font-semibold text-slate-600 hover:text-amber-600"
            >
              {t("admin.logout")}
            </button>
          </div>
        </header>
        <div className="p-5 md:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
