import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";

export const Route = createFileRoute('/admin/')({ component: Dashboard });

function Dashboard() {
  const { t } = useLang();
  const [stats, setStats] = useState<any>(null);
  useEffect(() => {
    fetch('/api/admin/stats', { headers: { 'x-api-key': sessionStorage.getItem('elevate_admin_key') || '' } })
      .then((r) => r.json())
      .then(setStats);
  }, []);
  const cards: [string, string][] = [
    ['jobs', t("admin.stats.jobs")],
    ['courses', t("admin.stats.courses")],
    ['messages', t("admin.nav.messages")],
    ['applications', t("admin.stats.applications")],
  ];
  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">{t("admin.overview")}</p>
      <h2 className="mt-2 text-3xl font-bold text-slate-900">{t("admin.dashboardTitle")}</h2>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([k, l]) => (
          <div className="rounded-2xl bg-white p-6 shadow-sm" key={k}>
            <p className="text-sm text-slate-500">{l}</p>
            <p className="mt-2 text-4xl font-bold text-slate-900">{stats?.[k] ?? '—'}</p>
          </div>
        ))}
      </div>
    </>
  );
}
