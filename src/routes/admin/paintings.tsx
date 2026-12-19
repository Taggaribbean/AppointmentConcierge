import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";

export const Route = createFileRoute("/admin/paintings")({ component: AdminPaintings });

type Painting = {
  id: string; title: string; description: string | null; image_url: string | null;
  price_original_cents: number | null; price_canvas_cents: number | null; price_poster_cents: number | null;
  pa_link: string | null; canvas_link: string | null; poster_link: string | null;
  delivery_time: string | null; is_active: boolean; sort_order: number; created_at: string;
};

const blank = {
  title: "", description: "", image_url: "",
  price_original: "", price_canvas: "", price_poster: "",
  pa_link: "", canvas_link: "", poster_link: "",
  delivery_time: "", is_active: true, sort_order: "0",
};

// euro string -> cents
function toCents(euro: string): number | null {
  if (!euro || !String(euro).trim()) return null;
  const n = Number(euro);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}
// cents -> euro string
function toEuro(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return String((cents / 100).toFixed(2));
}
function fmtEuro(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  return `€${(cents / 100).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function AdminPaintings() {
  const { t } = useLang();
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [list, setList] = useState<Painting[]>([]);
  const [form, setForm] = useState<any>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = async (k: string = key) => {
    const r = await fetch("/api/admin/paintings", { headers: { "x-api-key": k } });
    if (!r.ok) throw new Error("Invalid API key or unavailable service");
    const d = await r.json();
    setList(d.paintings || []);
  };

  useEffect(() => {
    const k = sessionStorage.getItem("elevate_admin_key");
    if (k) {
      setKey(k);
      load(k)
        .then(() => setAuthed(true))
        .catch(() => sessionStorage.removeItem("elevate_admin_key"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await load(key);
      sessionStorage.setItem("elevate_admin_key", key);
      setAuthed(true);
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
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
            placeholder={t("admin.apiKeyPlaceholder")}
            className="mt-6 w-full rounded-lg border px-4 py-3"
          />
          <button className="mt-4 w-full rounded-lg bg-amber-500 px-4 py-3 font-bold">{t("admin.signIn")}</button>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        </form>
      </main>
    );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: form.title,
      description: form.description || null,
      image_url: form.image_url || null,
      price_original_cents: toCents(form.price_original),
      price_canvas_cents: toCents(form.price_canvas),
      price_poster_cents: toCents(form.price_poster),
      pa_link: form.pa_link || null,
      canvas_link: form.canvas_link || null,
      poster_link: form.poster_link || null,
      delivery_time: form.delivery_time || null,
      is_active: form.is_active,
      sort_order: toCents(form.sort_order) ?? 0,
    };
    const r = await fetch(editing ? `/api/admin/paintings/${editing}` : "/api/admin/paintings", {
      method: editing ? "PUT" : "POST",
      headers: { "x-api-key": key, "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      setForm(blank);
      setEditing(null);
      load();
    } else {
      setError("Could not save painting");
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Deactivate this painting?")) return;
    await fetch(`/api/admin/paintings/${id}`, { method: "DELETE", headers: { "x-api-key": key } });
    load();
  };
  const toggle = async (p: Painting) => {
    await fetch(`/api/admin/paintings/${p.id}`, {
      method: "PUT",
      headers: { "x-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ is_active: !p.is_active }),
    });
    load();
  };
  const startEdit = (p: Painting) => {
    setEditing(p.id);
    setForm({
      title: p.title,
      description: p.description || "",
      image_url: p.image_url || "",
      price_original: toEuro(p.price_original_cents),
      price_canvas: toEuro(p.price_canvas_cents),
      price_poster: toEuro(p.price_poster_cents),
      pa_link: p.pa_link || "",
      canvas_link: p.canvas_link || "",
      poster_link: p.poster_link || "",
      delivery_time: p.delivery_time || "",
      is_active: p.is_active,
      sort_order: String(p.sort_order ?? 0),
    });
  };

  return (
    <div>
      {/* List */}
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-900 text-white">
            <tr>
              <th className="p-4">Image</th>
              <th className="p-4">Title</th>
              <th className="p-4">Original</th>
              <th className="p-4">Canvas</th>
              <th className="p-4">Poster</th>
              <th className="p-4">Status</th>
              <th className="p-4">Sort</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="border-b border-gray-100">
                <td className="p-4">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.title} className="h-12 w-16 rounded object-cover" />
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
                <td className="p-4 font-semibold text-slate-900">{p.title}</td>
                <td className="p-4 text-slate-600">{fmtEuro(p.price_original_cents)}</td>
                <td className="p-4 text-slate-600">{fmtEuro(p.price_canvas_cents)}</td>
                <td className="p-4 text-slate-600">{fmtEuro(p.price_poster_cents)}</td>
                <td className="p-4">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      p.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {p.is_active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="p-4 text-slate-500">{p.sort_order ?? 0}</td>
                <td className="flex gap-2 p-4">
                  <button onClick={() => startEdit(p)} className="text-amber-600 hover:underline">Edit</button>
                  <button onClick={() => toggle(p)} className="text-slate-600 hover:underline">Toggle</button>
                  <button onClick={() => remove(p.id)} className="text-red-600 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-500">
                  No paintings yet. Add your first work.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Form */}
      <form onSubmit={save} className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-5 text-xl font-bold text-slate-900">
          {editing ? "Edit painting" : "Add a painting"}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          <Field label="Sort order" value={form.sort_order} onChange={(v) => setForm({ ...form, sort_order: v })} />
          <Field label="Price — Original (€)" value={form.price_original} onChange={(v) => setForm({ ...form, price_original: v })} />
          <Field label="Price — Canvas (€)" value={form.price_canvas} onChange={(v) => setForm({ ...form, price_canvas: v })} />
          <Field label="Price — Poster (€)" value={form.price_poster} onChange={(v) => setForm({ ...form, price_poster: v })} />
          <Field label="Delivery time / sale conditions" value={form.delivery_time} onChange={(v) => setForm({ ...form, delivery_time: v })} />
          <Field label="Stripe link — Original" value={form.pa_link} onChange={(v) => setForm({ ...form, pa_link: v })} />
          <Field label="Stripe link — Canvas" value={form.canvas_link} onChange={(v) => setForm({ ...form, canvas_link: v })} />
          <Field label="Stripe link — Poster" value={form.poster_link} onChange={(v) => setForm({ ...form, poster_link: v })} />
          <label className="flex items-center gap-3 pt-7 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 accent-amber-500"
            />
            Visible on gallery
          </label>
          <ImageField value={form.image_url} apiKey={key} onChange={(url) => setForm({ ...form, image_url: url })} />
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Description</span>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
              className="w-full rounded-lg border border-gray-300 px-4 py-3"
            />
          </label>
        </div>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <button className="mt-5 rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white">
          {editing ? "Save changes" : "Create painting"}
        </button>
        {editing && (
          <button
            type="button"
            onClick={() => { setEditing(null); setForm(blank); }}
            className="mt-5 ml-3 rounded-lg border border-gray-300 px-5 py-3 font-semibold text-slate-600"
          >
            Cancel
          </button>
        )}
      </form>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
      />
    </label>
  );
}

function ImageField({ value, apiKey, onChange }: { value: string; apiKey: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/admin/upload", { method: "POST", headers: { "x-api-key": apiKey }, body: fd });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setError(d.error || "Upload failed");
        return;
      }
      const d = await r.json();
      onChange(d.url);
    } catch {
      setError("Upload failed");
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">Image</span>
      {value ? (
        <div className="flex items-center gap-3">
          <img src={value} alt="Painting preview" className="h-14 w-20 rounded border border-gray-200 object-cover" />
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-left text-xs text-red-600 hover:underline"
            >
              Remove image
            </button>
            <label className="cursor-pointer text-xs text-amber-600 hover:underline">
              Replace…
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            </label>
          </div>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5">
          {uploading ? <span className="text-sm text-slate-500">Uploading…</span> : <span className="text-sm text-slate-500">Choose image…</span>}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
        </label>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
