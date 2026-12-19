import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";

export const Route = createFileRoute("/admin/analytics")({ component: AdminAnalytics });

type Counts = {
  visits_today: number;
  visits_7d: number;
  visits_30d: number;
  uniq_today: number;
  uniq_7d: number;
  uniq_30d: number;
};
type Row = { path?: string; referrer?: string; n: number };
type HourBucket = { hour: string; n: number };
type RecentEvent = { id: number; visitor_id: string; path: string; referrer: string; created_at: string };
type AnalyticsData = {
  counts: Counts | null;
  topPages: Row[];
  topReferrers: Row[];
  hourly: HourBucket[];
  recent: RecentEvent[];
};

const EMPTY: AnalyticsData = { counts: null, topPages: [], topReferrers: [], hourly: [], recent: [] };

function shortRef(ref: string, max = 34): string {
  if (!ref) return "—";
  try {
    const u = new URL(ref);
    const host = u.hostname.replace(/^www\./, "");
    const rest = u.pathname === "/" ? "" : u.pathname;
    const s = host + rest;
    return s.length > max ? s.slice(0, max - 1) + "…" : s;
  } catch {
    return ref.length > max ? ref.slice(0, max - 1) + "…" : ref;
  }
}

function fmtHour(hourIso: string, lang: string): string {
  try {
    return new Date(hourIso).toLocaleTimeString(lang === "it" ? "it-IT" : "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return hourIso.slice(11, 16);
  }
}

function fmtDate(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleString(lang === "it" ? "it-IT" : "en-GB", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function AdminAnalytics() {
  const { t, lang } = useLang();
  const [data, setData] = useState<AnalyticsData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/admin/analytics", {
        headers: { "x-api-key": sessionStorage.getItem("elevate_admin_key") || "" },
      });
      if (!r.ok) throw new Error("Unable to load analytics");
      const d = await r.json();
      setData({ ...EMPTY, ...d });
      setError("");
    } catch (e: any) {
      setError(e.message || "Unable to load analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = data.counts;
  const total = (counts?.visits_30d ?? 0) + data.hourly.length;
  const maxHour = Math.max(1, ...data.hourly.map((h) => h.n));
  const hasData = (counts?.visits_30d ?? 0) > 0 || data.topPages.length > 0;

  const statCards: { label: string; value: number | null; accent?: boolean }[] = [
    { label: `${t("admin.analytics.visits")} · ${t("admin.analytics.today")}`, value: counts?.visits_today ?? null },
    { label: `${t("admin.analytics.visits")} · ${t("admin.analytics.last7")}`, value: counts?.visits_7d ?? null },
    { label: `${t("admin.analytics.visits")} · ${t("admin.analytics.last30")}`, value: counts?.visits_30d ?? null, accent: true },
    { label: `${t("admin.analytics.uniqueVisitors")} · ${t("admin.analytics.today")}`, value: counts?.uniq_today ?? null },
    { label: `${t("admin.analytics.uniqueVisitors")} · ${t("admin.analytics.last7")}`, value: counts?.uniq_7d ?? null },
    { label: `${t("admin.analytics.uniqueVisitors")} · ${t("admin.analytics.last30")}`, value: counts?.uniq_30d ?? null, accent: true },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">{t("admin.analytics.title")}</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-900">{t("admin.analytics.title")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("admin.analytics.subtitle")}</p>
        </div>
        <button
          onClick={load}
          className="rounded-lg bg-slate-900 px-5 py-2.5 font-semibold text-white hover:bg-slate-800"
        >
          {loading ? t("admin.analytics.loading") : t("admin.analytics.refresh")}
        </button>
      </div>

      {error && (
        <p className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
      )}

      <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800">
        🔒 {t("admin.analytics.privacy")}
      </p>

      {/* Stat cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statCards.map((c) => (
          <div
            key={c.label}
            className={`rounded-2xl p-6 shadow-sm ${
              c.accent ? "bg-slate-900 text-white" : "bg-white text-slate-900"
            }`}
          >
            <p className={`text-xs font-semibold uppercase tracking-wide ${c.accent ? "text-slate-400" : "text-slate-500"}`}>
              {c.label}
            </p>
            <p className={`mt-2 text-4xl font-bold ${c.accent ? "text-amber-400" : "text-slate-900"}`}>
              {c.value ?? "—"}
            </p>
          </div>
        ))}
      </div>

      {/* Last 24h bars */}
      <div className="mt-6 rounded-2xl bg-slate-900 p-6 shadow-lg">
        <h3 className="font-bold text-white">{t("admin.analytics.last24h")}</h3>
        {hasData && data.hourly.length > 0 ? (
          <>
            <div className="mt-6 flex h-44 items-end gap-1">
              {data.hourly.map((h, i) => (
                <div key={h.hour} className="group relative flex h-full flex-1 flex-col justify-end">
                  <div
                    title={`${fmtHour(h.hour, lang)} — ${h.n}`}
                    className={`w-full rounded-t transition-colors ${
                      h.n > 0 ? "bg-amber-500 group-hover:bg-amber-400" : "bg-slate-700"
                    }`}
                    style={{ height: h.n > 0 ? `${Math.max(4, Math.round((h.n / maxHour) * 100))}%` : "2px" }}
                  />
                  {(i % 6 === 0 || i === 23) && (
                    <span className="mt-2 block text-center text-[10px] text-slate-500">{fmtHour(h.hour, lang)}</span>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-2 text-right text-xs text-slate-500">
              max {maxHour} / {t("admin.analytics.col.count")}
            </p>
          </>
        ) : (
          <p className="mt-6 rounded-xl bg-slate-800 p-6 text-sm text-slate-400">{t("admin.analytics.empty")}</p>
        )}
      </div>

      {/* Top pages + referrers */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <h3 className="font-bold text-slate-900">{t("admin.analytics.topPages")}</h3>
          {data.topPages.length ? (
            <table className="mt-4 w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-semibold">{t("admin.analytics.col.path")}</th>
                  <th className="pb-2 text-right font-semibold">{t("admin.analytics.col.count")}</th>
                </tr>
              </thead>
              <tbody>
                {data.topPages.map((r, i) => (
                  <tr key={r.path} className="border-b border-gray-50">
                    <td className="py-2.5">
                      <span className="mr-2 inline-block w-5 text-slate-300">{i + 1}</span>
                      <span className="font-mono text-xs text-slate-700">{r.path}</span>
                    </td>
                    <td className="py-2.5 text-right font-bold text-slate-900">{r.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">{t("admin.analytics.empty")}</p>
          )}
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <h3 className="font-bold text-slate-900">{t("admin.analytics.topReferrers")}</h3>
          {data.topReferrers.length ? (
            <table className="mt-4 w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-semibold">{t("admin.analytics.col.referrer")}</th>
                  <th className="pb-2 text-right font-semibold">{t("admin.analytics.col.count")}</th>
                </tr>
              </thead>
              <tbody>
                {data.topReferrers.map((r, i) => (
                  <tr key={r.referrer} className="border-b border-gray-50">
                    <td className="max-w-[260px] py-2.5">
                      <span className="mr-2 inline-block w-5 text-slate-300">{i + 1}</span>
                      <span className="block truncate text-xs text-slate-700" title={r.referrer}>
                        {shortRef(r.referrer)}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-bold text-slate-900">{r.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">{t("admin.analytics.empty")}</p>
          )}
        </div>
      </div>

      {/* Recent events */}
      <div className="mt-6 overflow-x-auto rounded-2xl bg-white p-6 shadow-sm">
        <h3 className="font-bold text-slate-900">{t("admin.analytics.recent")}</h3>
        {data.recent.length ? (
          <table className="mt-4 w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-slate-400">
                <th className="pb-2 font-semibold">{t("admin.analytics.col.path")}</th>
                <th className="pb-2 font-semibold">{t("admin.analytics.col.referrer")}</th>
                <th className="pb-2 font-semibold">{t("admin.analytics.col.date")}</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((e) => (
                <tr key={e.id} className="border-b border-gray-50">
                  <td className="py-2.5 font-mono text-xs text-slate-700">{e.path}</td>
                  <td className="max-w-[200px] py-2.5">
                    <span className="block truncate text-xs text-slate-500" title={e.referrer}>
                      {shortRef(e.referrer)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-2.5 text-xs text-slate-500">{fmtDate(e.created_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">{t("admin.analytics.empty")}</p>
        )}
      </div>

      {loading && <p className="mt-4 text-sm text-slate-400">{t("admin.analytics.loading")}</p>}
      {!hasData && !loading && <p className="mt-4 text-sm text-slate-400">{t("admin.analytics.empty")}</p>}
    </>
  );
}
