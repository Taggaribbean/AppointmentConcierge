// Studio — modulo "Ti connettiamo noi" (configurazione assistita).
// Il titolare lascia numero WhatsApp + pagina Instagram; la richiesta finisce in
// coda (POST /api/studio/connect-request) e il team completa Meta dietro le quinte.
// Riutilizzato nel wizard onboarding (passo 3) e nella tab Connessioni.
import { useEffect, useState } from "react";
import { api } from "./api";
import { Btn, ErrorNote, Field, SuccessNote, inputCls } from "./ui";

export interface ConnectRequest {
  id: string;
  whatsapp_number: string;
  instagram_handle: string;
  notes: string | null;
  status: "pending" | "in_progress" | "done" | "rejected";
  created_at: string;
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

export function ConnectRequestForm({ onSent }: { onSent?: () => void }) {
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [notes, setNotes] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setOk("");
    try {
      await api<{ ok: true }>("/api/studio/connect-request", {
        method: "POST",
        body: { whatsapp_number: whatsapp, instagram_handle: instagram, notes, privacy },
      });
      setOk("Ricevuto! Il nostro team ti scrive per completare la connessione.");
      setWhatsapp("");
      setInstagram("");
      setNotes("");
      setPrivacy(false);
      onSent?.();
    } catch (e2) {
      setError((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Numero WhatsApp">
          <input
            type="tel"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="+39 333 123 4567"
            className={inputCls}
          />
        </Field>
        <Field label="Pagina Instagram" hint="Handle o URL, es. @tuostudio">
          <input
            type="text"
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            placeholder="@tuostudio"
            className={inputCls}
          />
        </Field>
      </div>
      <Field label="Note (facoltativo)">
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Es. preferisco essere ricontattato al mattino…"
          rows={2}
          className={inputCls}
        />
      </Field>
      <label className="flex items-start gap-2.5 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={privacy}
          onChange={(e) => setPrivacy(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
        />
        <span>Ho letto e accetto l&apos;informativa sulla privacy (obbligatorio)</span>
      </label>
      <ErrorNote message={error} />
      <SuccessNote message={ok} />
      <Btn type="submit" disabled={busy || !privacy || whatsapp.trim() === ""}>
        {busy ? "Invio…" : "Richiedi connessione"}
      </Btn>
    </form>
  );
}

export function ConnectRequestStatus() {
  const [requests, setRequests] = useState<ConnectRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    api<{ requests: ConnectRequest[] }>("/api/studio/connect-request")
      .then((d) => setRequests(d.requests))
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(() => {
    const h = () => load();
    window.addEventListener("studio:connect-request-sent", h);
    return () => window.removeEventListener("studio:connect-request-sent", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <p className="text-sm text-slate-400">Caricamento…</p>;
  if (requests.length === 0) return null;
  const latest = requests[0];
  return (
    <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm ring-1 ring-amber-200">
      <span className="font-semibold text-slate-700">La tua richiesta: </span>
      <span
        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLS[latest.status]}`}
      >
        {STATUS_LABEL[latest.status]}
      </span>
      {requests.length > 1 && (
        <span className="ml-2 text-xs text-slate-500">
          (+{requests.length - 1} precedenti)
        </span>
      )}
    </div>
  );
}
