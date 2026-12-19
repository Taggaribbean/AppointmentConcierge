import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useLang } from "~/lib/i18n";

export const Route = createFileRoute("/admin/media-kit")({ component: MediaKitPage });

type KitFile = {
  id: string;
  filename: string;
  original_name: string;
  file_type: string;
  size_bytes: number;
  created_at: string;
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function MediaKitPage() {
  const { t } = useLang();
  const k = () => sessionStorage.getItem("elevate_admin_key") || "";
  const [files, setFiles] = useState<KitFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [picked, setPicked] = useState<File[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    try {
      const r = await fetch("/api/admin/media-kit", { headers: { "x-api-key": k() } });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setFiles(d.files || []);
    } catch {
      setError(t("admin.mediaKit.error"));
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPicked(e.target.files ? [...e.target.files] : []);
  };

  const upload = async () => {
    if (picked.length === 0) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const fd = new FormData();
      for (const f of picked) fd.append("files", f, f.name);
      const r = await fetch("/api/admin/media-kit", {
        method: "POST",
        headers: { "x-api-key": k() },
        body: fd,
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || t("admin.mediaKit.error"));
      setNotice(t("admin.mediaKit.uploaded"));
      setPicked([]);
      if (fileRef.current) fileRef.current.value = "";
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("admin.mediaKit.error"));
    } finally {
      setBusy(false);
    }
  };

  const del = async (f: KitFile) => {
    setDeletingId(f.id);
    setError("");
    setNotice("");
    try {
      const r = await fetch("/api/admin/media-kit", {
        method: "DELETE",
        headers: { "x-api-key": k(), "Content-Type": "application/json" },
        body: JSON.stringify({ id: f.id }),
      });
      if (!r.ok) throw new Error(t("admin.mediaKit.error"));
      setNotice(t("admin.mediaKit.deleted"));
      refresh();
    } catch {
      setError(t("admin.mediaKit.error"));
    } finally {
      setDeletingId("");
    }
  };

  const inputCls =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white";

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold text-slate-900">{t("admin.mediaKit.title")}</h1>
      <p className="mt-1 text-sm text-slate-500">{t("admin.mediaKit.subtitle")}</p>

      {notice && (
        <div className="mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {notice}
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Upload card */}
      <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="font-bold text-slate-900">{t("admin.mediaKit.uploadTitle")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("admin.mediaKit.uploadHint")}</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".pdf,.png"
            onChange={onPick}
            className={inputCls}
          />
          <button
            onClick={upload}
            disabled={busy || picked.length === 0}
            className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? t("admin.mediaKit.uploading") : t("admin.mediaKit.uploadBtn")}
          </button>
        </div>
        {picked.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            {t("admin.mediaKit.files", { n: picked.length })} —{" "}
            {picked.map((f) => f.name).join(", ")}
          </p>
        )}
      </div>

      {/* Files table */}
      <div className="mt-5 rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="font-bold text-slate-900">{t("admin.mediaKit.files", { n: files.length })}</h2>
        {files.length === 0 ? (
          <div className="mt-4 rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
            {t("admin.mediaKit.noFiles")}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200">
                <tr>
                  <th className="pb-3 font-semibold text-slate-600">{t("admin.mediaKit.col.name")}</th>
                  <th className="pb-3 font-semibold text-slate-600">{t("admin.mediaKit.col.type")}</th>
                  <th className="pb-3 font-semibold text-slate-600">{t("admin.mediaKit.col.size")}</th>
                  <th className="pb-3 font-semibold text-slate-600">{t("admin.mediaKit.col.added")}</th>
                  <th className="pb-3" />
                </tr>
              </thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id} className="border-b border-gray-100">
                    <td className="py-3 font-medium text-slate-700">{f.original_name}</td>
                    <td className="py-3 uppercase text-slate-500">{f.file_type}</td>
                    <td className="py-3 text-slate-500">{formatBytes(f.size_bytes)}</td>
                    <td className="py-3 text-slate-500">
                      {new Date(f.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => del(f)}
                        disabled={deletingId === f.id}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        {deletingId === f.id ? t("admin.mediaKit.deleting") : t("admin.mediaKit.delete")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
