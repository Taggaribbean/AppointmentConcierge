import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Protected, useAuth } from "~/lib/auth";
import { useLang } from "~/lib/i18n";
import { DashboardShell } from "~/components/DashboardShell";

export const Route = createFileRoute("/dashboard/referral")({ component: Page });

type Referral = {
  id: string;
  code: string;
  referred_email: string;
  status: string;
  clicks: number;
  conversions: number;
  earnings: number;
  created_at: string;
};

type Summary = {
  total: number;
  total_clicks: number;
  total_conversions: number;
  total_earnings: number;
};

type MediaKitFile = {
  id: string;
  filename: string;
  original_name: string;
  file_type: string;
  size_bytes: number;
  created_at: string;
};

function Page() {
  const { user } = useAuth();
  const { t } = useLang();
  const [data, setData] = useState<{ referrals: Referral[]; summary: Summary } | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState("");
  const [kitReady, setKitReady] = useState(false);
  const [kitChecked, setKitChecked] = useState(false);
  const [kitFiles, setKitFiles] = useState<MediaKitFile[]>([]);
  const [kitError, setKitError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    if (!user?.email) return;
    fetch("/api/referral/dashboard", {
      headers: { Authorization: `Bearer ${user.email}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.referrals) setData(d);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user?.email]);

  useEffect(() => {
    if (!user?.email) return;
    fetch("/api/referral/media-kit", {
      headers: { Authorization: `Bearer ${user.email}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.files)) {
          setKitFiles(d.files);
          setKitReady(d.files.length > 0);
        }
      })
      .catch(() => {
        setKitReady(false);
        setKitError(t("dash.ref.kit.error"));
      })
      .finally(() => setKitChecked(true));
  }, [user?.email, t]);

  const downloadKit = async () => {
    if (!user?.email) return;
    setDownloadError("");
    setDownloading(true);
    try {
      const r = await fetch("/api/referral/media-kit/zip", {
        headers: { Authorization: `Bearer ${user.email}` },
      });
      if (!r.ok) throw new Error("download failed");
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "elevate-hub-media-kit.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setDownloadError(t("dash.ref.seller.error"));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <Protected>
        <DashboardShell title={t("dash.ref.title")}>
          <div className="mt-8 animate-pulse space-y-5">
            <div className="h-32 rounded-2xl bg-gray-200" />
            <div className="h-48 rounded-2xl bg-gray-200" />
          </div>
        </DashboardShell>
      </Protected>
    );
  }

  const summary = data?.summary || { total: 0, total_clicks: 0, total_conversions: 0, total_earnings: 0 };
  const referrals = data?.referrals || [];
  // Use the first referral's code or a default
  const code = referrals.length > 0 ? referrals[0].code : t("dash.ref.noCode");
  const link = `https://site-phi-six-14.vercel.app/ref/${code}`;

  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(text);
  };

  const convLabel =
    summary.total_conversions === 1
      ? t("dash.ref.convOne")
      : t("dash.ref.convMany", { n: summary.total_conversions });

  return (
    <Protected>
      <DashboardShell title={t("dash.ref.title")}>
        {/* Stats cards */}
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          <div className="rounded-2xl bg-slate-900 p-6 text-white lg:col-span-2">
            <p className="text-sm text-amber-400">{t("dash.ref.code")}</p>
            <div className="mt-3 flex items-center justify-between">
              <strong className="text-3xl tracking-widest">{code}</strong>
              <button
                onClick={() => copy(code)}
                className="rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/20"
              >
                {copied === code ? t("dash.ref.copied") : t("dash.ref.copy")}
              </button>
            </div>
            <p className="mt-5 text-slate-300">{t("dash.ref.shareHint")}</p>
          </div>
          <div className="rounded-2xl bg-amber-500 p-6 text-white">
            <p className="text-sm font-semibold">{t("dash.ref.earnings")}</p>
            <p className="mt-3 text-3xl font-bold">€{summary.total_earnings.toFixed(2)}</p>
            <span className="mt-2 inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide">
              {t("dash.ref.pending")}
            </span>
            <p className="mt-2 text-sm text-amber-100">{convLabel} · {t("dash.ref.pendingHint")}</p>
          </div>
        </div>

        {/* Quick stats */}
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
            <p className="text-2xl font-bold text-slate-900">{summary.total}</p>
            <p className="text-sm text-slate-500">{t("dash.ref.total")}</p>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
            <p className="text-2xl font-bold text-slate-900">{summary.total_clicks}</p>
            <p className="text-sm text-slate-500">{t("dash.ref.clicks")}</p>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
            <p className="text-2xl font-bold text-slate-900">{summary.total_conversions}</p>
            <p className="text-sm text-slate-500">{t("dash.ref.conversions")}</p>
          </div>
        </div>

        {/* Share section */}
        <section className="mt-5 rounded-2xl bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-slate-900">{t("dash.ref.share")}</h2>
            <a href="/referral" className="text-sm font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-600">
              {t("dash.ref.howLink")} →
            </a>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              readOnly
              value={link}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
            />
            <button
              onClick={() => copy(link)}
              className="rounded-xl bg-amber-500 px-5 py-3 font-bold text-white hover:bg-amber-400"
            >
              {copied === link ? t("dash.ref.copied") : t("dash.ref.copyLink")}
            </button>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => {
                const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`;
                window.open(url, "_blank");
              }}
              className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
            >
              LinkedIn
            </button>
            <button
              onClick={() => {
                const url = `https://wa.me/?text=${encodeURIComponent(`Join Elevate Hub! ${link}`)}`;
                window.open(url, "_blank");
              }}
              className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
            >
              WhatsApp
            </button>
            <button
              onClick={() => {
                const url = `mailto:?subject=Join%20Elevate%20Hub&body=${encodeURIComponent(`Check out Elevate Hub: ${link}`)}`;
                window.open(url);
              }}
              className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
            >
              Email
            </button>
          </div>
        </section>

        {/* Become a seller → media kit */}
        <section className="mt-5 overflow-hidden rounded-2xl bg-slate-900 text-white shadow-sm">
          <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-block rounded-full bg-amber-500 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-950">
                {t("dash.ref.seller.badge")}
              </span>
              <h2 className="mt-3 text-2xl font-bold">{t("dash.ref.seller.title")}</h2>
              <p className="mt-2 max-w-xl text-sm text-slate-300">{t("dash.ref.seller.pitch")}</p>
              {downloadError && <p className="mt-2 text-sm text-red-400">{downloadError}</p>}
            </div>
            <div className="shrink-0">
              {kitChecked && kitReady ? (
                <button
                  onClick={downloadKit}
                  disabled={downloading}
                  className="rounded-xl bg-amber-500 px-6 py-3.5 font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-wait disabled:opacity-70"
                >
                  {downloading ? t("dash.ref.seller.downloading") : `⬇ ${t("dash.ref.seller.download")}`}
                </button>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-600 px-6 py-3.5 text-center">
                  <p className="font-bold text-slate-200">{t("dash.ref.seller.preparing")}</p>
                  <p className="mt-1 text-xs text-slate-400">{t("dash.ref.seller.preparingHint")}</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Media kit files — individual downloads */}
        <section className="mt-5 rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">📦 {t("dash.ref.kit.heading")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("dash.ref.kit.desc")}</p>
          {!kitChecked ? (
            <div className="mt-4 animate-pulse space-y-2">
              <div className="h-11 rounded-lg bg-gray-100" />
              <div className="h-11 rounded-lg bg-gray-100" />
            </div>
          ) : kitFiles.length === 0 ? (
            <p className="mt-4 rounded-xl border-2 border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
              {kitError || t("dash.ref.kit.empty")}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-100">
              {kitFiles.map((f) => (
                <li
                  key={f.id}
                  className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="text-lg">{f.file_type === "png" ? "🖼️" : "📄"}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">{f.original_name}</p>
                      <p className="text-xs text-slate-500">
                        {f.file_type.toUpperCase()} · {(f.size_bytes / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>
                  <a
                    href={`/uploads/media-kit/${f.filename}`}
                    download={f.original_name}
                    className="shrink-0 rounded-lg bg-amber-500 px-4 py-2 text-center text-sm font-bold text-slate-950 hover:bg-amber-400"
                  >
                    ⬇ {t("dash.ref.kit.get")}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Referrals table */}
        <section className="mt-5 rounded-2xl bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">{t("dash.ref.yours")}</h2>
            <span className="text-sm text-slate-500">
              {t("dash.ref.summary", { total: summary.total, signed: summary.total_conversions })}
            </span>
          </div>
          {referrals.length === 0 ? (
            <div className="mt-8 rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-slate-500">
              {t("dash.ref.empty")}
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200">
                  <tr>
                    <th className="pb-3 font-semibold text-slate-600">{t("dash.ref.col.date")}</th>
                    <th className="pb-3 font-semibold text-slate-600">{t("dash.ref.col.email")}</th>
                    <th className="pb-3 font-semibold text-slate-600">{t("dash.ref.col.status")}</th>
                    <th className="pb-3 font-semibold text-slate-600">{t("dash.ref.col.clicks")}</th>
                    <th className="pb-3 font-semibold text-slate-600">{t("dash.ref.col.conversions")}</th>
                    <th className="pb-3 font-semibold text-slate-600">{t("dash.ref.col.earnings")}</th>
                  </tr>
                </thead>
                <tbody>
                  {referrals.map((r) => (
                    <tr key={r.id} className="border-b border-gray-100">
                      <td className="py-3 text-slate-500">
                        {new Date(r.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 font-medium text-slate-700">{r.referred_email}</td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            r.status === "signed_up"
                              ? "bg-green-100 text-green-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {r.status === "signed_up" ? t("dash.ref.status.signed") : t("dash.ref.status.pending")}
                        </span>
                      </td>
                      <td className="py-3 text-slate-600">{r.clicks}</td>
                      <td className="py-3 text-slate-600">{r.conversions}</td>
                      <td className="py-3 font-semibold text-slate-700">
                        €{Number(r.earnings || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </DashboardShell>
    </Protected>
  );
}
