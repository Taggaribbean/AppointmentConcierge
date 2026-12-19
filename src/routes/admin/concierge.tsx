// Admin — coda "Concierge": richieste di connessione assistita ("Ti connettiamo noi").
// Elenca pending/in_progress con dati studio e permette di avanzare lo stato.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/admin/concierge")({ component: ConciergeAdmin });

interface ConnectRequest {
  id: string;
  whatsapp_number: string;
  instagram_handle: string;
  notes: string | null;
  status: "pending" | "in_progress" | "done" | "rejected";
  created_at: string;
  studio_name: string;
  email: string;
  phone: string | null;
  first_name: string;
  last_name: string;
}

const STATUS_LABEL: Record<ConnectRequest["status"], string> = {
  pending: "In attesa",
  in_progress: "In lavorazione",
  done: "Completata",
  rejected: "Respinta",
};

const STATUS_CLS: Record<ConnectRequest["status"], string> = {
  pending: "bg-orange-100 text-orange-700",
  in_progress: "bg-blue-100 text-blue-700",
  done: "bg-green-100 text-green-700",
  rejected: "bg-slate-200 text-slate-600",
};

const NEXT: Partial<Record<ConnectRequest["status"], ConnectRequest["status"][]>> = {
  pending: ["in_progress", "rejected"],
  in_progress: ["done", "rejected"],
};

function ConciergeAdmin() {
  const [requests, setRequests] = useState<ConnectRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [busy, setBusy] = useState<string | null>(null);

  const key = () => sessionStorage.getItem("elevate_admin_key") || "";

  const load = () => {
    setLoading(true);
    fetch("/api/admin/studio-connect-requests", { headers: { "x-api-key": key() } })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok) throw new Error(d?.error || `Errore ${r.status}`);
        setRequests(d.requests);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const setStatus = async (id: string, status: ConnectRequest["status"]) => {
    setBusy(id);
    setError("");
    try {
      const r = await fetch(`/api/admin/studio-connect-requests/${id}`, {
        method: "PATCH",
        headers: { "x-api-key": key(), "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => null);
        throw new Error(d?.error || `Errore ${r.status}`);
      }
      setRequests((prev) => prev.map((x) => (x.id === id ? { ...x, status } : x)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const visible = filter === "open" ? requests.filter((r) => r.status === "pending" || r.status === "in_progress") : requests;

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">Concierge</p>
      <h2 className="mt-2 text-3xl font-bold text-slate-900">Richieste connessione</h2>
      <p className="mt-1 text-sm text-slate-500">
        I titolari che hanno scelto “Ti connettiamo noi”: contattali per completare la
        configurazione Meta dietro le quinte.
      </p>
      <div className="mt-4 flex gap-2">
        <button
          onClick={() => setFilter("open")}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${filter === "open" ? "bg-amber-500 text-slate-950" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
        >
          Aperte ({requests.filter((r) => r.status === "pending" || r.status === "in_progress").length})
        </button>
        <button
          onClick={() => setFilter("all")}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${filter === "all" ? "bg-amber-500 text-slate-950" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
        >
          Tutte ({requests.length})
        </button>
      </div>
      {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {loading ? (
        <p className="py-10 text-center text-slate-400">Caricamento…</p>
      ) : visible.length === 0 ? (
        <p className="mt-6 rounded-xl bg-white p-8 text-center text-sm text-slate-500">
          Nessuna richiesta {filter === "open" ? "aperta" : ""}. Le nuove richieste dei titolari
          appariranno qui.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {visible.map((r) => (
            <li key={r.id} className="rounded-xl bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-slate-900">
                  {r.studio_name}{" "}
                  <span className="font-normal text-slate-500">
                    — {r.first_name} {r.last_name}
                  </span>
                </p>
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLS[r.status]}`}>
                  {STATUS_LABEL[r.status]}
                </span>
                <span className="ml-auto text-xs text-slate-400">
                  {new Date(r.created_at).toLocaleString("it-IT")}
                </span>
              </div>
              <div className="mt-2 grid gap-1 text-sm text-slate-600 sm:grid-cols-2">
                <p>
                  <span className="font-semibold">Email:</span> {r.email}
                </p>
                <p>
                  <span className="font-semibold">Telefono:</span> {r.phone ?? "—"}
                </p>
                <p>
                  <span className="font-semibold">WhatsApp:</span> {r.whatsapp_number}
                </p>
                <p>
                  <span className="font-semibold">Instagram:</span> {r.instagram_handle || "—"}
                </p>
              </div>
              {r.notes && (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                  {r.notes}
                </p>
              )}
              {NEXT[r.status] && (
                <div className="mt-3 flex gap-2">
                  {NEXT[r.status]!.map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatus(r.id, s)}
                      disabled={busy === r.id}
                      className={`rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                        s === "done"
                          ? "bg-green-600 text-white hover:bg-green-500"
                          : s === "rejected"
                            ? "bg-slate-200 text-slate-700 hover:bg-slate-300"
                            : "bg-amber-500 text-slate-950 hover:bg-amber-400"
                      }`}
                    >
                      {busy === r.id ? "…" : s === "done" ? "Segna completata" : s === "rejected" ? "Rifiuta" : "Prendi in carico"}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
