import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Protected, useAuth } from "~/lib/auth";
import { useLang, pickField } from "~/lib/i18n";
import { DashboardShell } from "~/components/DashboardShell";
import RichTextEditor from "~/components/RichTextEditor";
import { stripHtml } from "~/lib/sanitize-html";

export const Route = createFileRoute("/dashboard/creator")({ component: Page });

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
type CreatorStatus = { status: string; monthly_fee_cents: number };

type Course = {
  id: string; slug?: string | null; title: string; subtitle: string; description: string;
  category: string; price_cents: number; is_active: boolean; image_url: string;
  title_it?: string; subtitle_it?: string; description_it?: string;
  title_en?: string; subtitle_en?: string; description_en?: string;
  sales_link?: string | null;
};

type Lesson = {
  id: string; title: string; description: string; video_url: string; content_text: string;
  pdf_url: string; duration_minutes: number; sort_order: number;
  title_it?: string; description_it?: string; content_text_it?: string;
  title_en?: string; description_en?: string; content_text_en?: string;
};
type Module = {
  id: string; course_id: string; title: string; description: string; sort_order: number;
  lessons: Lesson[]; title_it?: string; description_it?: string; title_en?: string; description_en?: string;
};

type EnrollmentRow = {
  course_title: string; course_title_it?: string; course_title_en?: string;
  student_email: string; status: string; created_at: string;
};

const blankLesson = { title: '', description: '', video_url: '', content_text: '', pdf_url: '', duration_minutes: 0, title_it: '', description_it: '', content_text_it: '', title_en: '', description_en: '', content_text_en: '' };

/* ------------------------------------------------------------------ */
/*  Small shared widgets (LangToggle + UploadField, creator-flavored)  */
/* ------------------------------------------------------------------ */
function LangToggle({ lang, setLang }: { lang: 'it' | 'en'; setLang: (l: 'it' | 'en') => void }) {
  const { t } = useLang();
  const base = 'rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide transition-colors';
  return (
    <div className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-50 p-0.5">
      <button type="button" onClick={() => setLang('it')} className={`${base} ${lang === 'it' ? 'bg-amber-500 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}>{t('admin.courses.tab.it')}</button>
      <button type="button" onClick={() => setLang('en')} className={`${base} ${lang === 'en' ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:text-slate-900'}`}>{t('admin.courses.tab.en')}</button>
    </div>
  );
}

function UploadField({ field, accept, value, onChange, email }: {
  field: 'video_url' | 'pdf_url' | 'image_url'; accept: string; value: string;
  onChange: (v: string) => void; email: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const upload = async (file: File) => {
    setLoading(true); setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('email', email);
      const r = await fetch('/api/creator/upload', { method: 'POST', body });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Upload failed');
      onChange(data.url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Upload failed'); }
    finally { setLoading(false); }
  };
  const placeholder = field === 'image_url' ? 'Image URL' : field === 'video_url' ? 'Video URL (YouTube/Vimeo embed or file)' : 'PDF URL (lesson materials)';
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm" />
        <label className="flex shrink-0 cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          {loading ? 'Uploading…' : '📎 Upload'}
          <input type="file" accept={accept} className="hidden" disabled={loading} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.currentTarget.value = ''; }} />
        </label>
      </div>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page: 3 states (none / pending / active)                           */
/* ------------------------------------------------------------------ */
function Page() {
  const { user } = useAuth();
  const { t } = useLang();
  const [status, setStatus] = useState<CreatorStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const email = user?.email || "";

  const refresh = useCallback(() => {
    if (!email) { setLoading(false); return; }
    fetch(`/api/creator/status?email=${encodeURIComponent(email)}`)
      .then((r) => r.json())
      .then((d) => { if (d.status) setStatus(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [email]);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <Protected>
      <DashboardShell title={t("dash.creator.title")}>
        {loading && (
          <div className="mt-10 flex justify-center py-12">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
          </div>
        )}
        {!loading && (!status || status.status === "none") && <NoneView email={email} onActivated={refresh} />}
        {!loading && status?.status === "pending" && <PendingView email={email} />}
        {!loading && status?.status === "active" && <ActiveView email={email} />}
        {!loading && status?.status === "cancelled" && (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="text-lg font-bold text-slate-900">{t("dash.creator.cancelled.title")}</p>
            <p className="mt-1 text-slate-500">{t("dash.creator.cancelled.desc")}</p>
            <button onClick={async () => {
              await fetch("/api/creator/activate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
              window.open("https://buy.stripe.com/9B628t61MeHB8MZ4j97N60j", "_blank", "noopener");
              refresh();
            }} className="mt-5 rounded-xl bg-amber-500 px-6 py-3 font-bold text-slate-900 hover:bg-amber-400">
              {t("dash.creator.activate")}
            </button>
          </div>
        )}
      </DashboardShell>
    </Protected>
  );
}

/* ------------------------------------------------------------------ */
/*  State A: not a creator yet                                         */
/* ------------------------------------------------------------------ */
function NoneView({ email, onActivated }: { email: string; onActivated: () => void }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activate = async () => {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/creator/activate", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Activation failed");
      // Open the €39 payment link in a new tab (v1: first month + manual renewal).
      window.open(d.payment_link, "_blank", "noopener");
      onActivated();
    } catch (e) { setError(e instanceof Error ? e.message : "Activation failed"); }
    finally { setBusy(false); }
  };
  return (
    <section className="mt-8 overflow-hidden rounded-3xl bg-slate-900 shadow-xl">
      <div className="p-8 sm:p-12">
        <p className="text-sm font-semibold uppercase tracking-widest text-amber-500">{t("dash.creator.none.badge")}</p>
        <h2 className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">{t("dash.creator.none.title")}</h2>
        <p className="mt-3 text-2xl font-black text-amber-400">{t("dash.creator.none.fee")}</p>
        <p className="mt-4 max-w-2xl leading-relaxed text-slate-300">{t("dash.creator.none.desc")}</p>
        <ul className="mt-6 space-y-2 text-sm text-slate-300">
          <li>✓ {t("dash.creator.none.f1")}</li>
          <li>✓ {t("dash.creator.none.f2")}</li>
          <li>✓ {t("dash.creator.none.f3")}</li>
        </ul>
        <button onClick={activate} disabled={busy}
          className="mt-8 rounded-xl bg-amber-500 px-8 py-4 text-base font-bold text-slate-900 shadow-lg shadow-amber-500/25 transition hover:-translate-y-0.5 hover:bg-amber-400 disabled:opacity-60">
          {busy ? "…" : t("dash.creator.activate")}
        </button>
        <p className="mt-4 text-sm text-slate-400">{t("dash.creator.note")}</p>
        {error && <p className="mt-3 rounded-lg bg-red-900/40 p-3 text-sm font-semibold text-red-300">{error}</p>}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  State B: payment under review                                      */
/* ------------------------------------------------------------------ */
function PendingView({ email }: { email: string }) {
  const { t } = useLang();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const PAYMENT_LINK = "https://buy.stripe.com/9B628t61MeHB8MZ4j97N60j";
  const confirm = async () => {
    setBusy(true);
    try {
      await fetch("/api/creator/confirm", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setConfirmed(true);
    } finally { setBusy(false); }
  };
  return (
    <section className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-8 shadow-sm sm:p-10">
      <div className="flex items-start gap-4">
        <span className="text-3xl">⏳</span>
        <div className="flex-1">
          <h2 className="text-2xl font-extrabold text-slate-900">{t("dash.creator.pending.title")}</h2>
          <p className="mt-2 leading-relaxed text-slate-700">{t("dash.creator.pending.desc")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button onClick={confirm} disabled={busy || confirmed}
              className="rounded-xl bg-slate-900 px-6 py-3 font-bold text-white transition hover:bg-slate-700 disabled:opacity-60">
              {confirmed ? "✓" : t("dash.creator.pending.confirm")}
            </button>
            <a href={PAYMENT_LINK} target="_blank" rel="noopener noreferrer"
              className="rounded-xl border-2 border-slate-300 px-6 py-3 font-bold text-slate-700 transition hover:border-slate-400">
              {t("dash.creator.pending.openLink")}
            </a>
          </div>
          {confirmed && (
            <p className="mt-4 rounded-xl bg-green-100 p-3 text-sm font-semibold text-green-800">
              {t("dash.creator.pending.confirmed")}
            </p>
          )}
          {busy && <p className="mt-3 text-sm text-slate-500">{t("dash.creator.loading")}</p>}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  State C: active creator — full dashboard                           */
/* ------------------------------------------------------------------ */
function ActiveView({ email }: { email: string }) {
  const { t, lang } = useLang();
  const [tab, setTab] = useState<"courses" | "enrollments">("courses");
  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [curriculumFor, setCurriculumFor] = useState<Course | null>(null);
  const [editing, setEditing] = useState<Course | null>(null);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState("");

  const loadCourses = useCallback(() => {
    setLoadingCourses(true);
    fetch(`/api/creator/courses?email=${encodeURIComponent(email)}`)
      .then((r) => r.json())
      .then((d) => { setCourses(d.courses || []); setLoadingCourses(false); })
      .catch(() => { setCourses([]); setLoadingCourses(false); });
  }, [email]);
  useEffect(() => { loadCourses(); }, [loadCourses]);

  const remove = async (c: Course) => {
    if (!confirm(t("dash.creator.deleteConfirm"))) return;
    const r = await fetch(`/api/creator/courses/${c.id}`, {
      method: "DELETE", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { setMsg(t("dash.creator.deleted")); loadCourses(); }
    else setMsg(d.error || "Error");
  };

  const toggleActive = async (c: Course) => {
    const r = await fetch(`/api/creator/courses/${c.id}`, {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, is_active: !c.is_active }),
    });
    if (r.ok) loadCourses();
  };

  if (curriculumFor) {
    return (
      <CurriculumBuilder
        course={curriculumFor} email={email}
        onBack={() => { setCurriculumFor(null); loadCourses(); }}
      />
    );
  }

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between">
        <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button onClick={() => setTab("courses")} className={`rounded-lg px-4 py-2 text-sm font-bold transition ${tab === "courses" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            {t("dash.creator.tab.courses")}
          </button>
          <button onClick={() => setTab("enrollments")} className={`rounded-lg px-4 py-2 text-sm font-bold transition ${tab === "enrollments" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            {t("dash.creator.tab.enrollments")}
          </button>
        </div>
        {tab === "courses" && !creating && !editing && (
          <button onClick={() => setCreating(true)} className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-900 transition hover:bg-amber-400">
            {t("dash.creator.addCourse")}
          </button>
        )}
      </div>

      {msg && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm font-semibold text-green-700">{msg}</p>}

      {tab === "courses" && (creating || editing) && (
        <CourseForm
          email={email}
          course={editing}
          onDone={() => { setCreating(false); setEditing(null); setMsg(t("dash.creator.saved")); loadCourses(); }}
          onCancel={() => { setCreating(false); setEditing(null); }}
        />
      )}

      {tab === "courses" && !creating && !editing && (
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          {loadingCourses && (
            <div className="col-span-full flex justify-center py-12">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
            </div>
          )}
          {!loadingCourses && courses.length === 0 && (
            <div className="col-span-full rounded-2xl border-2 border-dashed border-slate-200 p-10 text-center">
              <p className="text-lg font-bold text-slate-900">{t("dash.creator.emptyCourses")}</p>
              <button onClick={() => setCreating(true)} className="mt-4 rounded-xl bg-amber-500 px-6 py-3 font-bold text-slate-900 hover:bg-amber-400">
                {t("dash.creator.addCourse")}
              </button>
            </div>
          )}
          {!loadingCourses && courses.map((c) => (
            <article key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-bold text-slate-900">{pickField(lang, c.title, c.title_it, c.title_en) || c.title}</h3>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${c.is_active ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                  {c.is_active ? t("dash.creator.published") : t("dash.creator.hidden")}
                </span>
              </div>
              {stripHtml(c.description || c.description_it || "") && (
                <p className="mt-2 line-clamp-2 text-sm text-slate-500">{stripHtml(c.description || c.description_it || "")}</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>{(c.price_cents / 100).toFixed(2).replace(/\.00$/, "")} €</span>
                <span>·</span>
                <span>{c.category}</span>
                {c.sales_link && <><span>·</span><a href={c.sales_link} target="_blank" rel="noopener noreferrer" className="font-semibold text-amber-600 hover:underline">link vendita ↗</a></>}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={() => setCurriculumFor(c)} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700">
                  {t("dash.creator.curriculum")}
                </button>
                <button onClick={() => setEditing(c)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  {t("dash.creator.editCourse")}
                </button>
                <button onClick={() => toggleActive(c)} className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${c.is_active ? "border-slate-300 text-slate-600 hover:bg-slate-50" : "border-green-300 text-green-700 hover:bg-green-50"}`}>
                  {c.is_active ? t("dash.creator.hide") : t("dash.creator.publish")}
                </button>
                <button onClick={() => remove(c)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50">
                  {t("dash.creator.deleteCourse")}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === "enrollments" && <EnrollmentsTab email={email} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Course create/edit form                                            */
/* ------------------------------------------------------------------ */
function CourseForm({ email, course, onDone, onCancel }: {
  email: string; course: Course | null; onDone: () => void; onCancel: () => void;
}) {
  const { t } = useLang();
  const [lang, setLang] = useState<"it" | "en">("it");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [form, setForm] = useState<any>({
    title_it: course?.title_it || course?.title || "",
    subtitle_it: course?.subtitle_it || course?.subtitle || "",
    description_it: course?.description_it || course?.description || "",
    title_en: course?.title_en || "",
    subtitle_en: course?.subtitle_en || "",
    description_en: course?.description_en || "",
    category: course?.category || "digital_marketing",
    price_cents: course?.price_cents || 0,
    image_url: course?.image_url || "",
    sales_link: course?.sales_link || "",
    is_active: course ? course.is_active : true,
  });
  const set = (k: string, v: unknown) => setForm((f: any) => ({ ...f, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = lang === "it" ? form.title_it : form.title_en;
    if (!String(title).trim()) { setErr(t("dash.creator.form.titleRequired")); return; }
    setBusy(true); setErr("");
    const body: Record<string, unknown> = {
      email, category: form.category, price_cents: Number(form.price_cents) || 0,
      is_active: form.is_active, image_url: form.image_url,
      sales_link: form.sales_link ? String(form.sales_link) : "",
    };
    if (lang === "it") {
      body.title = form.title_it; body.subtitle = form.subtitle_it; body.description = form.description_it;
      body.title_it = form.title_it; body.subtitle_it = form.subtitle_it; body.description_it = form.description_it;
    } else {
      body.title = form.title_en; body.subtitle = form.subtitle_en; body.description = form.description_en;
      body.title_en = form.title_en; body.subtitle_en = form.subtitle_en; body.description_en = form.description_en;
    }
    const url = course ? `/api/creator/courses/${course.id}` : "/api/creator/courses";
    const r = await fetch(url, {
      method: course ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) onDone(); else setErr(d.error || "Error");
  };

  return (
    <form onSubmit={save} className="mt-6 grid gap-4 rounded-2xl bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold uppercase tracking-widest text-amber-600">{t("dash.creator.form.title")}</p>
        <LangToggle lang={lang} setLang={setLang} />
      </div>

      {lang === "it" ? (
        <>
          <input required placeholder="Titolo (IT)" value={form.title_it} onChange={(e) => set("title_it", e.target.value)} className="rounded-lg border px-3 py-2" />
          <input placeholder="Sottotitolo (IT)" value={form.subtitle_it} onChange={(e) => set("subtitle_it", e.target.value)} className="rounded-lg border px-3 py-2" />
          <RichTextEditor value={form.description_it} onChange={(html) => set("description_it", html)} placeholder="Descrizione (IT) — scrivi il testo e usa la barra per il formato" />
        </>
      ) : (
        <>
          <input required placeholder="Title (EN)" value={form.title_en} onChange={(e) => set("title_en", e.target.value)} className="rounded-lg border px-3 py-2" />
          <input placeholder="Subtitle (EN)" value={form.subtitle_en} onChange={(e) => set("subtitle_en", e.target.value)} className="rounded-lg border px-3 py-2" />
          <RichTextEditor value={form.description_en} onChange={(html) => set("description_en", html)} placeholder="Description (EN) — write the text and use the toolbar for formatting" />
        </>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.form.category")}</label>
          <select value={form.category} onChange={(e) => set("category", e.target.value)} className="w-full rounded-lg border px-3 py-2">
            <option value="digital_marketing">Digital Marketing</option>
            <option value="soft_skills">Soft Skills</option>
            <option value="beauty">Beauty & Aesthetics</option>
            <option value="sales">Sales</option>
            <option value="leadership">Leadership</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.form.price")}</label>
          <input type="number" min={0} value={form.price_cents} onChange={(e) => set("price_cents", e.target.value)} className="w-full rounded-lg border px-3 py-2" />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.form.image")}</label>
        <UploadField field="image_url" accept="image/*" value={form.image_url} onChange={(v) => set("image_url", v)} email={email} />
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.form.salesLink")}</label>
        <input placeholder="https://…" value={form.sales_link} onChange={(e) => set("sales_link", e.target.value)} className="w-full rounded-lg border px-3 py-2" />
        <p className="mt-1 text-xs text-slate-400">{t("dash.creator.form.salesLinkHint")}</p>
      </div>

      <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
        {t("dash.creator.published")}
      </label>

      {err && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{err}</p>}

      <div className="flex gap-3">
        <button type="submit" disabled={busy} className="rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-slate-900 hover:bg-amber-400 disabled:opacity-60">
          {busy ? "…" : t("dash.creator.save")}
        </button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-slate-300 px-6 py-2.5 font-bold text-slate-600 hover:bg-slate-50">
          {t("dash.creator.cancel")}
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/*  Curriculum builder (2 columns: modules left, lessons right)        */
/* ------------------------------------------------------------------ */
function CurriculumBuilder({ course, email, onBack }: { course: Course; email: string; onBack: () => void }) {
  const { t, lang } = useLang();
  const [modules, setModules] = useState<Module[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [newModuleTitle, setNewModuleTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  // Lesson editor state
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [lessonLang, setLessonLang] = useState<"it" | "en">("it");
  const [lessonForm, setLessonForm] = useState<any>(blankLesson);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`/api/creator/courses/${course.id}/modules?email=${encodeURIComponent(email)}`)
      .then((r) => r.json())
      .then((d) => {
        const mods = d.modules || [];
        setModules(mods);
        setSelectedId((prev) => prev ?? mods[0]?.id ?? null);
        setLoading(false);
      })
      .catch(() => { setModules([]); setLoading(false); });
  }, [course.id, email]);
  useEffect(() => { load(); }, [load]);

  const selected = modules.find((m) => m.id === selectedId) || null;

  const addModule = async () => {
    if (!newModuleTitle.trim()) return;
    setBusy(true);
    const r = await fetch(`/api/creator/courses/${course.id}/modules`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, title: newModuleTitle.trim() }),
    });
    setBusy(false);
    if (r.ok) { setNewModuleTitle(""); load(); }
    else setMsg(t("dash.creator.errGeneric"));
  };

  const removeModule = async (m: Module) => {
    if (!confirm(t("dash.creator.deleteModuleConfirm"))) return;
    const r = await fetch(`/api/creator/modules/${m.id}`, {
      method: "DELETE", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (r.ok) { setSelectedId((prev) => (prev === m.id ? null : prev)); load(); }
    else setMsg(t("dash.creator.errGeneric"));
  };

  const openNewLesson = () => {
    setEditingLesson(null);
    setLessonForm(blankLesson);
    setLessonLang("it");
    setShowLessonForm(true);
  };
  const openEditLesson = (l: Lesson) => {
    setEditingLesson(l);
    setLessonForm({ ...blankLesson, ...l, title: l.title, description: l.description, content_text: l.content_text });
    setLessonLang(l.title_it || l.description_it || l.content_text_it ? "it" : "en");
    setShowLessonForm(true);
  };

  const saveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const title = lessonLang === "it" ? lessonForm.title_it : lessonForm.title_en;
    if (!String(title).trim()) { setMsg(t("dash.creator.form.titleRequired")); return; }
    setBusy(true);
    const body: Record<string, unknown> = {
      email,
      title: title,
      duration_minutes: Number(lessonForm.duration_minutes) || 0,
      video_url: lessonForm.video_url,
      pdf_url: lessonForm.pdf_url,
    };
    if (lessonLang === "it") {
      body.title_it = lessonForm.title_it; body.description_it = lessonForm.description_it;
      body.content_text_it = lessonForm.content_text_it;
      body.description = lessonForm.description_it; body.content_text = lessonForm.content_text_it;
    } else {
      body.title_en = lessonForm.title_en; body.description_en = lessonForm.description_en;
      body.content_text_en = lessonForm.content_text_en;
      body.description = lessonForm.description_en; body.content_text = lessonForm.content_text_en;
    }
    const url = editingLesson
      ? `/api/creator/lessons/${editingLesson.id}`
      : `/api/creator/modules/${selected.id}/lessons`;
    const r = await fetch(url, {
      method: editingLesson ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (r.ok) { setShowLessonForm(false); load(); }
    else { const d = await r.json().catch(() => ({})); setMsg(d.error || t("dash.creator.errGeneric")); }
  };

  const removeLesson = async (l: Lesson) => {
    if (!confirm(t("dash.creator.deleteLessonConfirm"))) return;
    const r = await fetch(`/api/creator/lessons/${l.id}`, {
      method: "DELETE", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (r.ok) load(); else setMsg(t("dash.creator.errGeneric"));
  };

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button onClick={onBack} className="text-sm font-bold text-slate-500 hover:text-amber-600">← {t("dash.creator.back")}</button>
          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">{pickField(lang, course.title, course.title_it, course.title_en) || course.title}</h2>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${course.is_active ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
          {course.is_active ? t("dash.creator.published") : t("dash.creator.hidden")}
        </span>
      </div>
      {msg && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{msg}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[300px_1fr]">
        {/* Left: modules */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.modules")}</p>
          {loading && <p className="mt-3 text-sm text-slate-400">{t("dash.creator.loading")}</p>}
          <ul className="mt-3 space-y-2">
            {!loading && modules.length === 0 && <li className="text-sm text-slate-400">{t("dash.creator.emptyModules")}</li>}
            {modules.map((m, i) => (
              <li key={m.id}>
                <div className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${selectedId === m.id ? "border-amber-400 bg-amber-50" : "border-slate-200 hover:border-slate-300"}`}>
                  <button onClick={() => setSelectedId(m.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-bold text-slate-800">{i + 1}. {m.title}</span>
                    <span className="block text-xs text-slate-400">{m.lessons?.length || 0} {t("dash.creator.lessons")}</span>
                  </button>
                  <button onClick={() => removeModule(m)} title={t("dash.creator.deleteCourse")} className="shrink-0 text-xs text-red-400 hover:text-red-600">✕</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <input value={newModuleTitle} onChange={(e) => setNewModuleTitle(e.target.value)}
              placeholder={t("dash.creator.moduleTitle")}
              className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm" />
            <button onClick={addModule} disabled={busy} className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-60">
              {t("dash.creator.addModule")}
            </button>
          </div>
        </div>

        {/* Right: lessons of selected module */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {!selected && <p className="py-10 text-center text-sm text-slate-400">{t("dash.creator.selectModule")}</p>}
          {selected && !showLessonForm && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.lessons")}</p>
                <button onClick={openNewLesson} className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-amber-400">
                  {t("dash.creator.addLesson")}
                </button>
              </div>
              {selected.lessons.length === 0 && (
                <p className="mt-6 rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">{t("dash.creator.emptyLessons")}</p>
              )}
              <ul className="mt-4 space-y-2">
                {selected.lessons.map((l, i) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-800">{i + 1}. {pickField(lang, l.title, l.title_it, l.title_en) || l.title}</p>
                      <p className="text-xs text-slate-400">
                        {l.duration_minutes ? `${l.duration_minutes} min` : ""}{l.video_url ? " · 🎬" : ""}{l.pdf_url ? " · 📄" : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button onClick={() => openEditLesson(l)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                        {t("dash.creator.editCourse")}
                      </button>
                      <button onClick={() => removeLesson(l)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50">✕</button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {selected && showLessonForm && (
            <form onSubmit={saveLesson} className="grid gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-widest text-amber-600">
                  {editingLesson ? t("dash.creator.editLesson") : t("dash.creator.addLesson")}
                </p>
                <LangToggle lang={lessonLang} setLang={setLessonLang} />
              </div>
              {lessonLang === "it" ? (
                <>
                  <input required placeholder="Titolo lezione (IT)" value={lessonForm.title_it} onChange={(e) => setLessonForm({ ...lessonForm, title_it: e.target.value })} className="rounded-lg border px-3 py-2" />
                  <input placeholder="Descrizione breve (IT)" value={lessonForm.description_it} onChange={(e) => setLessonForm({ ...lessonForm, description_it: e.target.value })} className="rounded-lg border px-3 py-2" />
                  <RichTextEditor value={lessonForm.content_text_it} onChange={(html) => setLessonForm({ ...lessonForm, content_text_it: html })} placeholder="Contenuto lezione (IT) — opzionale" minHeight="110px" />
                </>
              ) : (
                <>
                  <input required placeholder="Lesson title (EN)" value={lessonForm.title_en} onChange={(e) => setLessonForm({ ...lessonForm, title_en: e.target.value })} className="rounded-lg border px-3 py-2" />
                  <input placeholder="Short description (EN)" value={lessonForm.description_en} onChange={(e) => setLessonForm({ ...lessonForm, description_en: e.target.value })} className="rounded-lg border px-3 py-2" />
                  <RichTextEditor value={lessonForm.content_text_en} onChange={(html) => setLessonForm({ ...lessonForm, content_text_en: html })} placeholder="Lesson content (EN) — optional" minHeight="110px" />
                </>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.duration")}</label>
                  <input type="number" min={0} value={lessonForm.duration_minutes} onChange={(e) => setLessonForm({ ...lessonForm, duration_minutes: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.videoUrl")}</label>
                <UploadField field="video_url" accept="video/*" value={lessonForm.video_url} onChange={(v) => setLessonForm({ ...lessonForm, video_url: v })} email={email} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">{t("dash.creator.pdfUrl")}</label>
                <UploadField field="pdf_url" accept=".pdf,application/pdf" value={lessonForm.pdf_url} onChange={(v) => setLessonForm({ ...lessonForm, pdf_url: v })} email={email} />
              </div>
              <div className="flex gap-3">
                <button type="submit" disabled={busy} className="rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-slate-900 hover:bg-amber-400 disabled:opacity-60">
                  {busy ? "…" : t("dash.creator.save")}
                </button>
                <button type="button" onClick={() => setShowLessonForm(false)} className="rounded-xl border border-slate-300 px-6 py-2.5 font-bold text-slate-600 hover:bg-slate-50">
                  {t("dash.creator.cancel")}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Enrollments tab                                                    */
/* ------------------------------------------------------------------ */
function EnrollmentsTab({ email }: { email: string }) {
  const { t, lang } = useLang();
  const [rows, setRows] = useState<EnrollmentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/creator/enrollments?email=${encodeURIComponent(email)}`)
      .then((r) => r.json())
      .then((d) => { setRows(d.enrollments || []); setLoading(false); })
      .catch(() => { setRows([]); setLoading(false); });
  }, [email]);

  return (
    <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {loading && (
        <div className="flex justify-center py-12">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
        </div>
      )}
      {!loading && rows.length === 0 && (
        <p className="p-10 text-center text-sm text-slate-500">{t("dash.creator.emptyEnrollments")}</p>
      )}
      {!loading && rows.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-widest text-slate-500">
            <tr>
              <th className="px-5 py-3 font-bold">{t("dash.creator.student")}</th>
              <th className="px-5 py-3 font-bold">{t("dash.creator.courseCol")}</th>
              <th className="px-5 py-3 font-bold">{t("dash.creator.status")}</th>
              <th className="px-5 py-3 font-bold">{t("dash.creator.date")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => (
              <tr key={i} className="hover:bg-slate-50">
                <td className="px-5 py-3 font-semibold text-slate-800">{r.student_email}</td>
                <td className="px-5 py-3 text-slate-600">{pickField(lang, r.course_title, r.course_title_it, r.course_title_en)}</td>
                <td className="px-5 py-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${r.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                    {r.status === 'active' ? t("dash.student.status.active") : t("dash.student.status.pending")}
                  </span>
                </td>
                <td className="px-5 py-3 text-slate-500">{new Date(r.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
