import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";

export const Route = createFileRoute("/admin/messages")({ component: AdminMessages });

type Message = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  read: boolean;
  marketing_consent: boolean;
  created_at: string;
};

function AdminMessages() {
  const { t } = useLang();
  const [messages, setMessages] = useState<Message[]>([]);
  const [unread, setUnread] = useState(0);
  const [selected, setSelected] = useState<Message | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const key = () => sessionStorage.getItem("elevate_admin_key") || "";

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/admin/messages", { headers: { "x-api-key": key() } });
      if (!r.ok) throw new Error("Unable to load messages");
      const d = await r.json();
      setMessages(d.messages || []);
      setUnread(d.unread ?? 0);
      setError("");
    } catch (e: any) {
      setError(e.message || "Unable to load messages");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markRead = async (m: Message) => {
    const r = await fetch("/api/admin/messages", {
      method: "PUT",
      headers: { "x-api-key": key(), "content-type": "application/json" },
      body: JSON.stringify({ id: m.id, read: true }),
    });
    if (r.ok) {
      setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      if (selected?.id === m.id) setSelected({ ...selected, read: true });
      window.dispatchEvent(new Event("elevate:unread-changed"));
    }
  };

  const remove = async (m: Message) => {
    if (!confirm(t("admin.messages.confirmDelete", { name: m.name }))) return;
    const r = await fetch("/api/admin/messages", {
      method: "DELETE",
      headers: { "x-api-key": key(), "content-type": "application/json" },
      body: JSON.stringify({ id: m.id }),
    });
    if (r.ok) {
      const wasUnread = !m.read;
      setMessages((cur) => cur.filter((x) => x.id !== m.id));
      if (wasUnread) setUnread((u) => Math.max(0, u - 1));
      setSelected(null);
      window.dispatchEvent(new Event("elevate:unread-changed"));
    }
  };

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">{t("admin.messages.inbox")}</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-900">{t("admin.messages.title")}</h2>
        </div>
        <span className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-slate-900">
          {t("admin.messages.unread", { n: unread })}
        </span>
      </div>

      {error && (
        <p className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
      )}

      <div className="mt-6 overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-900 text-white">
            <tr>
              <th className="p-4">{t("admin.messages.col.name")}</th>
              <th className="p-4">{t("admin.messages.col.email")}</th>
              <th className="p-4">{t("admin.messages.col.subject")}</th>
              <th className="p-4">{t("admin.messages.col.consent")}</th>
              <th className="p-4">{t("admin.messages.col.date")}</th>
              <th className="p-4">{t("admin.messages.col.status")}</th>
              <th className="p-4">{t("admin.messages.col.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {messages.map((m) => (
              <tr
                key={m.id}
                className={`cursor-pointer border-b border-gray-100 transition-colors hover:bg-amber-50 ${
                  !m.read ? "bg-amber-50/60" : ""
                }`}
                onClick={() => setSelected(m)}
              >
                <td className="p-4 font-semibold text-slate-900">{m.name}</td>
                <td className="p-4 text-slate-600">{m.email}</td>
                <td className="max-w-[220px] p-4">
                  <span className="block truncate text-slate-700">{m.subject}</span>
                </td>
                <td className="p-4">
                  {m.marketing_consent ? (
                    <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                      {t("admin.messages.consentYes")}
                    </span>
                  ) : (
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-500">
                      {t("admin.messages.consentNo")}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap p-4 text-slate-500">{fmtDate(m.created_at)}</td>
                <td className="p-4">
                  {m.read ? (
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-500">
                      {t("admin.messages.read")}
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                      {t("admin.messages.unreadLabel")}
                    </span>
                  )}
                </td>
                <td className="p-4" onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-3 whitespace-nowrap">
                    {!m.read && (
                      <button
                        onClick={() => markRead(m)}
                        className="font-semibold text-amber-600 hover:underline"
                      >
                        {t("admin.messages.markRead")}
                      </button>
                    )}
                    <button onClick={() => remove(m)} className="font-semibold text-red-600 hover:underline">
                      {t("admin.messages.delete")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && !messages.length && (
              <tr>
                <td colSpan={7} className="p-10 text-center text-slate-500">
                  {t("admin.messages.empty")}
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={7} className="p-10 text-center text-slate-400">
                  {t("admin.messages.loading")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Detail modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">{t("admin.messages.detail")}</p>
                <h3 className="mt-1 text-2xl font-bold text-slate-900">{selected.subject}</h3>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-full border border-gray-200 px-3 py-1 text-sm text-slate-500 hover:bg-gray-50"
              >
                ✕
              </button>
            </div>

            <div className="mt-6 space-y-4 border-b border-gray-100 pb-6 text-sm">
              <div className="flex items-center gap-8">
                <p className="text-slate-500">
                  <span className="font-semibold text-slate-900">{t("admin.messages.from")}</span> {selected.name}
                </p>
                <a href={`mailto:${selected.email}`} className="text-amber-600 hover:underline">
                  {selected.email}
                </a>
              </div>
              <p className="text-slate-500">
                <span className="font-semibold text-slate-900">{t("admin.messages.date")}</span> {fmtDate(selected.created_at)}
              </p>
              <span
                className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                  selected.read ? "bg-gray-100 text-gray-500" : "bg-amber-100 text-amber-700"
                }`}
              >
                {selected.read ? t("admin.messages.read") : t("admin.messages.unreadLabel")}
              </span>
              <span
                className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                  selected.marketing_consent ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                }`}
              >
                {selected.marketing_consent ? t("admin.messages.consentYes") : t("admin.messages.consentNo")}
              </span>
            </div>

            <p className="mt-6 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-700">
              {selected.message}
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 pt-6">
              {!selected.read && (
                <button
                  onClick={() => markRead(selected)}
                  className="rounded-lg border border-amber-500 bg-amber-50 px-5 py-2.5 font-semibold text-amber-700 hover:bg-amber-100"
                >
                  {t("admin.messages.markRead")}
                </button>
              )}
              <a
                href={`mailto:${selected.email}?subject=Re: ${encodeURIComponent(selected.subject)}`}
                className="rounded-lg bg-slate-900 px-5 py-2.5 font-semibold text-white hover:bg-slate-800"
              >
                {t("admin.messages.reply")}
              </a>
              <button
                onClick={() => remove(selected)}
                className="rounded-lg bg-red-600 px-5 py-2.5 font-semibold text-white hover:bg-red-700"
              >
                {t("admin.messages.delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
