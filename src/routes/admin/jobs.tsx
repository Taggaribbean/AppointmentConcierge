import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";

export const Route = createFileRoute("/admin/jobs")({ component: AdminJobs });

type Job = {
  id: string; title: string; company: string; description: string; perks: string[];
  referral_url: string; image_url?: string | null; source: string; is_active: boolean; created_at: string;
};

type Application = {
  id: string; job_id: string; job_title: string; job_company: string;
  applicant_name: string; applicant_email: string; applicant_message: string | null;
  resume_url: string | null; status: string; created_at: string;
};

const blank = {
  title: "", company: "SME Careers", description: "", perks: "",
  referral_url: "", image_url: "", source: "sme.careers", is_active: true,
};

type Tab = "jobs" | "applications";

function AdminJobs() {
  const { t } = useLang();
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState<Tab>("jobs");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [form, setForm] = useState<any>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadJobs = async (k: string = key) => {
    const r = await fetch("/api/admin/jobs", { headers: { "x-api-key": k } });
    if (!r.ok) throw new Error("Invalid API key or unavailable service");
    const d = await r.json();
    setJobs(d.jobs);
  };

  const loadApplications = async (k: string = key) => {
    const r = await fetch("/api/admin/applications", { headers: { "x-api-key": k } });
    if (!r.ok) throw new Error("Invalid API key");
    const d = await r.json();
    setApplications(d.applications || []);
  };

  useEffect(() => {
    const k = sessionStorage.getItem("elevate_admin_key");
    if (k) {
      setKey(k);
      Promise.all([loadJobs(k), loadApplications(k)])
        .then(() => setAuthed(true))
        .catch(() => sessionStorage.removeItem("elevate_admin_key"));
    }
  }, []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await Promise.all([loadJobs(key), loadApplications(key)]);
      sessionStorage.setItem("elevate_admin_key", key);
      setAuthed(true);
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...form,
      perks: form.perks.split(",").map((x: string) => x.trim()).filter(Boolean),
    };
    const r = await fetch(editing ? `/api/admin/jobs/${editing}` : "/api/admin/jobs", {
      method: editing ? "PUT" : "POST",
      headers: { "x-api-key": key, "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      setForm(blank);
      setEditing(null);
      loadJobs();
    } else {
      setError("Could not save job");
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Deactivate this job?")) return;
    await fetch(`/api/admin/jobs/${id}`, { method: "DELETE", headers: { "x-api-key": key } });
    loadJobs();
  };

  const toggle = async (j: Job) => {
    await fetch(`/api/admin/jobs/${j.id}`, {
      method: "PUT",
      headers: { "x-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ is_active: !j.is_active }),
    });
    loadJobs();
  };

  if (!authed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
        <form onSubmit={login} className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-amber-500">
            Elevate<span className="text-slate-900">Hub</span>
          </p>
          <h1 className="mb-6 text-2xl font-bold text-slate-900">{t("admin.access")}</h1>
          <label className="mb-2 block text-sm font-medium text-slate-700">{t("admin.apiKey")}</label>
          <input
            autoFocus
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="mb-4 w-full rounded-lg border border-gray-300 px-4 py-3"
            placeholder={t("admin.apiKeyPlaceholder")}
          />
          {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
          <button className="w-full rounded-lg bg-amber-500 px-4 py-3 font-semibold text-slate-900">
            Continue
          </button>
          <a href="/" className="mt-4 block text-center text-sm text-slate-500 hover:text-amber-500">
            Back to site
          </a>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <a href="/" className="text-sm font-semibold text-amber-500">
              ← ElevateHub
            </a>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">{t("admin.jobs.panel")}</h1>
          </div>
          <div className="flex items-center gap-3">
            <a href="/admin/ab-test" className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-white">
              A/B Test
            </a>
            {tab === "jobs" && (
              <button
                onClick={() => { setForm(blank); setEditing(null); }}
                className="rounded-lg bg-amber-500 px-5 py-3 font-semibold text-slate-900"
              >
                {t("admin.jobs.add")}
              </button>
            )}
          </div>
        </div>

        {error && <p className="mb-4 text-red-600">{error}</p>}

        {/* Tabs */}
        <div className="mb-6 flex gap-1 rounded-xl bg-white p-1 shadow-sm">
          <button
            onClick={() => setTab("jobs")}
            className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === "jobs" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-gray-100"
            }`}
          >
            {t("admin.jobs.tabJobs", { n: jobs.length })}
          </button>
          <button
            onClick={() => setTab("applications")}
            className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === "applications" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-gray-100"
            }`}
          >
            {t("admin.jobs.tabApps", { n: applications.length })}
          </button>
        </div>

        {/* Jobs Tab */}
        {tab === "jobs" && (
          <>
            <div className="mb-8 overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-900 text-white">
                  <tr>
                    <th className="p-4">Title</th>
                    <th className="p-4">Company</th>
                    <th className="p-4">Image</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Created</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.id} className="border-b border-gray-100">
                      <td className="p-4 font-semibold text-slate-900">{j.title}</td>
                      <td className="p-4 text-slate-600">{j.company}</td>
                      <td className="p-4">
                        {j.image_url ? (
                          <img src={j.image_url} alt={j.title} className="h-10 w-16 rounded object-cover" />
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            j.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {j.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="p-4 text-slate-500">
                        {new Date(j.created_at).toLocaleDateString()}
                      </td>
                      <td className="flex gap-2 p-4">
                        <button
                          onClick={() => { setEditing(j.id); setForm({ ...j, perks: j.perks.join(", ") }); }}
                          className="text-amber-600 hover:underline"
                        >
                          Edit
                        </button>
                        <button onClick={() => toggle(j)} className="text-slate-600 hover:underline">
                          Toggle
                        </button>
                        <button onClick={() => remove(j.id)} className="text-red-600 hover:underline">
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!jobs.length && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No jobs yet. Add your first listing.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <form onSubmit={save} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-xl font-bold text-slate-900">
                {editing ? "Edit job" : "Add a job"}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Title" value={form.title} onChange={(v: string) => setForm({ ...form, title: v })} />
                <Field label="Company" value={form.company} onChange={(v: string) => setForm({ ...form, company: v })} />
                <Field label="Referral URL" value={form.referral_url} onChange={(v: string) => setForm({ ...form, referral_url: v })} />
                <Field label="Source" value={form.source} onChange={(v: string) => setForm({ ...form, source: v })} />
                <Field label="Perks (comma-separated)" value={form.perks} onChange={(v: string) => setForm({ ...form, perks: v })} />
                <ImageField
                  value={form.image_url}
                  apiKey={key}
                  onChange={(url: string) => setForm({ ...form, image_url: url })}
                />
                <label className="flex items-center gap-3 pt-7 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="h-4 w-4 accent-amber-500"
                  />
                  Active listing
                </label>
                <label className="sm:col-span-2">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Description</span>
                  <textarea
                    required
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    rows={4}
                    className="w-full rounded-lg border border-gray-300 px-4 py-3"
                  />
                </label>
              </div>
              <button className="mt-5 rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white">
                {editing ? "Save changes" : "Create job"}
              </button>
            </form>
          </>
        )}

        {/* Applications Tab */}
        {tab === "applications" && (
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-900 text-white">
                <tr>
                  <th className="p-4">Applicant</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Job</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Details</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((a) => (
                  <tr key={a.id} className="border-b border-gray-100">
                    <td className="p-4 font-semibold text-slate-900">{a.applicant_name}</td>
                    <td className="p-4 text-slate-600">{a.applicant_email}</td>
                    <td className="p-4">
                      <span className="text-slate-700">{a.job_title || "—"}</span>
                      {a.job_company && (
                        <span className="ml-1 text-xs text-slate-400">({a.job_company})</span>
                      )}
                    </td>
                    <td className="p-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        a.status === "pending" ? "bg-amber-100 text-amber-700" :
                        a.status === "reviewed" ? "bg-blue-100 text-blue-700" :
                        a.status === "accepted" ? "bg-green-100 text-green-700" :
                        "bg-gray-100 text-gray-500"
                      }`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="p-4 text-slate-500">
                      {new Date(a.created_at).toLocaleDateString()}
                    </td>
                    <td className="p-4">
                      {(a.applicant_message || a.resume_url) && (
                        <div className="max-w-xs text-xs text-slate-500">
                          {a.applicant_message && <p className="truncate">{a.applicant_message}</p>}
                          {a.resume_url && (
                            <a href={a.resume_url} target="_blank" rel="noopener noreferrer" className="text-amber-600 hover:underline">
                              Resume →
                            </a>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {!applications.length && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      No applications yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <input
        required={label !== "Source"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
      />
    </label>
  );
}

function ImageField({
  value,
  apiKey,
  onChange,
}: {
  value: string;
  apiKey: string;
  onChange: (url: string) => void;
}) {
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
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">Image</span>
      {value ? (
        <div className="flex items-center gap-3">
          <img src={value} alt="Job preview" className="h-14 w-24 rounded border border-gray-200 object-cover" />
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); onChange(""); }}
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
        <span className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5">
          {uploading ? <span className="text-sm text-slate-500">Uploading…</span> : <span className="text-sm text-slate-500">Choose image…</span>}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </span>
      )}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}
