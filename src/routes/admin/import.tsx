import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useLang } from "~/lib/i18n";
export const Route = createFileRoute("/admin/import")({ component: ImportPage });

const DEFAULT_DIR = "/home/team/shared";
const inputCls = "rounded-lg border border-slate-300 px-3 py-2 text-sm w-full bg-white";

type FileEntry = { name: string; size: number; path: string };
type Course = { id: string; title: string; is_active: boolean };
type Result = {
  file: string;
  mode: string;
  modulesCreated: number;
  lessonsCreated: number;
  imagesSaved: number;
  errors: string[];
  modules: { title: string; lessons: string[] }[];
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function ImportPage() {
  const { t } = useLang();
  const k = () => sessionStorage.getItem("elevate_admin_key") || "";
  const [dir, setDir] = useState(DEFAULT_DIR);
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [prefix, setPrefix] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [dirError, setDirError] = useState("");
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    setDirError("");
    try {
      const r = await fetch(`/api/admin/import?path=${encodeURIComponent(dir)}`, {
        headers: { "x-api-key": k() },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "list failed");
      setFiles(d.files || []);
    } catch (e) {
      setDirError(t("admin.import.dirError", { msg: e instanceof Error ? e.message : String(e) }));
      setFiles([]);
    }
  };
  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    fetch("/api/admin/courses", { headers: { "x-api-key": k() } })
      .then((r) => r.json())
      .then((d) => setCourses((d.courses || []).filter((c: Course) => c.is_active)))
      .catch(() => setCourses([]));
  }, []);

  const runImport = async (opts: { filePath?: string; fileName?: string; fileBase64?: string }) => {
    if (!courseId) {
      setError(t("admin.import.selectCourseFirst"));
      return;
    }
    if (!opts.filePath && !opts.fileBase64) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const r = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "x-api-key": k(), "content-type": "application/json" },
        body: JSON.stringify({ ...opts, courseId, modulePrefix: prefix }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Import failed");
      setResult(d);
    } catch (e) {
      setError(t("admin.import.failed", { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const modeLabel = (m: string) => {
    if (m === "docx-structured") return t("admin.import.modeStructured");
    if (m === "docx-flat") return t("admin.import.modeFlat");
    if (m === "pdf") return t("admin.import.modePdf");
    return m;
  };

  const courseTitle = (c: Course) => c.title;

  const uploadAndImport = async () => {
    if (!pickedFile) return;
    const b64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const comma = result.indexOf(",");
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(new Error("read failed"));
      reader.readAsDataURL(pickedFile);
    });
    await runImport({ fileName: pickedFile.name, fileBase64: b64 });
  };

  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">{t("admin.import.kicker")}</p>
      <h2 className="mt-2 text-3xl font-bold text-slate-900">{t("admin.import.title")}</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate-500">{t("admin.import.subtitle")}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* LEFT: folder → file list */}
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <p className="text-sm font-bold uppercase tracking-widest text-amber-600">{t("admin.import.fromFolder")}</p>
          <div className="mt-3 flex gap-2">
            <input value={dir} onChange={(e) => setDir(e.target.value)} placeholder={DEFAULT_DIR} className={inputCls} />
            <button
              onClick={refresh}
              disabled={busy}
              className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {t("admin.import.refresh")}
            </button>
          </div>
          {dirError && <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-600">{dirError}</p>}
          <p className="mt-4 text-sm font-semibold text-slate-600">{t("admin.import.files", { n: files.length })}</p>
          {files.length === 0 && !dirError && (
            <p className="mt-2 rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-400">{t("admin.import.noFiles")}</p>
          )}
          <ul className="mt-3 space-y-2">
            {files.map((f) => (
              <li key={f.path} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                <span className="text-amber-600">📄</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">{f.name}</p>
                  <p className="text-xs text-slate-400">{formatBytes(f.size)}</p>
                </div>
                <button
                  onClick={() => runImport({ filePath: f.path })}
                  disabled={busy}
                  className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {busy ? t("admin.import.importing") : t("admin.import.importBtn")}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* RIGHT: direct upload */}
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <p className="text-sm font-bold uppercase tracking-widest text-amber-600">{t("admin.import.uploadTitle")}</p>
          <p className="mt-2 text-sm text-slate-500">{t("admin.import.uploadHint")}</p>
          <input
            ref={fileRef}
            type="file"
            accept=".docx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
            className="hidden"
            onChange={(e) => setPickedFile(e.target.files?.[0] || null)}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={() => fileRef.current?.click()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              {t("admin.import.chooseFile")}
            </button>
            <button
              onClick={uploadAndImport}
              disabled={busy || !pickedFile}
              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-900 hover:bg-amber-400 disabled:opacity-50"
            >
              {busy ? t("admin.import.importing") : t("admin.import.uploadBtn")}
            </button>
          </div>
          <p className="mt-3 truncate text-sm text-slate-600">
            {pickedFile ? `📎 ${pickedFile.name} (${formatBytes(pickedFile.size)})` : t("admin.import.noFileChosen")}
          </p>
        </div>
      </div>

      {/* Settings row: course + prefix */}
      <div className="mt-6 grid gap-6 rounded-2xl bg-white p-6 shadow-sm lg:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-sm font-bold uppercase tracking-widest text-amber-600">{t("admin.import.course")}</label>
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className={inputCls}>
            <option value="">{t("admin.import.coursePlaceholder")}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{courseTitle(c)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold uppercase tracking-widest text-amber-600">{t("admin.import.prefix")}</label>
          <input
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            placeholder={t("admin.import.prefixPlaceholder")}
            className={inputCls}
          />
          <p className="mt-1.5 text-xs text-slate-400">{t("admin.import.prefixHint")}</p>
        </div>
      </div>

      {error && <p className="mt-6 rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}

      {result && (
        <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
          <p className="text-sm font-bold uppercase tracking-widest text-amber-600">{t("admin.import.results")}</p>
          <p className="mt-2 text-sm font-semibold text-slate-700">{t("admin.import.fileName", { name: result.file })}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-3xl font-bold text-slate-900">{result.modulesCreated}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">{t("admin.import.modulesCreated", { n: result.modulesCreated })}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-3xl font-bold text-slate-900">{result.lessonsCreated}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">{t("admin.import.lessonsCreated", { n: result.lessonsCreated })}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-3xl font-bold text-slate-900">{result.imagesSaved}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">{t("admin.import.imagesSaved", { n: result.imagesSaved })}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-3xl font-bold text-slate-900">{result.errors.length}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">{t("admin.import.errors", { n: result.errors.length })}</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-500">{t("admin.import.mode", { mode: modeLabel(result.mode) })}</p>
          {result.errors.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              {result.errors.map((e, i) => (
                <li key={i}>⚠ {e}</li>
              ))}
            </ul>
          )}
          <div className="mt-5">
            <p className="text-sm font-bold text-slate-700">{t("admin.import.modulesList")}</p>
            <ul className="mt-2 space-y-1.5">
              {result.modules.map((m, i) => (
                <li key={i} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700">{m.title}</span>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">{m.lessons.length}</span>
                </li>
              ))}
            </ul>
          </div>
          <a href="/admin/courses" className="mt-5 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800">
            {t("admin.import.goToCourses")}
          </a>
        </div>
      )}
    </>
  );
}
