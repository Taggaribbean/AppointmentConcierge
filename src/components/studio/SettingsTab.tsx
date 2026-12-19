// Studio AI — tab Impostazioni: orari di lavoro, istruzioni AI, campi personalizzati
// + portabilità dati (GDPR): esportazione JSON completa e cancellazione totale account.
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { api, type BusinessHours, type StudioCustomField, type StudioSettings } from "./api";
import { LegalConsentPanel } from "./LegalConsentPanel";
import {
  Btn,
  ConfirmModal,
  ErrorNote,
  Field,
  inputCls,
  Modal,
  SuccessNote,
} from "./ui";

interface ExportCounts {
  services: number;
  clients: number;
  appointments: number;
  conversations: number;
  messages: number;
  approvals: number;
  lists: number;
  list_members: number;
  custom_fields: number;
  settings: number;
}

const DAYS: { key: string; label: string }[] = [
  { key: "monday", label: "Lunedì" },
  { key: "tuesday", label: "Martedì" },
  { key: "wednesday", label: "Mercoledì" },
  { key: "thursday", label: "Giovedì" },
  { key: "friday", label: "Venerdì" },
  { key: "saturday", label: "Sabato" },
  { key: "sunday", label: "Domenica" },
];

const DEFAULT_DAYS: BusinessHours = {
  monday: { open: "09:00", close: "18:00", open_day: true },
  tuesday: { open: "09:00", close: "18:00", open_day: true },
  wednesday: { open: "09:00", close: "18:00", open_day: true },
  thursday: { open: "09:00", close: "18:00", open_day: true },
  friday: { open: "09:00", close: "18:00", open_day: true },
  saturday: { open: "09:00", close: "13:00", open_day: true },
  sunday: { open: "09:00", close: "13:00", open_day: false },
};

export function SettingsTab() {
  const [hours, setHours] = useState<BusinessHours>(DEFAULT_DAYS);
  const [aiText, setAiText] = useState("");
  const [fields, setFields] = useState<StudioCustomField[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState<"hours" | "ai" | null>(null);
  const [editingField, setEditingField] = useState<StudioCustomField | null>(null);
  const [creatingField, setCreatingField] = useState(false);
  const [deletingField, setDeletingField] = useState<StudioCustomField | null>(null);
  const [feed, setFeed] = useState<{ url: string; webcal: string } | null>(null);
  const [feedBusy, setFeedBusy] = useState(false);
  const [copied, setCopied] = useState<"url" | "webcal" | null>(null);
  const [confirmRegen, setConfirmRegen] = useState(false);

  // ---- Portabilità dati (GDPR) ----
  const navigate = useNavigate();
  const [isAccount, setIsAccount] = useState<boolean | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
  const [exportCounts, setExportCounts] = useState<ExportCounts | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportName, setExportName] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // ---- Note per lo sviluppatore ----
  const [devNote, setDevNote] = useState("");
  const [devBusy, setDevBusy] = useState(false);
  const [devSent, setDevSent] = useState("");
  // ---- Promemoria clienti (solo UI + salvataggio; nessun invio automatico) ----
  const REMINDER_DEFAULT_TEXT = "Ciao {nome}! Ti ricordiamo il tuo appuntamento di {data} alle {ora}. Se non puoi, scrivici!";
  const [remText, setRemText] = useState(REMINDER_DEFAULT_TEXT);
  const [remFreq, setRemFreq] = useState("day_before_noon");
  const [remHour, setRemHour] = useState("12");
  const [remMin, setRemMin] = useState("00");
  const [remChannel, setRemChannel] = useState("same_chat");
  const [remBusy, setRemBusy] = useState(false);
  const [remSaved, setRemSaved] = useState("");

  useEffect(() => {
    // Stesso meccanismo di me.ts: GET /api/studio/me con Bearer → 200 = sessione
    // account. 401 (o nessun token) = solo chiave admin / logout.
    const token = sessionStorage.getItem("studio_session");
    if (!token) {
      setIsAccount(false);
      return;
    }
    api<{ account: { email: string } }>("/api/studio/me")
      .then((d) => {
        setIsAccount(true);
        setAccountEmail(d.account.email);
      })
      .catch(() => setIsAccount(false));
  }, []);

  const downloadExport = async () => {
    setExportBusy(true);
    setError("");
    try {
      // Solo Bearer: con la chiave admin l'API risponde 403 (serve l'account).
      const token = sessionStorage.getItem("studio_session") || "";
      const res = await fetch("/api/studio/export", {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        let message = `Errore ${res.status}`;
        try {
          const data = await res.json();
          if (data && typeof data.error === "string") message = data.error;
        } catch {
          // keep default
        }
        throw new Error(message);
      }
      const payload = (await res.json()) as {
        filename: string;
        counts: ExportCounts;
        data: unknown;
      };
      const json = JSON.stringify(payload.data, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = payload.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportName(payload.filename);
      setExportCounts(payload.counts);
      setSaved("Esportazione pronta: il file JSON è stato scaricato.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExportBusy(false);
    }
  };

  const doDeleteAccount = async (email: string) => {
    setDeleteBusy(true);
    setError("");
    try {
      await api("/api/studio/delete-account", {
        method: "DELETE",
        body: { confirm: email },
      });
      // Logout forzato: la sessione non esiste più (cascade) e il titolare
      // torna alla landing /studio da cui può creare un nuovo account.
      try {
        await api("/api/studio/logout", { method: "POST" });
      } catch {
        // idempotente
      }
      sessionStorage.removeItem("elevate_admin_key");
      sessionStorage.removeItem("studio_session");
      navigate({ to: "/studio", replace: true });
      window.location.reload();
    } catch (e) {
      setDeleteBusy(false);
      setDeleteOpen(false);
      setError((e as Error).message);
    }
  };

  // ---- Piano / upgrade no_ads (monetizzazione versione gratuita) ----
  const [plan, setPlan] = useState<"free" | "no_ads">("free");
  const [upgradeLink, setUpgradeLink] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    api<{ settings: StudioSettings }>("/api/studio/settings")
      .then((d) => {
        const s = d.settings;
        if (s.business_hours && typeof s.business_hours === "object") {
          const merged: BusinessHours = { ...DEFAULT_DAYS };
          for (const day of Object.keys(merged)) {
            const v = (s.business_hours as BusinessHours)[day];
            if (v) merged[day] = { ...merged[day], ...v };
          }
          setHours(merged);
        }
        if (typeof s.ai_instructions === "string") setAiText(s.ai_instructions);
        const rc = s.reminder_config;
        if (rc && typeof rc === "object") {
          const r = rc as Record<string, unknown>;
          if (typeof r.text === "string" && r.text) setRemText(r.text.slice(0, 500));
          if (typeof r.frequency === "string" && r.frequency) setRemFreq(r.frequency);
          if (typeof r.channel === "string" && r.channel) setRemChannel(r.channel);
          const ct = (r.custom_time ?? {}) as Record<string, unknown>;
          if (typeof ct.hour === "string") setRemHour(ct.hour);
          if (typeof ct.minute === "string") setRemMin(ct.minute);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    api<{ fields: StudioCustomField[] }>("/api/studio/custom-fields")
      .then((d) => setFields(d.fields))
      .catch(() => {});
    api<{ feed: { url: string; webcal: string } | null }>("/api/studio/calendar/feed")
      .then((d) => setFeed(d.feed))
      .catch(() => {});
    // Piano account + link upgrade (silenzioso: la card resta col default free).
    api<{ account?: { plan?: string }; plan?: string }>("/api/studio/me")
      .then((d) => {
        const p = d.account?.plan ?? d.plan;
        setPlan(p === "no_ads" ? "no_ads" : "free");
      })
      .catch(() => {});
    api<{ link: string | null }>("/api/studio/upgrade")
      .then((d) => setUpgradeLink(d.link))
      .catch(() => setUpgradeLink(null));
  };
  useEffect(load, []);

  const copyText = async (value: string, which: "url" | "webcal") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(which);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // clipboard non disponibile — ignora
    }
  };

  const generateFeed = async () => {
    setFeedBusy(true);
    setError("");
    try {
      const d = await api<{ feed: { url: string; webcal: string } }>(
        "/api/studio/calendar/feed",
        { method: "POST" },
      );
      setFeed(d.feed);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setFeedBusy(false);
    }
  };

  const regenerateFeed = async () => {
    setFeedBusy(true);
    setError("");
    try {
      const d = await api<{ feed: { url: string; webcal: string } }>(
        "/api/studio/calendar/feed",
        { method: "POST", body: { regenerate: true } },
      );
      setFeed(d.feed);
      setSaved("Link calendario rigenerato.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setFeedBusy(false);
    }
  };

  const removeFeed = async () => {
    setFeedBusy(true);
    try {
      await api("/api/studio/calendar/feed", { method: "DELETE" });
      setFeed(null);
      setSaved("Link calendario rimosso.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setFeedBusy(false);
    }
  };

  const saveHours = async () => {
    setSaving("hours");
    setError("");
    setSaved("");
    try {
      await api("/api/studio/settings", {
        method: "PUT",
        body: { key: "business_hours", value: hours },
      });
      setSaved("Orari di lavoro salvati.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(null);
    }
  };

  const saveAI = async () => {
    setSaving("ai");
    setError("");
    setSaved("");
    try {
      await api("/api/studio/settings", {
        method: "PUT",
        body: { key: "ai_instructions", value: aiText },
      });
      setSaved("Istruzioni AI salvate.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(null);
    }
  };
  const saveReminder = async () => {
    setRemBusy(true);
    setError("");
    setSaved("");
    setRemSaved("");
    try {
      const text = remText.trim() || REMINDER_DEFAULT_TEXT;
      await api("/api/studio/settings", {
        method: "PUT",
        body: {
          key: "reminder_config",
          value: {
            text: text.slice(0, 500),
            frequency: remFreq,
            custom_time: remFreq === "custom" ? { hour: remHour, minute: remMin } : undefined,
            channel: remChannel,
          },
        },
      });
      setRemSaved("Promemoria salvato.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRemBusy(false);
    }
  };
  const sendDevNote = async () => {
    const text = devNote.trim();
    if (!text) {
      setError("La richiesta non può essere vuota.");
      return;
    }
    setDevBusy(true);
    setError("");
    setDevSent("");
    try {
      await api<{ ok: boolean }>("/api/studio/dev-note", {
        method: "POST",
        body: { note: text },
      });
      setDevNote("");
      setDevSent("Richiesta inviata — il team la leggerà e ti risponderà.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDevBusy(false);
    }
  };

  const reopenOnboarding = async () => {
    setError("");
    try {
      await api("/api/studio/onboarding", { method: "POST", body: { reopen: true } });
      window.dispatchEvent(new Event("studio:onboarding-reopen"));
      setSaved("Onboarding riaperto: lo trovi in alto nella dashboard.");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const doDeleteField = async () => {
    if (!deletingField) return;
    try {
      await api(`/api/studio/custom-fields/${deletingField.id}`, { method: "DELETE" });
      setDeletingField(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Impostazioni</h2>
        <p className="mt-1 text-sm text-slate-500">
          Orari di lavoro, istruzioni per la tua AI e campi personalizzati.
        </p>
      </div>
      <ErrorNote message={error} />
      <SuccessNote message={saved} />
      {(() => {
        const hasSession = Boolean(
          typeof sessionStorage !== "undefined" && sessionStorage.getItem("studio_session"),
        );
        return hasSession ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm text-slate-600">
              Non hai ancora finito la configurazione guidata?{" "}
              <button
                onClick={reopenOnboarding}
                className="font-bold text-amber-700 underline hover:text-amber-600"
              >
                Completa l&apos;onboarding: 5 minuti per partire →
              </button>
            </p>
          </div>
        ) : null;
      })()}
      {isAccount === false && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-lg font-bold text-slate-900">I tuoi dati — portabilità</h3>
          <p className="mt-1 text-sm text-slate-500">
            L&apos;esportazione e la cancellazione richiedono l&apos;accesso con email e password
            del titolare (la chiave admin non è collegata a un account).
          </p>
          <div className="mt-3">
            <Btn
              kind="primary"
              onClick={() => {
                // Torna alla schermata di login /studio: la landing con login
                // email+password è dove il titolare può autenticarsi davvero.
                sessionStorage.removeItem("elevate_admin_key");
                sessionStorage.removeItem("studio_session");
                navigate({ to: "/studio", replace: true });
                window.location.reload();
              }}
            >
              Torna al login
            </Btn>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Esci dalla dashboard e accedi con email e password per esportare o cancellare i tuoi
            dati.
          </p>
        </div>
      )}
      {loading ? (
        <p className="py-8 text-center text-slate-400">Caricamento…</p>
      ) : (
        <>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {plan === "no_ads" ? "Piano senza pubblicità" : "Piano gratuito"}
                </h3>
                <p className="text-sm text-slate-500">
                  {plan === "no_ads"
                    ? "Hai rimosso la pubblicità: la dashboard è senza banner."
                    : "Stai usando la versione gratuita con banner pubblicitari. Rimuovi la pubblicità con l'upgrade."}
                </p>
              </div>
              {plan === "no_ads" ? (
                <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                  Senza pubblicità attivo
                </span>
              ) : upgradeLink ? (
                <a
                  href={upgradeLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-sm font-bold text-white shadow-md transition hover:opacity-90"
                >
                  Rimuovi la pubblicità
                </a>
              ) : (
                <span className="inline-block rounded-lg bg-slate-200 px-4 py-2 text-sm font-bold text-slate-500">
                  Rimuovi la pubblicità — Prossimamente
                </span>
              )}
            </div>
            {plan === "free" && !upgradeLink && (
              <p className="text-xs text-slate-500">
                Il pagamento per rimuovere la pubblicità sarà attivo a breve: intanto puoi
                continuare a usare gratis tutte le funzioni.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Orari di lavoro</h3>
                <p className="text-sm text-slate-500">
                  La tua AI li userà per proporre appuntamenti agli orari giusti.
                </p>
              </div>
              <Btn onClick={saveHours} disabled={saving === "hours"}>
                {saving === "hours" ? "Salvataggio…" : "Salva orari"}
              </Btn>
            </div>
            <div className="divide-y divide-slate-100">
              {DAYS.map((d) => {
                const h = hours[d.key] ?? DEFAULT_DAYS[d.key];
                return (
                  <div key={d.key} className="flex flex-wrap items-center gap-3 py-2.5">
                    <label className="flex w-32 items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={h.open_day}
                        onChange={(e) =>
                          setHours((prev) => ({
                            ...prev,
                            [d.key]: { ...h, open_day: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                      />
                      {d.label}
                    </label>
                    {h.open_day ? (
                      <>
                        <input
                          type="time"
                          className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                          value={h.open}
                          onChange={(e) =>
                            setHours((prev) => ({
                              ...prev,
                              [d.key]: { ...h, open: e.target.value },
                            }))
                          }
                        />
                        <span className="text-slate-400">–</span>
                        <input
                          type="time"
                          className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                          value={h.close}
                          onChange={(e) =>
                            setHours((prev) => ({
                              ...prev,
                              [d.key]: { ...h, close: e.target.value },
                            }))
                          }
                        />
                      </>
                    ) : (
                      <span className="text-sm text-slate-400">Chiuso</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Istruzioni per la tua AI</h3>
                <p className="text-sm text-slate-500">
                  Come deve rispondere, prenotare e parlare coi clienti.
                </p>
              </div>
              <Btn onClick={saveAI} disabled={saving === "ai"}>
                {saving === "ai" ? "Salvataggio…" : "Salva istruzioni"}
              </Btn>
            </div>
            <textarea
              className={inputCls}
              rows={6}
              value={aiText}
              onChange={(e) => setAiText(e.target.value)}
              placeholder="Es. Rispondi sempre in italiano, tono cordiale. Per prenotare usa la fascia oraria indicata negli orari di lavoro. Proponi sempre un richiamo dopo 30 giorni…"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3">
              <h3 className="text-lg font-bold text-slate-900">Note per lo sviluppatore</h3>
              <p className="text-sm text-slate-500">
                Condividi qui le tue necessità o i tuoi suggerimenti: il team legge ogni richiesta e ti ricontatta.
              </p>
            </div>
            <textarea
              className={inputCls}
              rows={4}
              maxLength={2000}
              value={devNote}
              onChange={(e) => setDevNote(e.target.value)}
              placeholder="Scrivi la tua richiesta o suggerimento…"
            />
            <div className="mt-3 flex items-center gap-3">
              <Btn onClick={sendDevNote} disabled={devBusy}>
                {devBusy ? "Invio…" : "Invia richiesta"}
              </Btn>
              {devSent ? <span className="text-sm font-medium text-emerald-600">{devSent}</span> : null}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Calendario sul telefono</h3>
                <p className="text-sm text-slate-500">
                  Ricevi i tuoi appuntamenti sul calendario di iPhone, Google o Outlook: si
                  aggiornano da soli.
                </p>
              </div>
            </div>
            {!feed ? (
              <div className="space-y-4">
                <p className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-sm text-slate-400">
                  Nessun link calendario attivo.
                </p>
                <Btn onClick={generateFeed} disabled={feedBusy}>
                  {feedBusy ? "Generazione…" : "Genera il tuo link calendario"}
                </Btn>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    iPhone / Outlook (webcal)
                  </span>
                  <div className="flex items-center gap-2">
                    <input readOnly value={feed.webcal} className={inputCls} />
                    <Btn kind="subtle" onClick={() => copyText(feed.webcal, "webcal")}>
                      {copied === "webcal" ? "Copiato!" : "Copia"}
                    </Btn>
                  </div>
                </div>
                <div>
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Google Calendar (https)
                  </span>
                  <div className="flex items-center gap-2">
                    <input readOnly value={feed.url} className={inputCls} />
                    <Btn kind="subtle" onClick={() => copyText(feed.url, "url")}>
                      {copied === "url" ? "Copiato!" : "Copia"}
                    </Btn>
                  </div>
                </div>
                <a
                  href={feed.webcal}
                  className="inline-block rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
                >
                  Aggiungi al calendario
                </a>
                <p className="text-xs leading-relaxed text-slate-500">
                  Puoi aggiungere questo calendario al tuo telefono: su iPhone apri Impostazioni
                  → Calendario → Abbonamenti → Aggiungi il link; su Google Calendar: Altri
                  calendari → Aggiungi tramite URL.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <Btn kind="subtle" onClick={() => setConfirmRegen(true)} disabled={feedBusy}>
                    {feedBusy ? "Aggiorno…" : "Rigenera link"}
                  </Btn>
                  <Btn kind="ghost" onClick={removeFeed} disabled={feedBusy}>
                    Rimuovi
                  </Btn>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Promemoria clienti</h3>
                <p className="text-sm text-slate-500">
                  Messaggio di promemoria per i clienti con appuntamento. L&apos;invio automatico partira con la fase finale.
                </p>
              </div>
              <Btn onClick={saveReminder} disabled={remBusy}>
                {remBusy ? "Salvataggio..." : "Salva promemoria"}
              </Btn>
            </div>
            <Field label="Testo del messaggio">
              <textarea
                className={inputCls}
                rows={3}
                maxLength={500}
                value={remText}
                onChange={(e) => setRemText(e.target.value)}
                placeholder="Ciao {nome}! Ti ricordiamo il tuo appuntamento di {data} alle {ora}. Se non puoi, scrivici!"
              />
            </Field>
            <p className="mt-1 text-xs text-slate-400">
              Variabili supportate: {"{nome}"} {"{data}"} {"{ora}"} ({remText.length}/500)
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Frequenza">
                <select className={inputCls} value={remFreq} onChange={(e) => setRemFreq(e.target.value)}>
                  <option value="day_before_noon">1 giorno prima alle 12:00</option>
                  <option value="two_hours_before">2 ore prima</option>
                  <option value="week_and_day_before">1 settimana prima + 1 giorno prima</option>
                  <option value="custom">Personalizzato</option>
                </select>
              </Field>
              <Field label="Canale">
                <select className={inputCls} value={remChannel} onChange={(e) => setRemChannel(e.target.value)}>
                  <option value="same_chat">Stessa chat dell&apos;ultima comunicazione</option>
                  <option value="calendar_only">Promemoria calendario (solo evento)</option>
                </select>
              </Field>
            </div>
            {remFreq === "custom" && (
              <div className="mt-3 flex items-center gap-2">
                <Field label="Ora">
                  <select className={inputCls} value={remHour} onChange={(e) => setRemHour(e.target.value)}>
                    {Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </Field>
                <span className="mt-6 font-bold text-slate-400">:</span>
                <Field label="Minuti">
                  <select className={inputCls} value={remMin} onChange={(e) => setRemMin(e.target.value)}>
                    {["00", "15", "30", "45"].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </Field>
              </div>
            )}
            {remSaved ? <p className="mt-2 text-sm font-medium text-emerald-600">{remSaved}</p> : null}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Campi personalizzati</h3>
                <p className="text-sm text-slate-500">
                  Informazioni extra da raccogliere per ogni cliente.
                </p>
              </div>
              <Btn onClick={() => setCreatingField(true)}>+ Nuovo campo</Btn>
            </div>
            {fields.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-sm text-slate-400">
                Nessun campo personalizzato.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Etichetta</th>
                      <th className="px-4 py-2">Tipo</th>
                      <th className="px-4 py-2">Opzioni</th>
                      <th className="px-4 py-2">Stato</th>
                      <th className="px-4 py-2 text-right">Azioni</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {fields.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2 font-semibold text-slate-800">{f.label}</td>
                        <td className="px-4 py-2 text-slate-600">
                          {f.field_type === "text"
                            ? "Testo"
                            : f.field_type === "number"
                              ? "Numero"
                              : f.field_type === "date"
                                ? "Data"
                                : "Selezione"}
                        </td>
                        <td className="max-w-[200px] px-4 py-2 text-xs text-slate-500">
                          {(f.options ?? []).join(", ") || "—"}
                        </td>
                        <td className="px-4 py-2">
                          {f.active ? (
                            <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">
                              Attivo
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">
                              Inattivo
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            onClick={() => setEditingField(f)}
                            className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-amber-600 hover:bg-amber-50"
                          >
                            Modifica
                          </button>
                          <button
                            onClick={() => setDeletingField(f)}
                            className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            Elimina
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-1">
              <h3 className="text-lg font-bold text-slate-900">Legale e privacy</h3>
              <p className="text-sm text-slate-500">
                Accordo sul trattamento dei dati (DPA) e informative privacy: leggili e conferma
                la presa visione. I testi sono bozze in attesa di revisione del legale.
              </p>
            </div>
            <LegalConsentPanel showReadonly />
          </div>

          {isAccount && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4">
                <h3 className="text-lg font-bold text-slate-900">I tuoi dati — portabilità</h3>
                <p className="text-sm text-slate-500">
                  I dati sono tuoi e puoi portarli dove vuoi: scaricali in un file JSON oppure
                  cancella tutto e chiudi l&apos;account.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Btn onClick={downloadExport} disabled={exportBusy}>
                  {exportBusy ? "Preparazione…" : "Esporta i miei dati (JSON)"}
                </Btn>
                <Btn kind="danger" onClick={() => setDeleteOpen(true)}>
                  Cancella tutto e chiudi l&apos;account
                </Btn>
              </div>
              {exportName && (
                <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
                  File pronto: <span className="font-mono">{exportName}</span>
                  {exportCounts ? (
                    <span className="mt-1 block text-xs font-normal text-emerald-700">
                      {exportCounts.services} servizi · {exportCounts.clients} clienti ·{" "}
                      {exportCounts.appointments} appuntamenti · {exportCounts.conversations}{" "}
                      conversazioni ({exportCounts.messages} messaggi, {exportCounts.approvals}{" "}
                      approvazioni) · {exportCounts.lists} liste ({exportCounts.list_members}{" "}
                      iscritti) · {exportCounts.custom_fields} campi · {exportCounts.settings}{" "}
                      impostazioni
                    </span>
                  ) : null}
                </p>
              )}
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                L&apos;esportazione contiene il profilo, i servizi, i clienti, gli appuntamenti, le
                conversazioni con messaggi e approvazioni, le liste con gli iscritti, i campi
                personalizzati e le impostazioni del tuo studio. Non include il token del
                calendario.
              </p>
            </div>
          )}
        </>
      )}
      {(creatingField || editingField) && (
        <FieldModal
          field={editingField}
          onClose={() => {
            setCreatingField(false);
            setEditingField(null);
          }}
          onSaved={() => {
            setCreatingField(false);
            setEditingField(null);
            load();
          }}
        />
      )}
      {deletingField && (
        <ConfirmModal
          title="Elimina campo"
          body={`Vuoi eliminare il campo "${deletingField.label}"? I valori già salvati sui clienti resteranno nel JSON, ma il campo non sarà più mostrato.`}
          onClose={() => setDeletingField(null)}
          onConfirm={doDeleteField}
        />
      )}
      {confirmRegen && (
        <Modal title="Rigenera link calendario" onClose={() => setConfirmRegen(false)}>
          <p className="text-sm text-slate-600">
            Il link attuale smetterà di funzionare e ne verrà creato uno nuovo. Vuoi continuare?
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Btn kind="subtle" onClick={() => setConfirmRegen(false)}>
              Annulla
            </Btn>
            <Btn
              onClick={() => {
                setConfirmRegen(false);
                regenerateFeed();
              }}
            >
              Rigenera
            </Btn>
          </div>
        </Modal>
      )}
      {deleteOpen && (
        <DeleteAccountModal
          email={accountEmail}
          busy={deleteBusy}
          onClose={() => !deleteBusy && setDeleteOpen(false)}
          onConfirm={doDeleteAccount}
        />
      )}
    </section>
  );
}

function DeleteAccountModal({
  email,
  busy,
  onClose,
  onConfirm,
}: {
  email: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (email: string) => void;
}) {
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === email.trim().toLowerCase();
  return (
    <Modal title="Cancella tutto e chiudi l'account" onClose={onClose}>
      <p className="text-sm text-slate-600">
        Questa azione elimina <strong>definitivamente</strong> il tuo account e tutti i dati dello
        studio: profilo, servizi, clienti, appuntamenti, conversazioni con messaggi e approvazioni,
        liste con iscritti, campi personalizzati, impostazioni, link calendario e richieste di
        connessione. <strong>Non è possibile annullarla.</strong>
      </p>
      <div className="mt-4">
        <Field
          label={`Per conferma, digita la email dell'account (${email || "la tua email"}):`}
        >
          <input
            className={inputCls}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={email || "La tua email"}
            autoComplete="off"
            disabled={busy}
          />
        </Field>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Il bottone finale si abilita solo quando l&apos;email digitata corrisponde all&apos;account.
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Btn kind="subtle" onClick={onClose} disabled={busy}>
          Annulla
        </Btn>
        <Btn kind="danger" onClick={() => onConfirm(typed)} disabled={busy || !matches}>
          {busy ? "Cancellazione…" : "Cancella definitivamente"}
        </Btn>
      </div>
    </Modal>
  );
}

function FieldModal({
  field,
  onClose,
  onSaved,
}: {
  field: StudioCustomField | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [label, setLabel] = useState(field?.label ?? "");
  const [fieldType, setFieldType] = useState<StudioCustomField["field_type"]>(
    field?.field_type ?? "text",
  );
  const [options, setOptions] = useState((field?.options ?? []).join(", "));
  const [active, setActive] = useState(field?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return setError("L'etichetta è obbligatoria.");
    if (fieldType === "select" && !options.trim())
      return setError("Per i campi selezione servono almeno un'opzione.");
    setBusy(true);
    setError("");
    const opts = options
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean);
    const payload = {
      label: label.trim(),
      field_type: fieldType,
      options: fieldType === "select" ? opts : undefined,
      active,
    };
    try {
      if (field) {
        await api(`/api/studio/custom-fields/${field.id}`, {
          method: "PUT",
          body: payload,
        });
      } else {
        await api("/api/studio/custom-fields", { method: "POST", body: payload });
      }
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={field ? "Modifica campo" : "Nuovo campo"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Etichetta *">
          <input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="es. Tipo pelle" />
        </Field>
        <Field label="Tipo">
          <select
            className={inputCls}
            value={fieldType}
            onChange={(e) => setFieldType(e.target.value as StudioCustomField["field_type"])}
          >
            <option value="text">Testo</option>
            <option value="number">Numero</option>
            <option value="date">Data</option>
            <option value="select">Selezione (opzioni)</option>
          </select>
        </Field>
        {fieldType === "select" && (
          <Field label="Opzioni (separate da virgola) *">
            <input className={inputCls} value={options} onChange={(e) => setOptions(e.target.value)} placeholder="Sensibile, Normale, Problematica" />
          </Field>
        )}
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
          />
          Campo attivo
        </label>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <Btn kind="subtle" onClick={onClose}>
            Annulla
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? "Salvataggio…" : field ? "Salva modifiche" : "Crea campo"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}