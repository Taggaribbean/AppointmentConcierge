// Studio — tab Lead: criteri di ricerca, ricerca annunci (Subito.it + web Tavily)
// e import manuale (percorso gruppi Facebook / inserzioni). Fase 1: raccolta e gestione
// delle lead. Fase 2: l'AI prepara la BOZZA del primo contatto, il titolare la
// rivede, la modifica e la invia a mano (WhatsApp). Nessun invio automatico.
import { useEffect, useState } from "react";
import { api, formatDate } from "./api";
import { Btn, ErrorNote, Field, inputCls, Modal, SuccessNote } from "./ui";

interface LeadCall {
  id: string;
  vapi_call_id: string | null;
  status: string;
  duration_seconds: number | null;
  summary: string | null;
  ended_reason: string | null;
  direction?: string | null;
  created_at: string;
}

interface StudioLead {
  id: string;
  source: "subito" | "tavily" | "facebook" | "manual" | "call";
  source_url: string | null;
  title: string;
  description: string | null;
  location: string | null;
  price: string | null;
  contact_info: string | null;
  status: "new" | "to_contact" | "contacted" | "archived";
  matched_keyword: string | null;
  ai_message: string | null;
  ai_message_at: string | null;
  last_call_summary?: string | null;
  last_call?: LeadCall | null;
  created_at: string;
  updated_at: string;
}

const CALL_STATUS_LABELS: Record<string, string> = {
  queued: "In coda",
  ringing: "Sta squillando",
  "in-progress": "In corso",
  forwarding: "Inoltro",
  ended: "Conclusa",
};

function callStatusLabel(status: string): string {
  return CALL_STATUS_LABELS[status] ?? status;
}

function formatCallDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m ? `${m} min ${s} s` : `${s} s`;
}

interface LeadMessageResponse {
  message: string;
  service: { id: string; name: string } | null;
  generated_at: string;
  lead: StudioLead | null;
}

/**
 * Numero per il link wa.me: solo cifre, con prefisso internazionale.
 * I numeri italiani cercati online arrivano quasi sempre senza prefisso
 * (333…, 02…): in quel caso aggiungiamo 39, così il link funziona.
 */
function waNumber(contact: string | null | undefined): string | null {
  if (!contact) return null;
  const m = /(\+?\d[\d\s.\-/()]{7,})/.exec(contact);
  if (!m) return null;
  let d = m[1].replace(/\D/g, "");
  if (d.startsWith("0039")) d = d.slice(2);
  if (d.startsWith("39") && d.length >= 11) return d; // già in formato internazionale
  if (d.length >= 9 && d.length <= 10) return `39${d}`; // numero italiano senza prefisso
  if (d.length >= 11) return d;
  return null;
}


interface LeadSettings {
  keywords: string[];
  location: string | null;
  instructions: string | null;
}

interface SearchResponse {
  blocked: boolean;
  blockedReason: string | null;
  llmUsed: boolean;
  fetched: number;
  requestsFound: number;
  filteredOut: number;
  created: number;
  duplicates: number;
  /** Campi aggiunti di recente: la ricerca ha un budget di tempo e di keyword. */
  partial?: boolean;
  keywordsSearched?: number;
  elapsedMs?: number;
  /** Ricerca web (Tavily) accanto a Subito.it. */
  webUsed?: boolean;
  webFetched?: number;
  webKept?: number;
  webError?: string | null;
  /** Espansione delle query web (frase + termini) e risposta diretta. */
  webQueries?: number;
  webQueriesCapped?: boolean;
  webAnswers?: string[];
  /** Modello: domanda riformulata in ricerche e filtro buyer sui risultati web. */
  webRewrittenQueries?: number;
  webLlmUsed?: boolean;
  webLlmDropped?: number;
  /** "Istruzioni per la ricerca": applicate e risultati scartati (venditori). */
  instructionsApplied?: boolean;
  instructionsDropped?: number;
  instructionsDropReasons?: Record<string, number>;
  perKeyword: { keyword: string; url: string; status: number | null; parsed: number; kept: number; error?: string }[];
}

const STATUS_LABELS: Record<StudioLead["status"], string> = {
  new: "Nuova",
  to_contact: "Da contattare",
  contacted: "Contattata",
  archived: "Archiviata",
};

const SOURCE_LABELS: Record<StudioLead["source"], string> = {
  subito: "Subito.it",
  tavily: "Web",
  facebook: "Facebook",
  manual: "Manuale",
  call: "Chiamata in entrata",
};

const SOURCE_CLS: Record<StudioLead["source"], string> = {
  subito: "bg-sky-100 text-sky-700",
  tavily: "bg-violet-100 text-violet-700",
  facebook: "bg-indigo-100 text-indigo-700",
  manual: "bg-slate-200 text-slate-700",
  call: "bg-emerald-100 text-emerald-700",
};

const STATUS_CLS: Record<StudioLead["status"], string> = {
  new: "bg-amber-100 text-amber-800",
  to_contact: "bg-orange-100 text-orange-700",
  contacted: "bg-green-100 text-green-700",
  archived: "bg-slate-200 text-slate-600",
};

const emptyManual = {
  title: "",
  description: "",
  source_url: "",
  location: "",
  price: "",
  contact_info: "",
  source: "facebook" as "facebook" | "manual",
};

export function LeadsTab() {
  const [leads, setLeads] = useState<StudioLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [answers, setAnswers] = useState<string[]>([]);
  const [keywordsText, setKeywordsText] = useState("");
  const [location, setLocation] = useState("");
  const [instructions, setInstructions] = useState("");
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [busySettings, setBusySettings] = useState(false);
  const [searching, setSearching] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manual, setManual] = useState({ ...emptyManual });
  const [savingManual, setSavingManual] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"" | StudioLead["status"]>("");

  // Fase 2 — bozza del primo contatto (una per lead; resta locale finché non si salva).
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyMessage, setBusyMessage] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<Record<string, boolean>>({});
  const [draftSaved, setDraftSaved] = useState<Record<string, boolean>>({});
  const [draftService, setDraftService] = useState<Record<string, string>>({});

  // Chiamate con assistente vocale (Vapi): modale di conferma + esito.
  const [callLead, setCallLead] = useState<StudioLead | null>(null);
  const [calling, setCalling] = useState(false);
  const [callResult, setCallResult] = useState<{ ok: boolean; message: string } | null>(null);

  const loadLeads = () => {
    api<{ leads: StudioLead[] }>("/api/studio/leads")
      .then((d) => {
        setLeads(d.leads);
        // Riallinea le bozze già salvate, senza sovrascrivere una modifica in corso.
        setDrafts((prev) => {
          const next = { ...prev };
          for (const l of d.leads) {
            if (next[l.id] === undefined && l.ai_message) next[l.id] = l.ai_message;
          }
          return next;
        });
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLeads();
    api<{ settings: LeadSettings }>("/api/studio/leads/settings")
      .then((d) => {
        setKeywordsText(d.settings.keywords.join("\n"));
        setLocation(d.settings.location ?? "");
        setInstructions(d.settings.instructions ?? "");
      })
      .catch((e) => setError((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const keywords = () =>
    keywordsText
      .split("\n")
      .map((k) => k.trim())
      .filter(Boolean);

  const saveSettings = async () => {
    setBusySettings(true);
    setError("");
    setNotice("");
    try {
      await api("/api/studio/leads/settings", {
        method: "PUT",
        body: {
          keywords: keywords(),
          location: location.trim() || null,
          instructions: instructions.trim() || null,
        },
      });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusySettings(false);
    }
  };

  const runSearch = async () => {
    if (!keywords().length) {
      setError("Aggiungi almeno una parola chiave di ricerca.");
      return;
    }
    setSearching(true);
    setError("");
    setNotice("");
    setAnswers([]);
    try {
      const r = await api<SearchResponse>("/api/studio/leads/search", {
        method: "POST",
        body: {
          keywords: keywords(),
          location: location.trim() || null,
          instructions: instructions.trim() || null,
        },
      });
      // La ricerca ha un tetto di tempo/keyword: se è stata tagliata lo diciamo,
      // così il titolare sa che può ripetere per completare le altre keyword.
      const partialNote = r.partial
        ? ` Ricerca limitata alle prime ${r.keywordsSearched ?? 5} parole chiave per non far scadere la richiesta: rilancia per completare.`
        : "";
      const webNote = r.webUsed
        ? ` (${r.webKept ?? 0} dal web)`
        : r.webError
          ? " La ricerca web non è disponibile in questo momento: risultati solo da Subito.it."
          : "";
      // Le istruzioni del titolare: diciamo che sono state usate e quanti
      // risultati sono stati scartati perché vendono corsi.
      // Cosa è stato cercato: la query espansa (frase + termini) o la domanda.
      const queriesNote = r.webRewrittenQueries
        ? ` Domanda riformulata in ${r.webRewrittenQueries} ricerche.`
        : r.webQueries
          ? r.webAnswers?.length
            ? ` Ricerca diretta della risposta (${r.webQueries} ricerche).`
            : ` Ricerche: ${r.webQueries} (frase + termini)${r.webQueriesCapped ? " — limite raggiunto" : ""}.`
          : "";
      setAnswers(r.webAnswers ?? []);
      const llmWebNote = r.webLlmUsed
        ? r.webLlmDropped
          ? ` Filtro AI sui risultati web: ${r.webLlmDropped} scartati perché vendono corsi.`
          : " Filtro AI sui risultati web attivo: nessun venditore trovato."
        : "";
      const instructionsNote = r.instructionsApplied
        ? r.instructionsDropped
          ? ` Istruzioni applicate: ${r.instructionsDropped} risultati scartati perché vendono corsi.`
          : " Istruzioni applicate alla ricerca."
        : "";
      if (r.blocked && r.created === 0 && r.duplicates === 0 && !r.webUsed) {
        setNotice(
          `Ricerca non disponibile: ${r.blockedReason ?? "fonte bloccata."} Nel frattempo puoi aggiungere la lead a mano con "Aggiungi manuale".`,
        );
      } else if (r.created === 0 && r.duplicates === 0) {
        setNotice(
          (r.webAnswers?.length
            ? `Ricerca completata: risposta trovata (qui sotto)${webNote}, ${r.requestsFound} link pertinenti.`
            : `Ricerca completata: ${r.fetched} risultati letti${webNote}, ${r.requestsFound} pertinenti, ` +
              `nessuna nuova lead (le richieste trovate erano già in elenco). Prova a cambiare le parole chiave.`) +
            queriesNote +
            llmWebNote +
            instructionsNote +
            (r.blocked ? ` Subito.it ha rifiutato la richiesta: ${r.blockedReason ?? "fonte bloccata."}` : "") +
            partialNote,
        );
      } else {
        setNotice(
          `Ricerca completata: ${r.fetched} risultati letti${webNote}, ${r.requestsFound} pertinenti, ` +
            `${r.created} nuove lead salvate` +
            (r.duplicates ? `, ${r.duplicates} già presenti` : "") +
            (r.llmUsed ? " — filtro AI attivo." : ".") +
            queriesNote +
            llmWebNote +
            instructionsNote +
            (r.blocked ? ` Subito.it ha rifiutato la richiesta: ${r.blockedReason ?? "fonte bloccata."}` : "") +
            partialNote,
        );
      }
      loadLeads();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSearching(false);
    }
  };

  const createManual = async () => {
    if (!manual.title.trim()) {
      setError("Il titolo è obbligatorio.");
      return;
    }
    setSavingManual(true);
    setError("");
    setNotice("");
    try {
      await api("/api/studio/leads", {
        method: "POST",
        body: {
          ...manual,
          source_url: manual.source_url.trim() || null,
          description: manual.description.trim() || null,
          location: manual.location.trim() || null,
          price: manual.price.trim() || null,
          contact_info: manual.contact_info.trim() || null,
        },
      });
      setManual({ ...emptyManual });
      setShowManual(false);
      setNotice("Lead aggiunta.");
      loadLeads();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingManual(false);
    }
  };

  const updateStatus = async (lead: StudioLead, status: StudioLead["status"]) => {
    setError("");
    try {
      await api(`/api/studio/leads/${lead.id}`, { method: "PATCH", body: { status } });
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, status } : l)));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const removeLead = async (lead: StudioLead) => {
    setError("");
    try {
      await api(`/api/studio/leads/${lead.id}`, { method: "DELETE" });
      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  // --- Fase 2: bozza AI del primo contatto --------------------------------
  const prepareMessage = async (lead: StudioLead, regenerate = false) => {
    setBusyMessage((p) => ({ ...p, [lead.id]: true }));
    setError("");
    setNotice("");
    setDraftSaved((p) => ({ ...p, [lead.id]: false }));
    try {
      const body: Record<string, unknown> = {};
      const current = drafts[lead.id] ?? lead.ai_message ?? "";
      if (regenerate && current.trim()) body.previous = current.trim();
      const r = await api<LeadMessageResponse>(`/api/studio/leads/${lead.id}/message`, {
        method: "POST",
        body,
      });
      setDrafts((p) => ({ ...p, [lead.id]: r.message }));
      if (r.service) setDraftService((p) => ({ ...p, [lead.id]: r.service!.name }));
      setLeads((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, ai_message: r.message, ai_message_at: r.generated_at } : l)),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyMessage((p) => ({ ...p, [lead.id]: false }));
    }
  };
  const saveDraft = async (lead: StudioLead) => {
    const message = (drafts[lead.id] ?? "").trim();
    if (!message) {
      setError("La bozza è vuota: scrivi il messaggio prima di salvarlo.");
      return;
    }
    setBusyMessage((p) => ({ ...p, [lead.id]: true }));
    setError("");
    try {
      await api(`/api/studio/leads/${lead.id}/message`, { method: "PATCH", body: { message } });
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, ai_message: message } : l)));
      setDraftSaved((p) => ({ ...p, [lead.id]: true }));
      setTimeout(() => setDraftSaved((p) => ({ ...p, [lead.id]: false })), 2500);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyMessage((p) => ({ ...p, [lead.id]: false }));
    }
  };
  const copyDraft = async (lead: StudioLead) => {
    const message = drafts[lead.id] ?? "";
    if (!message.trim()) return;
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      // Fallback per browser/contesti senza Clipboard API.
      const el = document.createElement("textarea");
      el.value = message;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied((p) => ({ ...p, [lead.id]: true }));
    setTimeout(() => setCopied((p) => ({ ...p, [lead.id]: false })), 2000);
  };

  // --- Chiamata con assistente vocale (Vapi) -------------------------------
  const openCall = (lead: StudioLead) => {
    setCallResult(null);
    setCallLead(lead);
  };
  const startCall = async () => {
    if (!callLead) return;
    setCalling(true);
    setCallResult(null);
    try {
      await api<{ ok: boolean }>("/api/studio/vapi/call", {
        method: "POST",
        body: { leadId: callLead.id },
      });
      setCallResult({
        ok: true,
        message: "Chiamata avviata: l'assistente vocale AI sta chiamando il numero del lead.",
      });
      loadLeads();
    } catch (e) {
      setCallResult({ ok: false, message: (e as Error).message });
    } finally {
      setCalling(false);
    }
  };

  const shown = statusFilter ? leads.filter((l) => l.status === statusFilter) : leads;

  return (
    <section>
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-slate-900">Lead</h2>
        <p className="mt-1 text-sm text-slate-500">
          Criteri di ricerca e richieste trovate online. Quando una richiesta ti interessa, l&apos;AI prepara la bozza
          del primo contatto: la rivedi, la modifichi e la invii tu — nessun invio automatico.
        </p>
      </div>
      <ErrorNote message={error} />
      <SuccessNote message={notice} />
      {answers.length > 0 && (
        <div className="mt-3 rounded-2xl border border-violet-200 bg-violet-50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-violet-700">Risposta della ricerca</p>
          {answers.map((a, i) => (
            <p key={i} className="mt-1 text-sm leading-relaxed text-slate-800">
              {a}
            </p>
          ))}
        </div>
      )}

      {/* --- Criteri di ricerca --- */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">Criteri di ricerca</h3>
        <p className="mt-1 text-xs text-slate-500">
          Una parola chiave per riga. Sono le frasi che una potenziale cliente scriverebbe cercando (es. “cerco
          corso extension ciglia”).
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <Field label="Parole chiave">
              <textarea
                className={`${inputCls} h-32 font-mono text-xs`}
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder={"cerco corso estetica\ncorso extension ciglia"}
              />
            </Field>
          </div>
          <div className="space-y-3">
            <Field label="Zona (facoltativa)">
              <input
                className={inputCls}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="es. Milano, Lombardia"
              />
            </Field>
            <p className="text-xs text-slate-500">
              La zona è un filtro sul testo della località dell’annuncio (lascia vuoto per tutta Italia).
            </p>
          </div>
        </div>
        <div className="mt-3">
          <Field label="Istruzioni per la ricerca">
            <textarea
              className={`${inputCls} h-24`}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              maxLength={600}
              placeholder="Es. Cerco persone che vogliono comprare un corso di extension ciglia, non scuole o academy che vendono corsi."
            />
          </Field>
          <p className="mt-1 text-xs text-slate-500">
            Facoltative: scrivi in parole tue che tipo di lead vuoi. Le istruzioni vengono usate nella ricerca web e
            per scartare i risultati che vendono corsi (scuole, academy, cataloghi). Vengono salvate con i criteri.
          </p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Btn onClick={runSearch} disabled={searching}>
            {searching ? "Ricerca in corso…" : "🔍 Cerca lead"}
          </Btn>
          <Btn kind="ghost" onClick={saveSettings} disabled={busySettings}>
            {busySettings ? "Salvo…" : "Salva criteri"}
          </Btn>
          {settingsSaved && <span className="text-sm font-semibold text-green-700">Criteri salvati ✓</span>}
        </div>
      </div>

      {/* --- Aggiungi manuale --- */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Aggiungi manuale</h3>
            <p className="mt-1 text-xs text-slate-500">
              Per le richieste che trovi nei gruppi Facebook o in altri posti: incolla i dati e la lead entra
              nell’elenco.
            </p>
          </div>
          <Btn kind="subtle" onClick={() => setShowManual((v) => !v)}>
            {showManual ? "Chiudi" : "+ Aggiungi"}
          </Btn>
        </div>
        {showManual && (
          <div className="mt-4 space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Titolo *">
                <input
                  className={inputCls}
                  value={manual.title}
                  onChange={(e) => setManual({ ...manual, title: e.target.value })}
                  placeholder="es. Cerco corso extension ciglia a Napoli"
                />
              </Field>
              <Field label="Link al post/annuncio">
                <input
                  className={inputCls}
                  value={manual.source_url}
                  onChange={(e) => setManual({ ...manual, source_url: e.target.value })}
                  placeholder="https://www.facebook.com/groups/…"
                />
              </Field>
            </div>
            <Field label="Testo della richiesta">
              <textarea
                className={`${inputCls} h-24`}
                value={manual.description}
                onChange={(e) => setManual({ ...manual, description: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Località">
                <input
                  className={inputCls}
                  value={manual.location}
                  onChange={(e) => setManual({ ...manual, location: e.target.value })}
                />
              </Field>
              <Field label="Prezzo">
                <input
                  className={inputCls}
                  value={manual.price}
                  onChange={(e) => setManual({ ...manual, price: e.target.value })}
                />
              </Field>
              <Field label="Contatto">
                <input
                  className={inputCls}
                  value={manual.contact_info}
                  onChange={(e) => setManual({ ...manual, contact_info: e.target.value })}
                  placeholder="Nome, telefono, @instagram…"
                />
              </Field>
            </div>
            <Field label="Fonte">
              <select
                className={inputCls}
                value={manual.source}
                onChange={(e) =>
                  setManual({ ...manual, source: e.target.value as "facebook" | "manual" })
                }
              >
                <option value="facebook">Facebook (gruppo)</option>
                <option value="manual">Altro (manuale)</option>
              </select>
            </Field>
            <Btn onClick={createManual} disabled={savingManual}>
              {savingManual ? "Salvo…" : "Salva lead"}
            </Btn>
          </div>
        )}
      </div>

      {/* --- Elenco lead --- */}
      <div className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900">
            Lead trovate{" "}
            <span className="text-sm font-semibold text-slate-400">({shown.length})</span>
          </h3>
          <select
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "" | StudioLead["status"])}
          >
            <option value="">Tutti gli stati</option>
            {(Object.keys(STATUS_LABELS) as StudioLead["status"][]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        {loading ? (
          <p className="py-10 text-center text-slate-400">Caricamento…</p>
        ) : shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-slate-400">
            Nessuna lead. Lancia una ricerca o aggiungine una a mano.
          </p>
        ) : (
          <div className="space-y-3">
            {shown.map((lead) => {
              const draft = drafts[lead.id];
              const wa = waNumber(lead.contact_info);
              return (
                <article
                  key={lead.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${SOURCE_CLS[lead.source]}`}
                      >
                        {SOURCE_LABELS[lead.source]}
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLS[lead.status]}`}
                      >
                        {STATUS_LABELS[lead.status]}
                      </span>
                      <span className="text-xs text-slate-400">{formatDate(lead.created_at)}</span>
                      {lead.matched_keyword && (
                        <span className="text-xs text-slate-400">· kw: {lead.matched_keyword}</span>
                      )}
                    </div>
                    <h4 className="mt-2 font-bold text-slate-900">{lead.title}</h4>
                    <p className="mt-1 text-sm text-slate-500">
                      {[lead.location, lead.price].filter(Boolean).join(" · ") || "—"}
                    </p>
                    {lead.description && (
                      <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-slate-600">
                        {lead.description}
                      </p>
                    )}
                    {lead.contact_info && (
                      <p className="mt-1 text-sm text-slate-500">
                        <span className="font-semibold">Contatto:</span> {lead.contact_info}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-stretch gap-2">
                    {lead.source_url && (
                      <a
                        href={lead.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-amber-500 px-4 py-2 text-center text-sm font-semibold text-slate-950 hover:bg-amber-400"
                      >
                        Apri
                      </a>
                    )}
                    <select
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
                      value={lead.status}
                      onChange={(e) => updateStatus(lead, e.target.value as StudioLead["status"])}
                    >
                      {(Object.keys(STATUS_LABELS) as StudioLead["status"][]).map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                    {lead.status !== "archived" ? (
                      <button
                        onClick={() => updateStatus(lead, "archived")}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Archivia
                      </button>
                    ) : (
                      <button
                        onClick={() => removeLead(lead)}
                        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                      >
                        Elimina
                      </button>
                    )}
                  </div>
                </div>
                {/* --- Fase 2: bozza AI del messaggio di primo contatto --- */}
                <div className="mt-3 border-t border-slate-100 pt-3">
                  {draft === undefined ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <Btn kind="subtle" onClick={() => prepareMessage(lead)} disabled={!!busyMessage[lead.id]}>
                        {busyMessage[lead.id] ? "Preparo il messaggio…" : "✍️ Prepara messaggio"}
                      </Btn>
                      <span className="text-xs text-slate-500">
                        L&apos;AI scrive una bozza partendo dall&apos;annuncio: la rivedi e la invii tu, a mano.
                      </span>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                          Bozza messaggio — rivedila e personalizzala prima di inviarla
                        </p>
                        {draftService[lead.id] && (
                          <span className="text-xs text-slate-400">servizio: {draftService[lead.id]}</span>
                        )}
                      </div>
                      <textarea
                        className={`${inputCls} mt-2 h-28`}
                        value={draft}
                        onChange={(e) => setDrafts((p) => ({ ...p, [lead.id]: e.target.value }))}
                      />
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Btn kind="subtle" onClick={() => copyDraft(lead)}>
                          {copied[lead.id] ? "Copiato ✓" : "Copia"}
                        </Btn>
                        <Btn kind="ghost" onClick={() => prepareMessage(lead, true)} disabled={!!busyMessage[lead.id]}>
                          {busyMessage[lead.id] ? "Rigenero…" : "Rigenera"}
                        </Btn>
                        <Btn kind="ghost" onClick={() => saveDraft(lead)} disabled={!!busyMessage[lead.id]}>
                          Salva bozza
                        </Btn>
                        {wa && (
                          <a
                            href={`https://wa.me/${wa}?text=${encodeURIComponent(draft)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-500"
                          >
                            Apri WhatsApp
                          </a>
                        )}
                        {draftSaved[lead.id] && (
                          <span className="text-xs font-semibold text-green-700">Bozza salvata ✓</span>
                        )}
                      </div>
                      <p className="mt-2 text-xs text-slate-400">
                        {wa
                          ? `Apri WhatsApp prepara il messaggio per ${wa}: lo invii tu quando sei convinto.`
                          : lead.contact_info
                            ? "Nel contatto non c'è un numero di telefono: copia il messaggio e invialo tu dal canale che preferisci."
                            : "Questa lead non ha un contatto salvato: se il numero è nell'annuncio, aggiungilo al contatto della lead."}
                      </p>
                    </div>
                  )}
                  {/* --- Chiamata con assistente vocale (Vapi) --- */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    {wa ? (
                      <>
                        <button
                          onClick={() => openCall(lead)}
                          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                        >
                          📞 Chiama con AI
                        </button>
                        <span className="text-xs text-slate-500">
                          L&apos;assistente vocale chiama il numero del lead e si dichiara AI.
                        </span>
                      </>
                    ) : (
                      <span className="text-xs text-slate-500">
                        Nessun numero: la chiamata AI non è disponibile.
                      </span>
                    )}
                  </div>
                  {(lead.last_call || lead.last_call_summary) && (
                    <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3">
                      <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                        Ultima chiamata AI
                      </p>
                      {lead.last_call && (
                        <p className="mt-1 text-sm text-slate-700">
                          <span className="font-semibold">{callStatusLabel(lead.last_call.status)}</span>
                          {lead.last_call.direction && (
                            <>
                              {" · "}
                              {lead.last_call.direction === "inbound" ? "In entrata" : "In uscita"}
                            </>
                          )}
                          {" · "}durata {formatCallDuration(lead.last_call.duration_seconds)}
                          {" · "}
                          {formatDate(lead.last_call.created_at)}
                        </p>
                      )}
                      {(lead.last_call?.summary || lead.last_call_summary) && (
                        <p className="mt-1 text-sm whitespace-pre-line text-slate-600">
                          {lead.last_call?.summary ?? lead.last_call_summary}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* --- Modale di conferma chiamata AI --- */}
      {callLead && (
        <Modal
          title="Chiama con AI"
          onClose={() => {
            if (!calling) setCallLead(null);
          }}
        >
          <p className="text-sm font-semibold text-slate-900">{callLead.title}</p>
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            L&apos;assistente si dichiara AI. Chiama solo lead che hanno lasciato il loro numero.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            Numero da chiamare:{" "}
            <span className="font-semibold text-slate-900">{waNumber(callLead.contact_info) ?? "—"}</span>
          </p>
          {callResult && (
            <p
              className={`mt-3 rounded-lg px-3 py-2 text-sm ${
                callResult.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
              }`}
            >
              {callResult.message}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Btn kind="subtle" onClick={() => setCallLead(null)} disabled={calling}>
              Chiudi
            </Btn>
            {(!callResult || !callResult.ok) && (
              <Btn onClick={startCall} disabled={calling}>
                {calling ? "Chiamata in corso…" : "Avvia chiamata"}
              </Btn>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
