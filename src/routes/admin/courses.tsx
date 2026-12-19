import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { SILVER_LINKS, SILVER_DEFAULT_LINK, BRONZE_PAYMENT_LINK, GOLD_PAYMENT_LINK } from '~/lib/payments';
import RichTextEditor from '~/components/RichTextEditor';
import RichText from '~/components/RichText';
import { useLang } from '~/lib/i18n';
import { slugify } from '~/lib/slugify';
import { stripHtml } from '~/lib/sanitize-html';
export const Route = createFileRoute('/admin/courses')({ component: Courses });

type C = {
  id: string; slug?: string | null; title: string; subtitle: string; description: string; category: string;
  price_cents: number; is_active: boolean; sort_order: number; image_url: string;
  video_url: string; pdf_url: string; pdf_urls: string[] | string; gallery_images: string;
  title_it?: string; subtitle_it?: string; description_it?: string; video_url_it?: string; pdf_urls_it?: string[] | string;
  title_en?: string; subtitle_en?: string; description_en?: string; image_url_en?: string;
  extra_content_text?: string; extra_content_text_it?: string; extra_content_text_en?: string; extra_pdf_urls?: string[] | string; course_images?: string[] | string;
};
const blank = { slug: '', title: '', subtitle: '', description: '', category: 'digital_marketing', price_cents: 0, is_active: true, sort_order: 0, image_url: '', video_url: '', pdf_url: '', pdf_urls: [] as string[], gallery_images: '[]', title_it: '', subtitle_it: '', description_it: '', video_url_it: '', pdf_urls_it: [] as string[], title_en: '', subtitle_en: '', description_en: '', image_url_en: '', extra_content_text: '', extra_content_text_it: '', extra_content_text_en: '', extra_pdf_urls: [] as string[], course_images: [] as string[] };

function silverLinkFor(course: C): string {
  return SILVER_LINKS[course.id] ?? SILVER_DEFAULT_LINK;
}
function parsePdfUrls(raw: string[] | string | undefined): string[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try { const p = JSON.parse(raw); if (Array.isArray(p)) return p; } catch { /* ignore */ }
  }
  return [];
}

type Review = { id: string; student_name: string; rating: number; text: string; created_at: string };
type Lesson = { id: string; title: string; description: string; video_url: string; content_text: string; pdf_url: string; duration_minutes: number; sort_order: number; title_it?: string; description_it?: string; content_text_it?: string; title_en?: string; description_en?: string; content_text_en?: string };
type Module = { id: string; course_id: string; title: string; description: string; sort_order: number; lessons: Lesson[]; title_it?: string; description_it?: string; title_en?: string; description_en?: string };
const blankLesson = { title: '', description: '', video_url: '', content_text: '', pdf_url: '', duration_minutes: 0, title_it: '', description_it: '', content_text_it: '', title_en: '', description_en: '', content_text_en: '' };

function UploadField({ field, accept, value, onChange, k }: {
  field: 'video_url' | 'pdf_url' | 'image_url'; accept: string; value: string;
  onChange: (v: string) => void; k: () => string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const upload = async (file: File) => {
    setLoading(true); setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const r = await fetch('/api/admin/upload', { method: 'POST', headers: { 'x-api-key': k() }, body });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Upload failed');
      onChange(data.url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Upload failed'); }
    finally { setLoading(false); }
  };
  const placeholder = field === 'image_url' ? 'Image URL' : field === 'video_url' ? 'Video URL (YouTube/Vimeo embed or file)' : 'PDF URL (lesson materials)';
  return (
    <div className="flex gap-2">
      <input placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm" />
      <label className="flex shrink-0 cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
        {loading ? 'Uploading…' : '📎 Upload'}
        <input type="file" accept={accept} className="hidden" disabled={loading} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.currentTarget.value = ''; }} />
      </label>
      {error && <span className="self-center text-xs text-red-600">{error}</span>}
    </div>
  );
}

/** Multi-PDF uploader: uploads several PDFs, appends their URLs to the list,
 *  and lets the admin remove entries. Used for the Bronze "Self-Study PDF" pack. */
function PdfMultiUpload({ value, onChange, k, max }: { value: string[]; onChange: (v: string[]) => void; k: () => string; max?: number }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const uploadMany = async (files: FileList | null) => {
    if (!files || !files.length) return;
    if (max !== undefined && value.length + files.length > max) {
      setError(`Massimo ${max} PDF. Rimuovi qualcuno prima di aggiungerne altri.`);
      return;
    }
    setLoading(true); setError('');
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const body = new FormData();
        body.append('file', file);
        const r = await fetch('/api/admin/upload', { method: 'POST', headers: { 'x-api-key': k() }, body });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Upload failed');
        urls.push(data.url);
      } catch (e) {
        setError(`Errore su "${file.name}": ${e instanceof Error ? e.message : 'upload failed'}`);
      }
    }
    if (urls.length) onChange([...value, ...urls]);
    setLoading(false);
  };
  const remove = (url: string) => onChange(value.filter((u) => u !== url));
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center gap-2">
        <label className="flex shrink-0 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
          {loading ? 'Caricamento…' : '📎 Upload PDF multipli'}
          <input type="file" accept=".pdf,application/pdf" multiple className="hidden" disabled={loading}
            onChange={(e) => { uploadMany(e.target.files); e.currentTarget.value = ''; }} />
        </label>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
      {value.length > 0 && (
        <ul className="mt-3 space-y-2">
          {value.map((url, i) => (
            <li key={url + i} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
              <span className="text-amber-600">📄</span>
              <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700 hover:text-amber-700">{url.split('/').pop()}</a>
              <button type="button" onClick={() => remove(url)} title="Rimuovi PDF" className="text-xs text-red-500 hover:text-red-700">✕</button>
            </li>
          ))}
        </ul>
      )}
      {value.length === 0 && <p className="mt-2 text-xs text-slate-400">Nessun PDF caricato. Carica uno o più PDF che verranno inviati via email con il piano Bronze.</p>}
    </div>
  );
}

/** Image gallery uploader (course_images): up to 3 slots, each with its own
 *  UploadField (image/*) + preview + remove button. Language-neutral (shared
 *  across IT/EN), like the extra PDFs. */
function CourseImagesUpload({ value, onChange, k }: { value: string[]; onChange: (v: string[]) => void; k: () => string }) {
  const { t } = useLang();
  const [error, setError] = useState('');
  const addSlot = () => {
    if (value.length >= 3) { setError(t('admin.courses.imagesError')); return; }
    setError('');
    onChange([...value, '']);
  };
  const removeAt = (i: number) => onChange(value.filter((_, idx) => idx !== i));
  const setAt = (i: number, v: string) => {
    const next = [...value];
    next[i] = v;
    onChange(next);
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{t('admin.courses.imagesMax')}</p>
        <button type="button" onClick={addSlot}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100">
          + {t('admin.courses.imagesAdd')} ({value.length}/3)
        </button>
      </div>
      {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
      {value.length === 0 && <p className="mt-2 text-xs text-slate-400">{t('admin.courses.imagesEmpty')}</p>}
      {value.length > 0 && (
        <ul className="mt-3 space-y-3">
          {value.map((url, i) => (
            <li key={i} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-2">
                <UploadField field="image_url" accept="image/*" value={url || ''} onChange={(v) => setAt(i, v)} k={k} />
                <button type="button" onClick={() => removeAt(i)} title={t('admin.courses.imagesRemove')}
                  className="shrink-0 rounded-lg border border-red-200 px-2.5 py-2 text-xs font-bold text-red-500 transition hover:bg-red-50">x</button>
              </div>
              {url && <img src={url} alt={`course image ${i + 1}`} className="mt-2 max-h-28 rounded-lg border border-slate-200 object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
function CurriculumBuilder({ course, k, onBack }: { course: C; k: () => string; onBack: () => void }) {
  const { t } = useLang();
  const [modules, setModules] = useState<Module[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [newLesson, setNewLesson] = useState<any>(blankLesson);
  const [lessonLang, setLessonLang] = useState<'it' | 'en'>('it');
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true);
    return fetch(`/api/admin/courses/${course.id}/modules`, { headers: { 'x-api-key': k() } })
      .then((r) => r.json())
      .then((d) => {
        const mods = d.modules || [];
        setModules(mods);
        setSelectedId((prev) => prev ?? mods[0]?.id ?? null);
      })
      .catch(() => setModules([]))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [course.id]);

  const selected = modules.find((m) => m.id === selectedId) || null;

  const addModule = async () => {
    if (!newModuleTitle.trim()) return;
    setBusy(true);
    const r = await fetch(`/api/admin/courses/${course.id}/modules`, {
      method: 'POST', headers: { 'x-api-key': k(), 'content-type': 'application/json' },
      body: JSON.stringify({ title: newModuleTitle.trim() }),
    });
    setBusy(false);
    if (r.ok) { setNewModuleTitle(''); await load(); }
    else setMsg('Could not create module');
  };

  const moveModule = async (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= modules.length) return;
    const a = modules[idx], b = modules[next];
    setBusy(true);
    await Promise.all([
      fetch(`/api/admin/modules/${a.id}`, { method: 'PUT', headers: { 'x-api-key': k(), 'content-type': 'application/json' }, body: JSON.stringify({ sort_order: b.sort_order }) }),
      fetch(`/api/admin/modules/${b.id}`, { method: 'PUT', headers: { 'x-api-key': k(), 'content-type': 'application/json' }, body: JSON.stringify({ sort_order: a.sort_order }) }),
    ]);
    setBusy(false);
    await load();
  };

  const mergeModule = async (m: Module, i: number) => {
    if (i === 0) return;
    const above = modules[i - 1];
    const title = m.title_it || m.title || m.title_en || '';
    const aboveTitle = above.title_it || above.title || above.title_en || '';
    if (!confirm(t('admin.courses.mergeConfirm', { title, above: aboveTitle }))) return;
    setBusy(true);
    const r = await fetch(`/api/admin/modules/${m.id}/merge`, { method: 'POST', headers: { 'x-api-key': k() } });
    setBusy(false);
    if (r.ok) {
      setMsg(t('admin.courses.mergeDone', { title }));
      if (selectedId === m.id) setSelectedId(null);
      await load();
    } else {
      const d = await r.json().catch(() => ({}));
      setMsg(`${t('admin.courses.mergeFailed')}${d.error ? `: ${d.error}` : ''}`);
    }
  };
  const mergeLesson = async (m: Module, i: number) => {
    if (i === 0) return;
    const l = m.lessons[i];
    const above = m.lessons[i - 1];
    const title = l.title_it || l.title || l.title_en || '';
    const aboveTitle = above.title_it || above.title || above.title_en || '';
    if (!confirm(t('admin.courses.mergeLessonConfirm', { title, above: aboveTitle }))) return;
    setBusy(true);
    const r = await fetch(`/api/admin/modules/${m.id}/lessons/${l.id}/merge`, { method: 'POST', headers: { 'x-api-key': k() } });
    setBusy(false);
    if (r.ok) {
      setMsg(t('admin.courses.mergeLessonDone', { title }));
      await load();
    } else {
      const d = await r.json().catch(() => ({}));
      setMsg(`${t('admin.courses.mergeLessonFailed')}${d.error ? `: ${d.error}` : ''}`);
    }
  };

  const renameModule = async (m: Module) => {
    const title = prompt('Module title', m.title);
    const titleIt = prompt('Module title (IT) — lascia vuoto per non modificare', m.title_it || '');
    const titleEn = prompt('Module title (EN) — leave empty to keep current', m.title_en || '');
    const body: Record<string, string> = {};
    if (title && title.trim() && title !== m.title) body.title = title.trim();
    if (titleIt !== null && titleIt.trim() !== (m.title_it || '')) body.title_it = titleIt.trim();
    if (titleEn !== null && titleEn.trim() !== (m.title_en || '')) body.title_en = titleEn.trim();
    if (Object.keys(body).length) {
      await fetch(`/api/admin/modules/${m.id}`, { method: 'PUT', headers: { 'x-api-key': k(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
      await load();
    }
  };

  const deleteModule = async (m: Module) => {
    if (!confirm(`Delete module "${m.title}" and all its lessons?`)) return;
    await fetch(`/api/admin/modules/${m.id}`, { method: 'DELETE', headers: { 'x-api-key': k() } });
    if (selectedId === m.id) setSelectedId(null);
    await load();
  };

  const saveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const titleOk = lessonLang === 'it' ? (newLesson.title_it || '').trim() : (newLesson.title_en || '').trim();
    if (!titleOk) { setMsg('Titolo richiesto (title is required)'); return; }
    setBusy(true);
    const url = editingLessonId ? `/api/admin/lessons/${editingLessonId}` : `/api/admin/modules/${selected.id}/lessons`;
    // Send only the ACTIVE language's fields (plus shared fields). COALESCE on the
    // API keeps the other language's fields untouched, and IT mirrors into the
    // legacy base columns (title/description/content_text) so every legacy read
    // path keeps working. EN never writes base columns.
    const body: Record<string, unknown> = {
      video_url: newLesson.video_url,
      pdf_url: newLesson.pdf_url,
      duration_minutes: Number(newLesson.duration_minutes) || 0,
    };
    if (lessonLang === 'it') {
      body.title_it = newLesson.title_it;
      body.description_it = newLesson.description_it;
      body.content_text_it = newLesson.content_text_it;
      body.title = newLesson.title_it;
      body.description = newLesson.description_it;
      body.content_text = newLesson.content_text_it;
    } else {
      body.title_en = newLesson.title_en;
      body.description_en = newLesson.description_en;
      body.content_text_en = newLesson.content_text_en;
      if (!editingLessonId) body.title = newLesson.title_en || ''; // POST requires a base title
    }
    const r = await fetch(url, {
      method: editingLessonId ? 'PUT' : 'POST',
      headers: { 'x-api-key': k(), 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (r.ok) { setNewLesson(blankLesson); setEditingLessonId(null); setLessonLang('it'); setMsg(editingLessonId ? 'Lesson updated' : 'Lesson created'); await load(); }
    else setMsg('Could not save lesson');
  };

  const editLesson = (l: Lesson) => {
    setEditingLessonId(l.id);
    const hasIt = !!(l.content_text_it && String(l.content_text_it).trim());
    const hasEn = !!(l.content_text_en && String(l.content_text_en).trim());
    // Auto-select the tab that actually has content so the owner immediately
    // sees the real text. IT is canonical; base content is surfaced on the IT
    // tab (it gets mirrored back into base on save).
    setLessonLang(hasIt ? 'it' : hasEn ? 'en' : 'it');
    setNewLesson({
      title: l.title_it || l.title || '', description: l.description_it || l.description || '',
      video_url: l.video_url || '', content_text: l.content_text_it || l.content_text || '', pdf_url: l.pdf_url || '',
      duration_minutes: l.duration_minutes || 0,
      title_it: l.title_it || l.title || '', description_it: l.description_it || l.description || '', content_text_it: l.content_text_it || l.content_text || '',
      title_en: l.title_en || '', description_en: l.description_en || '', content_text_en: l.content_text_en || '',
    });
  };

  const moveLesson = async (m: Module, idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= m.lessons.length) return;
    const a = m.lessons[idx], b = m.lessons[next];
    setBusy(true);
    await Promise.all([
      fetch(`/api/admin/lessons/${a.id}`, { method: 'PUT', headers: { 'x-api-key': k(), 'content-type': 'application/json' }, body: JSON.stringify({ sort_order: b.sort_order }) }),
      fetch(`/api/admin/lessons/${b.id}`, { method: 'PUT', headers: { 'x-api-key': k(), 'content-type': 'application/json' }, body: JSON.stringify({ sort_order: a.sort_order }) }),
    ]);
    setBusy(false);
    await load();
  };

  const deleteLesson = async (l: Lesson) => {
    if (!confirm(`Delete lesson "${l.title}"?`)) return;
    await fetch(`/api/admin/lessons/${l.id}`, { method: 'DELETE', headers: { 'x-api-key': k() } });
    if (editingLessonId === l.id) { setEditingLessonId(null); setNewLesson(blankLesson); }
    await load();
  };

  const inputCls = 'rounded-lg border px-3 py-2 text-sm w-full';

  return (
    <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold text-slate-900">Curriculum — {course.title_it || course.title || course.title_en}</h3>
          <p className="text-sm text-slate-500">Manage course modules and lessons.</p>
        </div>
        <button onClick={onBack} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">← Torna ai corsi</button>
      </div>
      {msg && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{msg}</p>}
      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* LEFT: modules */}
        <div className="rounded-xl border border-slate-200 p-4">
          <p className="text-sm font-bold uppercase tracking-widest text-amber-600">Modules</p>
          <div className="mt-3 flex gap-2">
            <input value={newModuleTitle} onChange={(e) => setNewModuleTitle(e.target.value)} placeholder="New module title" className={inputCls} />
            <button onClick={addModule} disabled={busy} className="shrink-0 rounded-lg bg-amber-500 px-3 py-2 text-sm font-bold text-slate-900 hover:bg-amber-400">+</button>
          </div>
          <div className="mt-3 space-y-2">
            {modules.map((m, i) => (
              <div key={m.id} className={`flex items-center gap-2 rounded-lg border p-2 ${selectedId === m.id ? 'border-amber-400 bg-amber-50' : 'border-slate-200'}`}>
                <button onClick={() => setSelectedId(m.id)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold text-slate-800">{m.title_it || m.title || m.title_en}</span>
                  <span className="text-xs text-slate-400">{m.lessons.length} lessons</span>
                </button>
                <button onClick={() => moveModule(i, -1)} disabled={busy || i === 0} className="text-slate-400 hover:text-amber-600 disabled:opacity-30">↑</button>
                <button onClick={() => moveModule(i, 1)} disabled={busy || i === modules.length - 1} className="text-slate-400 hover:text-amber-600 disabled:opacity-30">↓</button>
                {i > 0 && (
                  <button onClick={() => mergeModule(m, i)} disabled={busy} className="text-xs text-slate-400 hover:text-amber-600 disabled:opacity-30" title={t('admin.courses.mergeIntoAbove')} aria-label={t('admin.courses.mergeIntoAbove')}>⤴</button>
                )}
                <button onClick={() => renameModule(m)} className="text-xs text-slate-400 hover:text-amber-600" title="Rinomina">✎</button>
                <button onClick={() => deleteModule(m)} className="text-xs text-red-400 hover:text-red-600" title="Elimina">✕</button>
              </div>
            ))}
            {loading && modules.length === 0 && <p className="text-sm text-slate-400">Caricamento curriculum…</p>}
            {!loading && modules.length === 0 && <p className="text-sm text-slate-400">No modules yet. Add one!</p>}
          </div>
        </div>
        {/* RIGHT: lessons of selected module */}
        <div className="rounded-xl border border-slate-200 p-4">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-400">Caricamento curriculum…</p>
          ) : !selected ? (
            <p className="py-8 text-center text-sm text-slate-400">Select or create a module to manage its lessons.</p>
          ) : (
            <>
              <p className="text-sm font-bold uppercase tracking-widest text-amber-600">Lessons — {selected.title_it || selected.title || selected.title_en}</p>
              <div className="mt-3 space-y-2">
                {selected.lessons.map((l, i) => {
                  const titlePick = l.title_it || l.title || l.title_en || '(lezione senza titolo)';
                  const bodyPick = l.content_text_it || l.content_text || l.content_text_en || '';
                  const hasText = !!bodyPick;
                  const plain = stripHtml(bodyPick);
                  return (
                    <details key={l.id} className="group rounded-lg border border-slate-200 bg-white">
                      <summary className="flex cursor-pointer list-none items-center gap-2 p-2 [&::-webkit-details-marker]:hidden">
                        <span className="shrink-0 text-xs text-slate-400 transition-transform group-open:rotate-90">▸</span>
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800">{titlePick}</span>
                          <span className="text-xs text-slate-400">{l.duration_minutes > 0 ? `${l.duration_minutes} min · ` : ''}{l.video_url ? '🎬 ' : ''}{l.pdf_url ? '📄 ' : ''}</span>
                        </div>
                        {hasText && (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700" title="Il corpo del testo della lezione è caricato (IT o EN)">
                            ✓ testo presente
                          </span>
                        )}
                        <span className="flex shrink-0 items-center gap-1" onClick={(e) => e.preventDefault()}>
                          <button onClick={() => moveLesson(selected, i, -1)} disabled={busy || i === 0} className="text-slate-400 hover:text-amber-600 disabled:opacity-30">↑</button>
                          <button onClick={() => moveLesson(selected, i, 1)} disabled={busy || i === selected.lessons.length - 1} className="text-slate-400 hover:text-amber-600 disabled:opacity-30">↓</button>
                          <button onClick={() => mergeLesson(selected, i)} disabled={busy || i === 0} className="text-xs text-slate-400 hover:text-amber-600 disabled:opacity-30" title={t('admin.courses.mergeLessonIntoAbove')} aria-label={t('admin.courses.mergeLessonIntoAbove')}>⤴</button>
                          <button onClick={() => editLesson(l)} className="text-xs text-slate-400 hover:text-amber-600">✎</button>
                          <button onClick={() => deleteLesson(l)} className="text-xs text-red-400 hover:text-red-600">✕</button>
                        </span>
                      </summary>
                      <div className="border-t border-slate-100 px-3 py-2 text-xs leading-relaxed text-slate-600">
                        {hasText ? (
                          plain ? (
                            <RichText html={bodyPick} className="whitespace-pre-line" />
                          ) : (
                            <em className="text-slate-400">(contenuto non testuale)</em>
                          )
                        ) : (
                          <em className="text-slate-400">Nessun testo nel corpo della lezione.</em>
                        )}
                      </div>
                    </details>
                  );
                })}
                {selected.lessons.length === 0 && <p className="text-sm text-slate-400">No lessons in this module yet.</p>}
              </div>
              <form onSubmit={saveLesson} className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-slate-700">{editingLessonId ? 'Edit lesson' : 'New lesson'}</p>
                  <LangToggle lang={lessonLang} setLang={setLessonLang} />
                </div>
                {lessonLang === 'it' ? (
                  <>
                <input required placeholder="Titolo lezione (IT)" value={newLesson.title_it || ''} onChange={(e) => setNewLesson({ ...newLesson, title_it: e.target.value })} className={inputCls} />
                <input placeholder="Descrizione breve (IT)" value={newLesson.description_it || ''} onChange={(e) => setNewLesson({ ...newLesson, description_it: e.target.value })} className={inputCls} />
                  </>
                ) : (
                  <>
                <input required placeholder={t('admin.courses.lessonTitleEn')} value={newLesson.title_en || ''} onChange={(e) => setNewLesson({ ...newLesson, title_en: e.target.value })} className={inputCls} />
                <input placeholder={t('admin.courses.lessonDescEn')} value={newLesson.description_en || ''} onChange={(e) => setNewLesson({ ...newLesson, description_en: e.target.value })} className={inputCls} />
                  </>
                )}
                <UploadField field="video_url" accept="video/*" value={newLesson.video_url} onChange={(v) => setNewLesson({ ...newLesson, video_url: v })} k={k} />
                {lessonLang === 'it' ? (
                <RichTextEditor
                  value={newLesson.content_text_it || ''}
                  onChange={(html) => setNewLesson({ ...newLesson, content_text_it: html })}
                  placeholder="Contenuto lezione (IT) — testo formattato: grassetto, elenchi, link..."
                  minHeight="140px"
                />
                ) : (
                <RichTextEditor
                  value={newLesson.content_text_en || ''}
                  onChange={(html) => setNewLesson({ ...newLesson, content_text_en: html })}
                  placeholder={t('admin.courses.lessonContentEn')}
                  minHeight="140px"
                />
                )}
                <UploadField field="pdf_url" accept=".pdf,application/pdf" value={newLesson.pdf_url} onChange={(v) => setNewLesson({ ...newLesson, pdf_url: v })} k={k} />
                <input type="number" min="0" placeholder="Durata (minuti)" value={newLesson.duration_minutes || ''} onChange={(e) => setNewLesson({ ...newLesson, duration_minutes: Number(e.target.value) })} className={inputCls} />
                <div className="flex gap-2">
                  <button disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800">{editingLessonId ? 'Save lesson' : 'Add lesson'}</button>
                  {editingLessonId && <button type="button" onClick={() => { setEditingLessonId(null); setNewLesson(blankLesson); }} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Annulla</button>}
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Direct Stripe payment links per tier, with a copy-to-clipboard button. */
function DirectLinks({ course }: { course: C }) {
  const [copied, setCopied] = useState<string | null>(null);
  const links: { tier: string; url: string }[] = [
    { tier: '🥈 Silver', url: silverLinkFor(course) },
    { tier: '🥉 Bronze', url: BRONZE_PAYMENT_LINK },
    { tier: '🥇 Gold', url: GOLD_PAYMENT_LINK },
  ];
  const copy = async (label: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback for non-secure contexts
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(label);
    setTimeout(() => setCopied((c) => (c === label ? null : c)), 1500);
  };
  return (
    <div className="space-y-1.5">
      {links.map((l) => (
        <div key={l.tier} className="flex items-center gap-1.5">
          <span className="w-24 shrink-0 text-xs font-bold text-slate-600">{l.tier}</span>
          <button onClick={() => copy(l.tier, l.url)} title={l.url}
            className="shrink-0 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 hover:bg-amber-100">
            {copied === l.tier ? '✓ Copiato' : 'Copia link'}
          </button>
        </div>
      ))}
    </div>
  );
}

function ReviewsManager({ course, k, onBack }: { course: C; k: () => string; onBack: () => void }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [name, setName] = useState('');
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const base = `/api/courses/${course.id}/reviews`;
  const load = () => fetch(base).then((r) => r.json()).then((d) => setReviews(d.reviews || []));
  useEffect(load, [course.id]);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(''); setErr('');
    if (!name.trim() || !text.trim()) { setErr('Name and text are required'); return; }
    const r = await fetch(base, { method: 'POST', headers: { 'x-api-key': k(), 'content-type': 'application/json' }, body: JSON.stringify({ student_name: name.trim(), rating, text: text.trim() }) });
    if (r.ok) { setMsg('Recensione aggiunta'); setName(''); setText(''); setRating(5); load(); }
    else { const d = await r.json().catch(() => ({})); setErr(d.error || 'Could not add review'); }
  };
  const remove = async (id: string) => {
    if (!confirm('Eliminare questa recensione?')) return;
    setErr('');
    const r = await fetch(`${base}?id=${id}`, { method: 'DELETE', headers: { 'x-api-key': k() } });
    if (r.ok) load(); else setErr('Could not delete review');
  };
  return (
    <div>
      <button onClick={onBack} className="mb-4 text-sm font-semibold text-amber-700 hover:text-amber-800">&larr; Torna ai corsi</button>
      <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">Content</p>
      <h2 className="mt-2 text-3xl font-bold text-slate-900">Recensioni studenti — {course.title_it || course.title || course.title_en}</h2>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-3 text-sm font-bold uppercase tracking-widest text-amber-600">Aggiungi recensione</p>
          <form onSubmit={add} className="space-y-3 rounded-2xl bg-white p-6 shadow-sm">
            <input placeholder="Nome studente" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" />
            <select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="w-full rounded-lg border px-3 py-2 text-sm">
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}{'☆'.repeat(5 - n)} ({n}/5)</option>)}
            </select>
            <textarea placeholder="Testo della recensione" value={text} onChange={(e) => setText(e.target.value)} rows={3} className="w-full rounded-lg border px-3 py-2 text-sm" />
            <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white">Aggiungi</button>
            {msg && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{msg}</p>}
            {err && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{err}</p>}
          </form>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold uppercase tracking-widest text-amber-600">Recensioni esistenti ({reviews.length})</p>
          <ul className="space-y-3">
            {reviews.map((rv) => (
              <li key={rv.id} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-bold text-slate-900">{rv.student_name}</span>
                  <button onClick={() => remove(rv.id)} className="text-sm font-semibold text-red-600 hover:text-red-700">Elimina</button>
                </div>
                <p className="mt-1 text-sm text-amber-500">{'★'.repeat(rv.rating)}{'☆'.repeat(5 - rv.rating)}</p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{rv.text}</p>
              </li>
            ))}
            {reviews.length === 0 && <li className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Nessuna recensione per questo corso.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
function LangToggle({ lang, setLang }: { lang: 'it' | 'en'; setLang: (l: 'it' | 'en') => void }) {
  const { t } = useLang();
  const base = 'rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide transition-colors';
  const opts: { id: 'it' | 'en'; label: string; on: string }[] = [
    { id: 'it', label: t('admin.courses.tab.it'), on: 'bg-amber-500 text-slate-900' },
    { id: 'en', label: t('admin.courses.tab.en'), on: 'bg-emerald-600 text-white' },
  ];
  return (
    <div className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-50 p-0.5">
      {opts.map((o) => (
        <button key={o.id} type="button" onClick={() => setLang(o.id)} className={`${base} ${lang === o.id ? o.on : 'text-slate-500 hover:text-slate-900'}`}>{o.label}</button>
      ))}
    </div>
  );
}
function Courses() {
  const { t } = useLang();
  const k = () => sessionStorage.getItem('elevate_admin_key') || '';
  const [items, setItems] = useState<C[]>([]);
  const [form, setForm] = useState<any>(blank);
  const [formLang, setFormLang] = useState<'it' | 'en'>('it');
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [curriculumFor, setCurriculumFor] = useState<C | null>(null);
  const [reviewsFor, setReviewsFor] = useState<C | null>(null);

  const load = () => fetch('/api/admin/courses', { headers: { 'x-api-key': k() } }).then((r) => r.json()).then((d) => setItems(d.courses || []));
  useEffect(load, []);

  /** Populate the form from a course row. IT is canonical: base values are
   *  surfaced on the IT tab (and mirrored back into base on save), so legacy
   *  base-only courses never look "lost" and new IT-created courses are
   *  complete in both storage paths. */
  const loadCourseIntoForm = (c: C) => {
    const itTitle = c.title_it || c.title || '';
    const itSub = c.subtitle_it || c.subtitle || '';
    const itDesc = c.description_it || c.description || '';
    const itPdfs = parsePdfUrls(c.pdf_urls_it).length ? c.pdf_urls_it : c.pdf_urls;
    setForm({
      ...c,
      title: itTitle, subtitle: itSub, description: itDesc,
      pdf_urls: itPdfs,
      title_it: itTitle, subtitle_it: itSub, description_it: itDesc,
      pdf_urls_it: itPdfs,
      title_en: c.title_en || '', subtitle_en: c.subtitle_en || '', description_en: c.description_en || '',
      image_url_en: c.image_url_en || '',
    });
    setFormLang(c.description_it ? 'it' : c.description_en ? 'en' : 'it');
  };
  const resetForm = () => { setForm(blank); setEditing(null); setFormLang('it'); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formLang === 'it' && !(form.title_it || '').trim()) { setMsg('Titolo richiesto (title is required)'); return; }
    const url = editing ? `/api/admin/courses/${editing}` : '/api/admin/courses';
    // Send only the ACTIVE language's fields (plus shared fields). COALESCE on
    // the API keeps the other language's fields untouched, and IT mirrors into
    // the legacy base columns (title/subtitle/description/pdf_urls) so every
    // legacy read path keeps working. EN never writes base columns.
    const body: Record<string, unknown> = {
      slug: form.slug,
      category: form.category,
      price_cents: form.price_cents,
      is_active: form.is_active,
      sort_order: form.sort_order,
      image_url: form.image_url,
      video_url: form.video_url,
      pdf_url: form.pdf_url,
      gallery_images: form.gallery_images,
      extra_content_text_it: form.extra_content_text_it,
      extra_content_text_en: form.extra_content_text_en,
      extra_pdf_urls: parsePdfUrls(form.extra_pdf_urls),
      course_images: parsePdfUrls(form.course_images),
    };
    if (formLang === 'it') {
      body.title_it = form.title_it;
      body.subtitle_it = form.subtitle_it;
      body.description_it = form.description_it;
      body.video_url_it = form.video_url_it;
      body.pdf_urls_it = parsePdfUrls(form.pdf_urls_it);
      body.extra_content_text = form.extra_content_text_it; // mirror → legacy base
      body.title = form.title_it;
      body.subtitle = form.subtitle_it;
      body.description = form.description_it;
      body.pdf_urls = parsePdfUrls(form.pdf_urls_it);
    } else {
      body.title_en = form.title_en;
      body.subtitle_en = form.subtitle_en;
      body.description_en = form.description_en;
      body.image_url_en = form.image_url_en;
      if (!editing) body.title = form.title_en || ''; // POST requires a base title
    }
    const r = await fetch(url, {
      method: editing ? 'PUT' : 'POST',
      headers: { 'x-api-key': k(), 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (r.ok) { setMsg(editing ? 'Course updated' : 'Course created'); resetForm(); load(); }
    else setMsg('Could not save course');
  };

  const remove = async (id: string) => {
    if (!confirm('Deactivate this course?')) return;
    await fetch(`/api/admin/courses/${id}`, { method: 'DELETE', headers: { 'x-api-key': k() } });
    load();
  };

  if (curriculumFor) return <CurriculumBuilder course={curriculumFor} k={k} onBack={() => setCurriculumFor(null)} />;
  if (reviewsFor) return <ReviewsManager course={reviewsFor} k={k} onBack={() => setReviewsFor(null)} />;

  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">Content</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-900">Courses</h2>
        </div>
        <button onClick={resetForm} className="rounded-lg bg-amber-500 px-4 py-2 font-bold">Add Course</button>
      </div>
      {msg && <p className="mt-4 rounded-lg bg-green-50 p-3 text-green-700">{msg}</p>}
      <form onSubmit={save} className="mt-6 grid gap-3 rounded-2xl bg-white p-6 shadow-sm md:grid-cols-2">
        <div className="flex items-center justify-between md:col-span-2">
          <p className="text-sm font-bold uppercase tracking-widest text-amber-600">Course details</p>
          <LangToggle lang={formLang} setLang={setFormLang} />
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">{t('admin.course.slug')}</label>
          <input placeholder={t('admin.course.slugPlaceholder')} value={form.slug || ''} onChange={(e) => setForm({ ...form, slug: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
        </div>
        {formLang === 'it' ? (
          <>
        <input required placeholder="Titolo (IT)" value={form.title_it || ''} onChange={(e) => { const v = e.target.value; setForm({ ...form, title_it: v }); if (!editing && !form.slug) setForm({ ...form, title_it: v, slug: slugify(v) }); }} className="rounded-lg border px-3 py-2" />
        <input placeholder="Sottotitolo (IT)" value={form.subtitle_it || ''} onChange={(e) => setForm({ ...form, subtitle_it: e.target.value })} className="rounded-lg border px-3 py-2" />
        <RichTextEditor
          value={form.description_it || ''}
          onChange={(html) => setForm({ ...form, description_it: html })}
          placeholder="Descrizione (IT) — scrivi il testo e usa la barra per il formato"
          minHeight="140px"
          className="md:col-span-2"
        />
          </>
        ) : (
          <>
        <input placeholder={t('admin.courses.titleEn')} value={form.title_en || ''} onChange={(e) => setForm({ ...form, title_en: e.target.value })} className="rounded-lg border px-3 py-2" />
        <input placeholder={t('admin.courses.subtitleEn')} value={form.subtitle_en || ''} onChange={(e) => setForm({ ...form, subtitle_en: e.target.value })} className="rounded-lg border px-3 py-2" />
        <RichTextEditor
          value={form.description_en || ''}
          onChange={(html) => setForm({ ...form, description_en: html })}
          placeholder={t('admin.courses.descriptionEn')}
          minHeight="140px"
          className="md:col-span-2"
        />
          </>
        )}
        <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-lg border px-3 py-2">
          <option value="team_building">Team building</option>
          <option value="vendita_servizi">Vendita servizi</option>
          <option value="digital_marketing">Digital marketing</option>
        </select>
        <input type="number" step="0.01" placeholder="Price (€)" value={(form.price_cents / 100) || ''} onChange={(e) => setForm({ ...form, price_cents: Math.round(Number(e.target.value) * 100) })} className="rounded-lg border px-3 py-2" />
        <input type="number" placeholder="Sort order" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} className="rounded-lg border px-3 py-2" />
        <UploadField field="image_url" accept="image/*" value={form.image_url} onChange={(v) => setForm({ ...form, image_url: v })} k={k} />
        {formLang === 'en' && (
          <div className="md:col-span-2">
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-slate-500">{t('admin.courses.imageEn')}</p>
            <UploadField field="image_url" accept="image/*" value={form.image_url_en || ''} onChange={(v) => setForm({ ...form, image_url_en: v })} k={k} />
          </div>
        )}
        {formLang === 'it' ? (
          <UploadField field="video_url" accept="video/*" value={form.video_url_it || ''} onChange={(v) => setForm({ ...form, video_url_it: v })} k={k} />
        ) : null}
        <UploadField field="pdf_url" accept=".pdf,application/pdf" value={form.pdf_url} onChange={(v) => setForm({ ...form, pdf_url: v })} k={k} />
        <div className="md:col-span-2">
          <p className="mb-2 text-sm font-bold uppercase tracking-widest text-amber-600">{formLang === 'it' ? 'Course PDFs (IT) — piano Bronze Self-Study' : 'Course PDFs (EN)'}</p>
          {formLang === 'it' ? (
            <PdfMultiUpload value={parsePdfUrls(form.pdf_urls_it)} onChange={(v) => setForm({ ...form, pdf_urls_it: v })} k={k} />
          ) : null}
        </div>
        <textarea placeholder='Gallery image URLs (JSON array)' value={form.gallery_images || '[]'} onChange={(e) => setForm({ ...form, gallery_images: e.target.value })} className="rounded-lg border px-3 py-2 md:col-span-2" />
        <div className="rounded-xl border-2 border-amber-200 bg-amber-50/40 p-4 md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-amber-600">📦 {t('admin.courses.extraTitle')}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('admin.courses.extraDesc')}</p>
            </div>
            <LangToggle lang={formLang} setLang={setFormLang} />
          </div>
          <div className="mt-3 space-y-3">
            {formLang === 'it' ? (
              <RichTextEditor
                value={form.extra_content_text_it || ''}
                onChange={(html) => setForm({ ...form, extra_content_text_it: html })}
                placeholder={t('admin.courses.extraTextIt')}
                minHeight="120px"
              />
            ) : (
              <RichTextEditor
                value={form.extra_content_text_en || ''}
                onChange={(html) => setForm({ ...form, extra_content_text_en: html })}
                placeholder={t('admin.courses.extraTextEn')}
                minHeight="120px"
              />
            )}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-500">{t('admin.courses.extraPdfs')}</p>
              <PdfMultiUpload value={parsePdfUrls(form.extra_pdf_urls)} onChange={(v) => setForm({ ...form, extra_pdf_urls: v })} k={k} max={5} />
            </div>
          </div>
        </div>
        <div className="rounded-xl border-2 border-amber-200 bg-amber-50/40 p-4 md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold uppercase tracking-widest text-amber-600">🖼️ {t('admin.courses.imagesTitle')}</p>
            <p className="text-xs text-slate-500">{t('admin.courses.imagesDesc')}</p>
          </div>
          <div className="mt-3">
            <CourseImagesUpload value={parsePdfUrls(form.course_images)} onChange={(v) => setForm({ ...form, course_images: v })} k={k} />
          </div>
        </div>
        {form.pdf_url && <div className="md:col-span-2"><a href={form.pdf_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-amber-700 hover:text-amber-800">{'📄 View PDF'}</a></div>}
        {form.image_url && <div className="md:col-span-2"><img src={form.image_url} alt="Preview" className="max-h-32 rounded-lg border object-cover" onError={(e) => (e.target as any).style.display = 'none'} /></div>}
        {form.image_url_en && <div className="md:col-span-2"><img src={form.image_url_en} alt="EN Preview" className="max-h-32 rounded-lg border object-cover" onError={(e) => (e.target as any).style.display = 'none'} /></div>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
        <button className="rounded-lg bg-slate-900 px-4 py-2 font-bold text-white">{editing ? 'Update' : 'Create'} course</button>
      </form>
      <div className="mt-6 overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b text-slate-500">
            <tr><th className="p-4">Title</th><th>Category</th><th>Price</th><th>Status</th><th>Direct Links</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="border-b">
                <td className="p-4 font-semibold">{c.title_it || c.title || c.title_en}<span className="block text-xs font-normal text-slate-400">/courses/{c.slug || '—'}</span></td>
                <td>{c.category}</td>
                <td>€{(c.price_cents / 100).toFixed(2)}</td>
                <td>{c.is_active ? 'Active' : 'Inactive'}</td>
                <td className="p-4">
                  <DirectLinks course={c} />
                </td>
                <td className="space-x-3">
                  <button className="font-bold text-amber-700" onClick={() => setCurriculumFor(c)}>Curriculum</button>
                  <button className="text-amber-700" onClick={() => setReviewsFor(c)}>Reviews</button>
                  <button className="text-amber-700" onClick={() => { setEditing(c.id); loadCourseIntoForm(c); }}>Edit</button>
                  <button className="text-red-600" onClick={() => remove(c.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
