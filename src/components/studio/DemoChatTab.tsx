// Studio AI — tab "Demo chat": il titolare scrive come se fosse una cliente alla
// AI (canale "simulation", external_id "demo") e vede il thread con le risposte
// del cervello (Fase 2b). Un pannello laterale verifica in tempo reale che la AI
// abbia censito l'anagrafica cliente e creato la prenotazione, e gestisce le
// escalation umane (approvazioni pendenti).
//
// API usate (tutte già esistenti, nessun endpoint nuovo):
//   POST /api/studio/conversations            {channel, external_id, text}
//   GET  /api/studio/conversations?channel=   lista conversazioni
//   GET  /api/studio/conversations/$id/messages
//   POST /api/studio/conversations/$id/messages {text}
//   POST /api/studio/approvals                {approvalId, approved}
//   GET  /api/studio/services                 (per mappare serviceId -> nome)
//   GET  /api/studio/clients                  (verifica: anagrafica censita)
//   GET  /api/studio/appointments?from=&to=   (verifica: prenotazione creata)
import { useEffect, useRef, useState } from "react";
import { api, type StudioAppointment, type StudioClient } from "./api";
import { Btn, ErrorNote, StatusBadge } from "./ui";

const CHANNEL = "simulation";
const DEMO_EXTERNAL_ID = "demo";
const STORAGE_KEY = "studio_demo_conversation";

const SUGGESTIONS = [
  "Ciao, vorrei prenotare una posa ciglia per domani",
  "Mi chiamo Giulia Rossi, telefono 333 1234567, @giulia.rossi",
  "Va bene il primo orario, confermo!",
];

interface ChatMsg {
  id: string;
  direction: "in" | "out";
  text: string;
  createdAt: string;
}

interface DemoActions {
  updateClient?: {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    instagram?: string | null;
    custom_fields?: Record<string, unknown>;
  };
  proposeSlots?: { serviceId: string; startsA: string; startsB: string; durationMinutes: number };
  createAppointment?: {
    clientId?: string;
    serviceId: string;
    startsAt: string;
    durationMinutes: number;
    status: "pending" | "confirmed";
    notes?: string;
  };
  requestApproval?: { kind: string; question: string; context: Record<string, unknown> };
  approval?: { id: string };
}

interface SendResponse {
  reply: string;
  conversationId: string;
  actions?: DemoActions;
  approval?: { id: string } | null;
}

interface PendingApproval {
  id: string;
  question: string;
  kind: string;
}

interface ClientInfo {
  name: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  custom_fields: Record<string, unknown> | null;
}

interface ApptInfo {
  serviceName: string | null;
  startsAt: string | null;
  status: string | null;
  durationMinutes: number | null;
}

interface ConvRow {
  id: string;
  external_id: string | null;
  channel: string;
}

interface MsgRow {
  id: string;
  direction: "in" | "out";
  text: string;
  payload?: unknown;
  created_at: string;
}

interface ServiceRow {
  id: string;
  name: string;
}

/** Azioni AI salvate nel payload di un messaggio bot (recupero storico). */
function parseActions(payload: unknown): DemoActions | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (p.kind !== "bot" || !p.actions || typeof p.actions !== "object") return null;
  return p.actions as DemoActions;
}

function mergeClient(cur: ClientInfo | null, upd: NonNullable<DemoActions["updateClient"]>): ClientInfo {
  return {
    name: upd.name ?? cur?.name ?? null,
    phone: upd.phone ?? cur?.phone ?? null,
    email: upd.email ?? cur?.email ?? null,
    instagram: upd.instagram ?? cur?.instagram ?? null,
    custom_fields:
      upd.custom_fields && Object.keys(upd.custom_fields).length
        ? upd.custom_fields
        : cur?.custom_fields ?? null,
  };
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("it-IT", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtHour(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

export function DemoChatTab() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [convId, setConvId] = useState<string | null>(null);
  const [history, setHistory] = useState<ChatMsg[]>([]);
  const [services, setServices] = useState<Record<string, string>>({});
  const [client, setClient] = useState<ClientInfo | null>(null);
  const [appt, setAppt] = useState<ApptInfo | null>(null);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const listRef = useRef<HTMLDivElement | null>(null);

  /** Verifica dal DB (fonte di verità): cliente con source=simulation e sua prenotazione. */
  const refreshTruth = () => {
    const from = new Date(Date.now() - 2 * 86400000).toISOString();
    const to = new Date(Date.now() + 16 * 86400000).toISOString();
    Promise.all([
      api<{ clients: StudioClient[] }>("/api/studio/clients"),
      api<{ appointments: StudioAppointment[] }>(
        `/api/studio/appointments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      ),
    ])
      .then(([c, a]) => {
        const demo = [...c.clients]
          .filter((x) => (x.source ?? "") === CHANNEL)
          .sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
        if (!demo) return;
        setClient({
          name: demo.name,
          phone: demo.phone,
          email: demo.email,
          instagram: demo.instagram,
          custom_fields: demo.custom_fields ?? null,
        });
        const book = a.appointments
          .filter((x) => x.client_name === demo.name)
          .sort((x, y) => y.starts_at.localeCompare(x.starts_at))[0];
        if (book) {
          setAppt({
            serviceName: book.service_name ?? null,
            startsAt: book.starts_at,
            status: book.status,
            durationMinutes: book.duration_minutes ?? null,
          });
        }
      })
      .catch(() => {
        // Verifica best-effort: se fallisce, resta lo stato derivato dalle azioni AI.
      });
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [svc, convs] = await Promise.all([
          api<{ services: ServiceRow[] }>("/api/studio/services"),
          api<{ conversations: ConvRow[] }>("/api/studio/conversations?channel=simulation"),
        ]);
        const map: Record<string, string> = {};
        for (const s of svc.services) map[s.id] = s.name;
        if (!alive) return;
        setServices(map);
        const saved = sessionStorage.getItem(STORAGE_KEY);
        const found = convs.conversations.find((c) => c.external_id === DEMO_EXTERNAL_ID);
        const savedOk = saved && convs.conversations.some((c) => c.id === saved);
        const conv = savedOk ? saved : (found?.id ?? null);
        if (!conv) {
          setLoading(false);
          return;
        }
        setConvId(conv);
        sessionStorage.setItem(STORAGE_KEY, conv);
        const msgs = await api<{ messages: MsgRow[] }>(`/api/studio/conversations/${conv}/messages`);
        if (!alive) return;
        setHistory(
          msgs.messages.map((m) => ({
            id: m.id,
            direction: m.direction,
            text: m.text,
            createdAt: m.created_at,
          })),
        );
        // Ricostruisci verifica e approvazioni pendenti dai payload dei messaggi bot.
        let c: ClientInfo | null = null;
        let a: ApptInfo | null = null;
        const seenApprovals: PendingApproval[] = [];
        for (const m of msgs.messages) {
          const acts = parseActions(m.payload);
          if (!acts) continue;
          if (acts.updateClient) c = mergeClient(c, acts.updateClient);
          if (acts.proposeSlots && !a) {
            a = {
              serviceName: map[acts.proposeSlots.serviceId] ?? null,
              startsAt: null,
              status: null,
              durationMinutes: acts.proposeSlots.durationMinutes,
            };
          }
          if (acts.createAppointment) {
            a = {
              serviceName: map[acts.createAppointment.serviceId] ?? null,
              startsAt: acts.createAppointment.startsAt,
              status: acts.createAppointment.status,
              durationMinutes: acts.createAppointment.durationMinutes,
            };
          }
          if (acts.approval?.id) {
            seenApprovals.push({
              id: acts.approval.id,
              question: acts.requestApproval?.question ?? "Richiesta di conferma in attesa",
              kind: acts.requestApproval?.kind ?? "other",
            });
          }
        }
        setClient(c);
        setAppt(a);
        if (seenApprovals.length) {
          api<{ approvals: { id: string; conversation_id: string; status: string }[] }>(
            "/api/studio/approvals",
          )
            .then((d) => {
              if (!alive) return;
              const pending = seenApprovals.filter((p) => {
                const row = d.approvals.find((x) => x.id === p.id);
                return !row || row.status === "pending";
              });
              setPendingApprovals(pending);
            })
            .catch(() => setPendingApprovals(seenApprovals));
        } else {
          setPendingApprovals([]);
        }
        refreshTruth();
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Impossibile caricare la demo.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [history, busy]);

  const send = async (textOverride?: string) => {
    const text = (textOverride ?? draft).trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    setDraft("");
    setHistory((h) => [
      ...h,
      { id: `local-${Date.now()}`, direction: "in", text, createdAt: new Date().toISOString() },
    ]);
    try {
      let resp: SendResponse;
      let conv = convId;
      if (!conv) {
        resp = await api<SendResponse>("/api/studio/conversations", {
          method: "POST",
          body: { channel: CHANNEL, external_id: DEMO_EXTERNAL_ID, text },
        });
        conv = resp.conversationId;
        setConvId(conv);
        sessionStorage.setItem(STORAGE_KEY, conv);
      } else {
        resp = await api<SendResponse>(`/api/studio/conversations/${conv}/messages`, {
          method: "POST",
          body: { text },
        });
      }
      setHistory((h) => [
        ...h,
        { id: `ai-${Date.now()}`, direction: "out", text: resp.reply, createdAt: new Date().toISOString() },
      ]);
      const acts = resp.actions ?? null;
      if (acts?.updateClient) setClient((c) => mergeClient(c, acts!.updateClient!));
      if (acts?.proposeSlots && !acts.createAppointment && !appt?.startsAt) {
        setAppt((prev) => ({
          serviceName: services[acts!.proposeSlots!.serviceId] ?? prev?.serviceName ?? null,
          startsAt: prev?.startsAt ?? null,
          status: prev?.status ?? null,
          durationMinutes: acts!.proposeSlots!.durationMinutes ?? prev?.durationMinutes ?? null,
        }));
      }
      if (acts?.createAppointment) {
        setAppt({
          serviceName: services[acts.createAppointment.serviceId] ?? null,
          startsAt: acts.createAppointment.startsAt,
          status: acts.createAppointment.status,
          durationMinutes: acts.createAppointment.durationMinutes,
        });
      }
      const apprId = acts?.approval?.id;
      if (apprId && acts?.requestApproval) {
        setPendingApprovals((prev) => [
          ...prev.filter((p) => p.id !== apprId),
          {
            id: apprId,
            question: acts.requestApproval!.question,
            kind: acts.requestApproval!.kind,
          },
        ]);
      }
      refreshTruth();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nell'invio del messaggio.");
    } finally {
      setBusy(false);
    }
  };

  const approve = async (p: PendingApproval) => {
    setBusy(true);
    setError("");
    try {
      const out = await api<{ ok: boolean; approvalStatus: string; outMessage?: string }>(
        "/api/studio/approvals",
        { method: "POST", body: { approvalId: p.id, approved: true } },
      );
      setPendingApprovals((prev) => prev.filter((x) => x.id !== p.id));
      const outMsg = out.outMessage;
      if (outMsg) {
        setHistory((h) => [
          ...h,
          {
            id: `human-${Date.now()}`,
            direction: "out",
            text: outMsg,
            createdAt: new Date().toISOString(),
          },
        ]);
      }
      refreshTruth();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nell'approvazione.");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setConvId(null);
    sessionStorage.removeItem(STORAGE_KEY);
    setHistory([]);
    setClient(null);
    setAppt(null);
    setPendingApprovals([]);
    setError("");
  };

  if (loading) {
    return <p className="py-10 text-center text-slate-400">Caricamento…</p>;
  }

  const customEntries = Object.entries(client?.custom_fields ?? {}).filter(
    ([k]) => k !== "external_id",
  );

  return (
    <section className="space-y-5">
      <ErrorNote message={error} />
      <div className="grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ---- Chat (stile WhatsApp) ---- */}
        <div className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          <div className="flex items-center justify-between bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3 text-slate-950">
            <div className="flex items-center gap-2 text-sm font-bold">
              <span>💬</span>
              <span>Conversazione demo — cliente ↔ AI</span>
              <span className="rounded-full bg-slate-950/20 px-2 py-0.5 text-[11px] font-bold">
                canale: simulazione
              </span>
            </div>
            <button
              onClick={reset}
              className="rounded-lg bg-slate-950/20 px-3 py-1.5 text-xs font-bold transition hover:bg-slate-950/30"
            >
              ↺ Nuova demo
            </button>
          </div>

          <div
            ref={listRef}
            className="flex h-[26rem] flex-col gap-3 overflow-y-auto bg-[#efeae2] p-4"
          >
            {history.length === 0 && (
              <div className="max-w-[85%] self-center rounded-2xl bg-slate-950/85 px-4 py-3 text-center text-sm text-white shadow-sm">
                Benvenuto nella <b>demo chat</b> 👋 Scrivi qui sotto come se fossi una cliente
                (es. <i>"Ciao, vorrei prenotare una posa ciglia per domani"</i>). L{"'"}AI ti
                risponderà e nel pannello <b>Verifica risultati</b> potrai controllare che vengano
                creati l{"'"}anagrafica cliente e la prenotazione.
              </div>
            )}
            {history.map((m) => (
              <div
                key={m.id}
                className={`flex max-w-[78%] flex-col ${
                  m.direction === "in" ? "self-end items-end" : "self-start items-start"
                }`}
              >
                <div
                  className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed text-slate-800 shadow-sm ${
                    m.direction === "in"
                      ? "rounded-br-md bg-[#d9fdd3]"
                      : "rounded-bl-md bg-white ring-1 ring-black/5"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </div>
                <span className="mt-1 text-[10px] font-semibold text-slate-500">
                  {m.direction === "in" ? "Cliente · " : "Assistente AI · "}
                  {fmtHour(m.createdAt)}
                </span>
              </div>
            ))}
            {busy && (
              <div className="flex max-w-[78%] flex-col self-start">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-white px-4 py-3 shadow-sm ring-1 ring-black/5">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
                </div>
                <span className="mt-1 text-[10px] font-semibold text-slate-500">
                  Assistente AI sta scrivendo…
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 p-3">
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder="Scrivi come cliente… (Invio per inviare)"
                className="max-h-32 flex-1 resize-none rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
              />
              <button
                onClick={() => void send()}
                disabled={busy || !draft.trim()}
                className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Invia →
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => void send(s)}
                  disabled={busy}
                  className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ---- Verifica risultati ---- */}
        <aside className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
              Verifica risultati
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Aggiornati automaticamente dopo ogni messaggio (dal database).
            </p>
          </div>

          {/* Cliente censito */}
          <div className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-100">
            <p className="text-sm font-bold text-slate-800">👤 Cliente censito</p>
            {client ? (
              <ul className="mt-2 space-y-1 text-sm text-slate-700">
                <li>
                  <span className="font-semibold text-slate-400">Nome:</span>{" "}
                  {client.name ?? "—"}
                </li>
                <li>
                  <span className="font-semibold text-slate-400">Telefono:</span>{" "}
                  {client.phone ?? "—"}
                </li>
                <li>
                  <span className="font-semibold text-slate-400">Email:</span>{" "}
                  {client.email ?? "—"}
                </li>
                <li>
                  <span className="font-semibold text-slate-400">Instagram:</span>{" "}
                  {client.instagram ? `@${client.instagram}` : "—"}
                </li>
                {customEntries.map(([k, v]) => (
                  <li key={k}>
                    <span className="font-semibold text-slate-400">{k}:</span> {String(v)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">
                Nessun cliente ancora — scrivi nome e contatti (es. <i>"Mi chiamo Giulia, 333
                1234567"</i>).
              </p>
            )}
          </div>

          {/* Prenotazione creata */}
          <div className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-100">
            <p className="text-sm font-bold text-slate-800">📅 Prenotazione creata</p>
            {appt?.startsAt ? (
              <ul className="mt-2 space-y-1 text-sm text-slate-700">
                <li>
                  <span className="font-semibold text-slate-400">Servizio:</span>{" "}
                  {appt.serviceName ?? "—"}
                </li>
                <li>
                  <span className="font-semibold text-slate-400">Data e ora:</span>{" "}
                  {fmtDateTime(appt.startsAt)}
                </li>
                <li>
                  <span className="font-semibold text-slate-400">Durata:</span>{" "}
                  {appt.durationMinutes ? `${appt.durationMinutes} min` : "—"}
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-400">Stato:</span>{" "}
                  {appt.status ? <StatusBadge status={appt.status} /> : "—"}
                </li>
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">
                Nessuna prenotazione ancora — scrivi un servizio, poi scegli uno degli orari
                proposti (es. <i>"Va bene il primo orario"</i>).
              </p>
            )}
          </div>

          {/* Escalation umana */}
          {pendingApprovals.length > 0 && (
            <div className="space-y-3">
              {pendingApprovals.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-amber-200 bg-amber-50 p-3.5"
                >
                  <p className="text-sm font-bold text-amber-900">⚠️ Richiede la tua conferma</p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-800">{p.question}</p>
                  <Btn kind="primary" onClick={() => void approve(p)} disabled={busy}>
                    {busy ? "Attendi…" : "✅ Approva"}
                  </Btn>
                </div>
              ))}
            </div>
          )}

          {!client && !appt && pendingApprovals.length === 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              Suggerimento: invia un messaggio nella chat per vedere la AI all{"'"}opera. Se l
              {"'"}AI non riconosce un servizio, ti chiederà di approvare manualmente.
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}