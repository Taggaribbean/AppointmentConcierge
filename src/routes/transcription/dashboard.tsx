import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import TranscriptHeader from "~/components/TranscriptHeader";
import { useAuth } from "~/lib/auth";
import { useLang } from "~/lib/i18n";

export const Route = createFileRoute("/transcription/dashboard")({ component: DashboardPage });

type Order = {
  id: string;
  customer_email: string;
  customer_name: string | null;
  file_url: string;
  language: string;
  turnaround_time: string | null;
  text_format: string | null;
  number_of_speakers: string | null;
  status: string;
  gotranscript_order_id: number | null;
  order_total: string | null;
  delivery_estimate: string | null;
  transcription_url: string | null;
  created_at: string;
};

const STATUS_STYLES: Record<string, string> = {
  quoted: "bg-slate-700 text-slate-200",
  submitted: "bg-blue-500/15 text-blue-300",
  processing: "bg-amber-500/15 text-amber-300",
  completed: "bg-emerald-500/15 text-emerald-300",
  error: "bg-red-500/15 text-red-300",
};
const STATUS_KEYS: Record<string, string> = {
  quoted: "tr.status.quoted",
  submitted: "tr.status.submitted",
  processing: "tr.status.processing",
  completed: "tr.status.completed",
  error: "tr.status.error",
};

function fileLabel(url: string): { name: string; type: string } {
  const parts = url.split("/");
  const name = parts[parts.length - 1] || "audio";
  const ext = name.split(".").pop()?.toUpperCase() || "AUDIO";
  return { name, type: ext };
}

function formatDate(iso: string, lang: "it" | "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === "it" ? "it-IT" : "en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function DashboardPage() {
  const { user, loading } = useAuth();
  const { lang, t } = useLang();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Protected: guests are sent to the login page.
  useEffect(() => {
    if (!loading && !user) void navigate({ to: "/login" });
  }, [loading, user, navigate]);

  const load = useCallback(async (email: string) => {
    setLoadingOrders(true);
    setError("");
    try {
      const r = await fetch(`/api/transcription/orders?email=${encodeURIComponent(email)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Unable to load orders");
      setOrders(d.orders);
    } catch (x) {
      setOrders(null);
      setError(x instanceof Error ? x.message : "Unable to load orders");
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  // Load the user's orders automatically when they arrive on the page.
  useEffect(() => {
    if (user?.email) void load(user.email);
  }, [user?.email, load]);

  const remove = async (orderId: string) => {
    if (!user) return;
    if (!window.confirm(t("tr.dash.confirmDelete"))) return;
    setDeletingId(orderId);
    setError("");
    try {
      const r = await fetch("/api/transcription/order", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, order_id: orderId }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Unable to delete order");
      setOrders((prev) => (prev ? prev.filter((o) => o.id !== orderId) : prev));
    } catch (x) {
      setError(x instanceof Error ? x.message : "Unable to delete order");
    } finally {
      setDeletingId(null);
    }
  };

  const canDelete = (status: string) => status === "quoted" || status === "error";

  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-900 text-slate-400">
        {t("tr.dash.loading")}
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-900 text-white">
      <TranscriptHeader />

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">{t("tr.dash.eyebrow")}</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{t("tr.dash.title")}</h1>
            <p className="mt-3 max-w-2xl text-slate-400">
              {t("tr.dash.subtitle", { email: user.email })}
            </p>
          </div>
          <a
            href="/transcription#recorder"
            className="shrink-0 rounded-xl bg-amber-500 px-6 py-3.5 text-center font-bold text-slate-900 transition-colors hover:bg-amber-400"
          >
            {t("tr.dash.new")}
          </a>
        </div>

        {error && <p className="mt-6 rounded-lg bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}

        {loadingOrders && (
          <div className="mt-8 rounded-2xl border border-slate-700 bg-slate-800/40 p-14 text-center">
            <p className="animate-pulse text-4xl">🎙️</p>
            <p className="mt-4 font-semibold text-slate-300">{t("tr.dash.loading")}</p>
          </div>
        )}

        {!loadingOrders && orders && orders.length === 0 && !error && (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-700 bg-slate-800/40 p-14 text-center">
            <p className="text-4xl">🎙️</p>
            <p className="mt-4 text-lg font-bold">{t("tr.dash.empty")}</p>
            <p className="mt-2 text-sm text-slate-400">
              {t("tr.dash.emptyDesc")}
            </p>
            <a href="/transcription#recorder" className="mt-6 inline-block rounded-xl bg-amber-500 px-6 py-3 font-bold text-slate-900 transition-colors hover:bg-amber-400">
              {t("tr.dash.recordFirst")}
            </a>
          </div>
        )}

        {!loadingOrders && orders && orders.length > 0 && !error && (
          <>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-400">
                {orders.length === 1 ? t("tr.dash.totalOne") : t("tr.dash.totalMany", { n: orders.length })}
              </p>
              <button
                onClick={() => user && void load(user.email)}
                className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-300 transition-colors hover:border-amber-400 hover:text-amber-400"
              >
                {t("tr.dash.refresh")}
              </button>
            </div>

            <div className="mt-6 space-y-4">
              {orders.map((o) => {
                const { name, type } = fileLabel(o.file_url);
                return (
                  <div key={o.id} className="rounded-2xl border border-slate-700 bg-slate-800/50 p-5 sm:p-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-slate-700/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300">{type}</span>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLES[o.status] || "bg-slate-700 text-slate-200"}`}>
                            {t(STATUS_KEYS[o.status] || o.status)}
                          </span>
                          {o.transcription_url && (
                            <a href={o.transcription_url} target="_blank" rel="noreferrer" className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25">
                              {t("tr.dash.download")}
                            </a>
                          )}
                        </div>
                        <p className="mt-2 truncate font-mono text-sm text-slate-300" title={name}>{name}</p>
                        <p className="mt-1 text-xs text-slate-500">{t("tr.dash.orderId", { id: o.id })}</p>
                      </div>

                      <dl className="grid shrink-0 grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-3">
                        <div>
                          <dt className="text-xs text-slate-500">{t("tr.dash.col.date")}</dt>
                          <dd className="font-medium text-white">{formatDate(o.created_at, lang)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">{t("tr.dash.col.language")}</dt>
                          <dd className="font-medium capitalize text-white">{o.language}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">{t("tr.dash.col.eta")}</dt>
                          <dd className="font-medium text-white">{o.delivery_estimate || "—"}</dd>
                        </div>
                      </dl>

                      <div className="shrink-0">
                        {canDelete(o.status) ? (
                          <button
                            onClick={() => remove(o.id)}
                            disabled={deletingId === o.id}
                            className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/10 disabled:opacity-50"
                          >
                            {deletingId === o.id ? t("tr.dash.deleting") : t("tr.dash.delete")}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-600" title={t("tr.dash.locked")}>
                            🔒
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-10 rounded-2xl border border-slate-700 bg-slate-800/40 p-6 sm:flex sm:items-center sm:justify-between">
          <div>
            <h3 className="font-bold">{t("tr.dash.need")}</h3>
            <p className="mt-1 text-sm text-slate-400">{t("tr.dash.needDesc")}</p>
          </div>
          <a href="/transcription#recorder" className="mt-4 inline-block shrink-0 rounded-xl border border-amber-400 px-5 py-3 text-sm font-bold text-amber-400 transition-colors hover:bg-amber-500 hover:text-slate-900 sm:mt-0">
            {t("tr.dash.newLink")}
          </a>
        </div>

        <p className="mt-10 text-sm text-slate-500">
          {t("tr.dash.missing", { email: user.email })} ·{" "}
          <Link to="/transcription" className="text-amber-400 hover:underline">{t("tr.dash.goService")}</Link>
        </p>
      </section>
    </main>
  );
}
