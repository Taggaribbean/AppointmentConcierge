import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/admin/ab-test")({
  component: AdminABTest,
});

type ABResult = { views: number; clicks_cta: number };

function AdminABTest() {
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [results, setResults] = useState<Record<string, ABResult>>({});
  const [error, setError] = useState("");

  const load = async (k: string) => {
    const r = await fetch("/api/admin/ab-test/results", {
      headers: { "x-api-key": k },
    });
    if (!r.ok) throw new Error("Invalid API key");
    const d = await r.json();
    setResults(d.results || {});
  };

  useEffect(() => {
    const k = sessionStorage.getItem("elevate_admin_key");
    if (k) {
      setKey(k);
      load(k).then(() => setAuthed(true)).catch(() => sessionStorage.removeItem("elevate_admin_key"));
    }
  }, []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await load(key);
      sessionStorage.setItem("elevate_admin_key", key);
      setAuthed(true);
      setError("");
    } catch {
      setError("Invalid API key");
    }
  };

  if (!authed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
        <form onSubmit={login} className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-amber-500">
            Elevate<span className="text-slate-900">Hub</span>
          </p>
          <h1 className="mb-6 text-2xl font-bold text-slate-900">A/B Test Admin</h1>
          <label className="mb-2 block text-sm font-medium text-slate-700">API key</label>
          <input
            autoFocus
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="mb-4 w-full rounded-lg border border-gray-300 px-4 py-3"
            placeholder="Enter your admin key"
          />
          {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
          <button className="w-full rounded-lg bg-amber-500 px-4 py-3 font-semibold text-slate-900">
            Continue
          </button>
          <a href="/admin/jobs" className="mt-4 block text-center text-sm text-slate-500 hover:text-amber-500">
            ← Back to Admin
          </a>
        </form>
      </main>
    );
  }

  const variantKeys = Object.keys(results);
  const totalViews = variantKeys.reduce((s, k) => s + (results[k]?.views || 0), 0);
  const totalClicks = variantKeys.reduce((s, k) => s + (results[k]?.clicks_cta || 0), 0);

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <a href="/admin/jobs" className="text-sm font-semibold text-amber-500">
            ← Admin
          </a>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">A/B Test Results</h1>
          <p className="mt-2 text-slate-600">
            Hero CTA test: Variant A = "Explore Courses" | Variant B = "Find AI Jobs"
          </p>
        </div>

        {!variantKeys.length ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center text-slate-500">
            No A/B test data yet. Visit the landing page to generate events.
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {variantKeys.sort().map((variant) => {
              const r = results[variant] || { views: 0, clicks_cta: 0 };
              const ctr = r.views > 0 ? ((r.clicks_cta / r.views) * 100).toFixed(1) : "0.0";
              return (
                <div key={variant} className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-2xl font-bold text-slate-900">Variant {variant}</h2>
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">
                      {variant === "A" ? '"Explore Courses"' : '"Find AI Jobs"'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-sm text-slate-500">Views</p>
                      <p className="text-3xl font-bold text-slate-900">{r.views}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-sm text-slate-500">CTA Clicks</p>
                      <p className="text-3xl font-bold text-slate-900">{r.clicks_cta}</p>
                    </div>
                  </div>
                  <div className="mt-4 rounded-xl bg-amber-50 p-4">
                    <p className="text-sm text-amber-700">Click-through rate</p>
                    <p className="text-2xl font-bold text-amber-800">{ctr}%</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {variantKeys.length > 0 && (
          <div className="mt-6 rounded-2xl bg-slate-900 p-6 text-white">
            <h3 className="text-lg font-semibold">Totals</h3>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-400">Total Views</p>
                <p className="text-2xl font-bold">{totalViews}</p>
              </div>
              <div>
                <p className="text-sm text-gray-400">Total CTA Clicks</p>
                <p className="text-2xl font-bold">{totalClicks}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
