// Studio — tab Prenotazioni: giornata full-screen + chat cliente (split layout).
//
// - Vista GIORNATA: un singolo giorno occupa tutta la larghezza e tutta
//   l'altezza disponibile in UNA schermata (niente scroll verticale della
//   timeline). L'intervallo va dalla prima all'ultima ora di apertura dello
//   studio (GET /api/studio/settings -> business_hours); se non disponibili,
//   si comprime sull'intervallo reale degli appuntamenti + margine 30 min
//   (clamp 8:00-20:00). I blocchi sono posizionati in % (top/height) dentro un
//   contenitore ad altezza fissa, con altezza minima 26px che puo' sovrapporre
//   le linee delle ore quando la giornata e' piena.
// - Ogni blocco mostra inizio, durata e FINE (starts_at + duration_minutes).
// - Click = selezione (ring/ombra). Barra azioni FISSA sopra il calendario:
//   Contatta (WhatsApp wa.me / Instagram, menu se entrambi), Annulla
//   (PUT status cancelled con conferma a due passi), Riprogramma (modal con
//   data/ora + durata), Completa (PUT status completed).
// - Pannello chat a lato: conversazione simulation del cliente selezionato
//   (GET/POST /api/studio/conversations + /messages, stessa logica di
//   DemoChatTab); se non esiste, CTA "Avvia chat con <nome>" che la crea con
//   external_id = client.phone o client.id, channel "simulation".
// - Solo API esistenti, nessun endpoint nuovo. PUT (non PATCH) su
//   /api/studio/appointments/$id come fa AppointmentsTab.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  api,
  dayKey,
  formatTime,
  toLocalInput,
  type AppointmentStatus,
  type BusinessHours,
  type StudioAppointment,
  type StudioClient,
  type StudioSettings,
} from "./api";
import { Btn, ErrorNote, Field, inputCls, Modal, StatusBadge } from "./ui";

export const WEEK_KEYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

export const MIN_BLOCK_PX = 26; // altezza minima leggibile di un blocco
export const RANGE_MARGIN_MIN = 30; // margine sopra/sotto gli appuntamenti in compressione
export const FALLBACK_START = 8 * 60; // 8:00
export const FALLBACK_END = 20 * 60; // 20:00

// Popup modifica prenotazione: collassa la sidebar blu per dare spazio al
// calendario (listener in src/routes/studio.tsx); al restore torna allo
// stato precedente se l'utente l'aveva espansa.
export function collapseStudioSidebar() {
  try {
    window.dispatchEvent(new CustomEvent("studio:collapse-sidebar"));
  } catch {
    // ambiente senza window: ignora
  }
}
export function restoreStudioSidebar() {
  try {
    window.dispatchEvent(new CustomEvent("studio:restore-sidebar"));
  } catch {
    // ambiente senza window: ignora
  }
}

function mondayKeyOf(d: Date): string {
  return dayKey(d.toISOString());
}

/** "HH:MM" -> minuti da mezzanotte, null se non valido. */
export function parseHM(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 24 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/** Solo cifre (per wa.me). */
export function digits(v: string | null | undefined): string {
  return (v ?? "").replace(/\D/g, "");
}

export function cleanHandle(v: string | null | undefined): string {
  return (v ?? "").trim().replace(/^@+/, "").replace(/\s+/g, "");
}

function dayStartOf(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function addDays(key: string, n: number): string {
  const d = dayStartOf(key);
  d.setDate(d.getDate() + n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function minutesOfDay(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

/** Fine appuntamento = starts_at + duration_minutes (default 30). */
export function endDate(a: StudioAppointment): Date {
  const dur = a.duration_minutes ?? 30;
  return new Date(new Date(a.starts_at).getTime() + dur * 60000);
}

export function formatEnd(a: StudioAppointment): string {
  return endDate(a).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

export function durationOf(a: StudioAppointment): number {
  return a.duration_minutes ?? 30;
}

export const BLOCK_STYLE: Record<string, string> = {
  pending: "border-amber-400 bg-amber-100 text-amber-950",
  confirmed: "border-emerald-500 bg-emerald-100 text-emerald-950",
  completed: "border-sky-400 bg-sky-100 text-sky-950",
  cancelled: "border-slate-300 bg-slate-100 text-slate-500",
};

export interface DayBlock {
  appt: StudioAppointment;
  startMin: number;
  endMin: number;
  lane: number;
  lanes: number;
}

/** Assegna corsie agli appuntamenti sovrapposti (side-by-side). */
export function layoutBlocks(list: StudioAppointment[]): DayBlock[] {
  const sorted = [...list].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  type Item = { appt: StudioAppointment; startMin: number; endMin: number };
  const items: Item[] = sorted.map((appt) => {
    const s = minutesOfDay(appt.starts_at);
    const e = Math.max(s + 5, minutesOfDay(endDate(appt).toISOString()));
    return { appt, startMin: s, endMin: e };
  });
  // Gruppi di intervalli sovrapposti (connessione transitiva).
  const groups: Item[][] = [];
  for (const it of items) {
    const g = groups[groups.length - 1];
    if (g && it.startMin < Math.max(...g.map((x) => x.endMin))) {
      g.push(it);
    } else {
      groups.push([it]);
    }
  }
  const out: DayBlock[] = [];
  for (const g of groups) {
    const laneEnd: number[] = [];
    const placed: (DayBlock & { endMin: number })[] = [];
    for (const it of g) {
      let lane = laneEnd.findIndex((e) => e <= it.startMin);
      if (lane === -1) {
        lane = laneEnd.length;
        laneEnd.push(it.endMin);
      } else {
        laneEnd[lane] = it.endMin;
      }
      placed.push({ appt: it.appt, startMin: it.startMin, endMin: it.endMin, lane, lanes: 1 });
    }
    const lanes = laneEnd.length;
    for (const p of placed) {
      p.lanes = lanes;
      out.push(p);
    }
  }
  return out;
}

export function CalendarChatView({
  clients,
  agendaKey,
  onChanged,
}: {
  clients: StudioClient[];
  agendaKey: number;
  onChanged: () => void;
}) {
  const [day, setDay] = useState(() => mondayKeyOf(new Date()));
  const [appointments, setAppointments] = useState<StudioAppointment[]>([]);
  const [hours, setHours] = useState<BusinessHours | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState<StudioAppointment | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  // Popup "Conferma/Modifica appuntamento": si apre al click sul blocco.
  const [editOpen, setEditOpen] = useState(false);
  const selBlockRef = useRef<HTMLButtonElement | null>(null);

  // Orari studio: una sola volta (non dipendono dal giorno).
  useEffect(() => {
    api<{ settings: StudioSettings }>("/api/studio/settings")
      .then((d) => {
        const bh = d.settings?.business_hours;
        if (bh && typeof bh === "object") setHours(bh as BusinessHours);
      })
      .catch(() => {
        // Fallback = compressione sull'intervallo reale (vedi range).
      });
  }, []);

  // Appuntamenti del giorno selezionato.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    const from = dayStartOf(day).toISOString();
    const to = dayStartOf(addDays(day, 1)).toISOString();
    api<{ appointments: StudioAppointment[] }>(
      `/api/studio/appointments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    )
      .then((d) => {
        if (alive) setAppointments(d.appointments);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : "Impossibile caricare.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [day, agendaKey]);

  // La selezione non sopravvive al cambio giorno / ricarica.
  useEffect(() => {
    setSelectedId(null);
    setConfirmCancel(false);
    setContactOpen(false);
    setEditOpen(false);
  }, [day, agendaKey]);

  // Apertura popup = sidebar collassata + focus calendario sulla prenotazione.
  useEffect(() => {
    if (editOpen) {
      collapseStudioSidebar();
      const t = setTimeout(() => {
        try {
          selBlockRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
        } catch {
          // scroll non disponibile: ignora
        }
      }, 60);
      return () => {
        clearTimeout(t);
        restoreStudioSidebar();
      };
    }
    return undefined;
  }, [editOpen]);

  const openEditPopup = () => setEditOpen(true);
  const closeEditPopup = () => {
    setEditOpen(false);
    restoreStudioSidebar();
  };

  const dayDate = useMemo(() => dayStartOf(day), [day]);
  const todayKey = mondayKeyOf(new Date());
  const isToday = day === todayKey;

  const dayAppts = useMemo(
    () => [...appointments].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at)),
    [appointments],
  );

  /** Intervallo visibile: orari di apertura, altrimenti compressione reale. */
  const range = useMemo(() => {
    const wk = WEEK_KEYS[(dayDate.getDay() + 6) % 7];
    const h = hours?.[wk];
    if (h?.open_day) {
      const o = parseHM(h.open);
      const c = parseHM(h.close);
      if (o != null && c != null && c > o) return { start: o, end: c, fromHours: true };
    }
    if (dayAppts.length > 0) {
      const s = Math.min(...dayAppts.map((a) => minutesOfDay(a.starts_at)));
      const e = Math.max(...dayAppts.map((a) => minutesOfDay(endDate(a).toISOString())));
      let start = Math.max(FALLBACK_START, s - RANGE_MARGIN_MIN);
      let end = Math.min(FALLBACK_END, e + RANGE_MARGIN_MIN);
      if (end - start < 120) end = Math.min(FALLBACK_END, start + 120);
      if (end <= start) {
        start = FALLBACK_START;
        end = FALLBACK_END;
      }
      return { start, end, fromHours: false };
    }
    return { start: FALLBACK_START, end: FALLBACK_END, fromHours: false };
  }, [hours, dayDate, dayAppts]);

  const totalMin = Math.max(60, range.end - range.start);
  const blocks = useMemo(() => layoutBlocks(dayAppts), [dayAppts]);

  const selected = selectedId ? (dayAppts.find((a) => a.id === selectedId) ?? null) : null;
  const contact = selected
    ? (clients.find((c) => c.id === selected.client_id) ?? null)
    : null;

  const dayLabel = dayDate.toLocaleDateString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const countLabel = `${dayAppts.length} appuntament${dayAppts.length === 1 ? "o" : "i"}`;

  const shiftDay = (n: number) => setDay((d) => addDays(d, n));

  const doStatus = async (appt: StudioAppointment, status: AppointmentStatus) => {
    setBusyAction(appt.id + status);
    setError("");
    try {
      await api(`/api/studio/appointments/${appt.id}`, { method: "PUT", body: { status } });
      setConfirmCancel(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operazione non riuscita.");
    } finally {
      setBusyAction(null);
    }
  };

  const tel = digits(contact?.phone);
  const ig = cleanHandle(contact?.instagram);
  const canContact = tel !== "" || ig !== "";
  const showStatusBtns = selected && selected.status !== "completed" && selected.status !== "cancelled";

  const openWhatsApp = () => {
    if (tel) window.open(`https://wa.me/${tel}`, "_blank");
  };
  const openInstagram = () => {
    if (ig) window.open(`https://www.instagram.com/${encodeURIComponent(ig)}`, "_blank");
  };

  // Linea "adesso" se si guarda oggi.
  const nowPct = (() => {
    if (!isToday) return null;
    const n = new Date();
    const m = n.getHours() * 60 + n.getMinutes();
    const pct = ((m - range.start) / totalMin) * 100;
    if (pct < 0 || pct > 100) return null;
    return pct;
  })();

  const hourMarks: number[] = [];
  for (let h = Math.ceil(range.start / 60); h * 60 <= range.end; h++) hourMarks.push(h);

  return (
    <section>
      {/* ---- Barra azioni FISSA sopra il calendario ---- */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => shiftDay(-1)}
            aria-label="Giorno precedente"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
          >
            ‹
          </button>
          <button
            onClick={() => setDay(todayKey)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
              isToday ? "bg-amber-100 text-amber-800" : "text-amber-600 hover:underline"
            }`}
          >
            Oggi
          </button>
          <button
            onClick={() => shiftDay(1)}
            aria-label="Giorno successivo"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
          >
            ›
          </button>
          <div className="ml-1 min-w-0">
            <p className="truncate text-sm font-black capitalize text-slate-900">
              {dayLabel}
              {isToday && (
                <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-slate-950">
                  Oggi
                </span>
              )}
            </p>
            <p className="text-xs font-semibold text-slate-400">{countLabel}</p>
          </div>
          {selected && (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <span className="hidden text-xs font-semibold text-slate-400 sm:inline">
                {selected.client_name ?? "Cliente"} · {formatTime(selected.starts_at)}
              </span>
              {canContact && (
                <div className="relative">
                  {tel && ig ? (
                    <>
                      <Btn kind="primary" onClick={() => setContactOpen((o) => !o)}>
                        Contatta ▾
                      </Btn>
                      {contactOpen && (
                        <div className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                          <button
                            onClick={() => {
                              setContactOpen(false);
                              openWhatsApp();
                            }}
                            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <span>💬</span> WhatsApp
                          </button>
                          <button
                            onClick={() => {
                              setContactOpen(false);
                              openInstagram();
                            }}
                            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <span>📸</span> Instagram{ig ? ` @${ig}` : ""}
                          </button>
                        </div>
                      )}
                    </>
                  ) : tel ? (
                    <Btn kind="primary" onClick={openWhatsApp}>
                      Contatta
                    </Btn>
                  ) : (
                    <Btn kind="primary" onClick={openInstagram}>
                      Contatta
                    </Btn>
                  )}
                </div>
              )}
              <Btn kind="subtle" onClick={() => setRescheduling(selected)}>
                Riprogramma
              </Btn>
              {showStatusBtns && (
                <>
                  <Btn
                    kind="ghost"
                    onClick={() => void doStatus(selected, "completed")}
                    disabled={busyAction != null}
                  >
                    {busyAction === selected.id + "completed" ? "Attendi…" : "✓ Completa"}
                  </Btn>
                  {confirmCancel ? (
                    <span className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2 py-1 ring-1 ring-red-200">
                      <span className="text-xs font-bold text-red-700">Confermi?</span>
                      <button
                        onClick={() => void doStatus(selected, "cancelled")}
                        disabled={busyAction != null}
                        className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
                      >
                        {busyAction === selected.id + "cancelled" ? "Attendi…" : "Sì, annulla"}
                      </button>
                      <button
                        onClick={() => setConfirmCancel(false)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50"
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <Btn kind="danger" onClick={() => setConfirmCancel(true)}>
                      Annulla
                    </Btn>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <ErrorNote message={error} />

      {loading ? (
        <p className="py-10 text-center text-slate-400">Caricamento…</p>
      ) : (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch">
          {/* ---- Calendario giornata: tutta in una schermata, niente scroll ---- */}
          <div className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
            {dayAppts.length === 0 ? (
              <div>
                <DayGrid range={range} totalMin={totalMin} hourMarks={hourMarks} nowPct={nowPct}>
                  <p className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-slate-300">
                    Nessun appuntamento in questo giorno
                  </p>
                </DayGrid>
                <p className="mt-2 text-center text-xs text-slate-400">
                  Usa “+ Nuovo appuntamento” per aggiungerne uno.
                </p>
              </div>
            ) : (
              <DayGrid range={range} totalMin={totalMin} hourMarks={hourMarks} nowPct={nowPct}>
                {blocks.map((b) => {
                  const top = ((b.startMin - range.start) / totalMin) * 100;
                  const hPct = ((b.endMin - b.startMin) / totalMin) * 100;
                  const isSel = b.appt.id === selectedId;
                  const style = BLOCK_STYLE[b.appt.status] ?? BLOCK_STYLE.pending;
                  return (
                    <button
                      key={b.appt.id}
                      ref={isSel ? selBlockRef : undefined}
                      onClick={() => {
                        if (isSel) {
                          setSelectedId(null);
                          setConfirmCancel(false);
                          setContactOpen(false);
                        } else {
                          setSelectedId(b.appt.id);
                          setConfirmCancel(false);
                          setContactOpen(false);
                          setEditOpen(true);
                        }
                      }}
                      title={`${b.appt.client_name ?? "Cliente"} · ${formatTime(b.appt.starts_at)} → ${formatEnd(b.appt)}`}
                      className={`absolute overflow-hidden rounded-lg border border-l-4 px-2 py-1 text-left transition ${
                        style
                      } ${isSel ? "z-10 shadow-lg ring-2 ring-slate-900 ring-offset-1" : "hover:shadow-md"}`}
                      style={{
                        top: `${top}%`,
                        height: `max(${hPct}%, ${MIN_BLOCK_PX}px)`,
                        left: `calc(${(b.lane / b.lanes) * 100}% + 2px)`,
                        width: `calc(${100 / b.lanes}% - 4px)`,
                      }}
                    >
                      <span className="block truncate text-[11px] font-bold leading-tight">
                        {formatTime(b.appt.starts_at)} · {durationOf(b.appt)} min →{" "}
                        {formatEnd(b.appt)}
                      </span>
                      <span
                        className={`block truncate text-xs font-black leading-tight ${
                          b.appt.status === "cancelled" ? "line-through" : ""
                        }`}
                      >
                        {b.appt.client_name ?? "Cliente"}
                      </span>
                      {b.appt.service_name && (
                        <span className="block truncate text-[11px] leading-tight opacity-80">
                          {b.appt.service_name}
                        </span>
                      )}
                    </button>
                  );
                })}
              </DayGrid>
            )}
            {!range.fromHours && dayAppts.length > 0 && (
              <p className="mt-2 text-center text-[11px] text-slate-400">
                Orari di apertura non impostati: vista compressa sull&apos;intervallo reale della
                giornata.
              </p>
            )}
          </div>

          {/* ---- Chat cliente, stessa schermata ---- */}
          <div className="w-full shrink-0 xl:w-[380px]">
            <ClientChatPanel appt={selected} contact={contact} onChanged={onChanged} />
          </div>
        </div>
      )}

      {editOpen && selected && !rescheduling && (
        <AppointmentEditModal
          appt={selected}
          contact={contact}
          busyAction={busyAction}
          confirmCancel={confirmCancel}
          onConfirmCancel={setConfirmCancel}
          onContact={openWhatsApp}
          onInstagram={openInstagram}
          onReschedule={() => setRescheduling(selected)}
          onStatus={(st) => void doStatus(selected, st)}
          onClose={closeEditPopup}
        />
      )}
      {rescheduling && (
        <RescheduleWithDurationModal
          appt={rescheduling}
          onClose={() => setRescheduling(null)}
          onSaved={() => {
            setRescheduling(null);
            setEditOpen(false);
            restoreStudioSidebar();
            onChanged();
          }}
        />
      )}
    </section>
  );
}

/** Griglia ore + area relativa per i blocchi (altezza fissa = giornata in una schermata). */
function DayGrid({
  range,
  totalMin,
  hourMarks,
  nowPct,
  children,
}: {
  range: { start: number; end: number };
  totalMin: number;
  hourMarks: number[];
  nowPct: number | null;
  children: ReactNode;
}) {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="flex">
      <div className="w-11 shrink-0 sm:w-12">
        <div className="relative h-[440px] lg:h-[560px]">
          {hourMarks.map((h) => (
            <span
              key={h}
              className="absolute right-1 -translate-y-1/2 text-[10px] font-bold text-slate-400"
              style={{ top: `${((h * 60 - range.start) / totalMin) * 100}%` }}
            >
              {p(h)}:00
            </span>
          ))}
        </div>
      </div>
      <div className="relative h-[440px] flex-1 overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-100 lg:h-[560px]">
        {hourMarks.map((h) => (
          <div
            key={h}
            className="absolute inset-x-0 border-t border-slate-200"
            style={{ top: `${((h * 60 - range.start) / totalMin) * 100}%` }}
          />
        ))}
        {nowPct != null && (
          <div className="absolute inset-x-0 z-10" style={{ top: `${nowPct}%` }}>
            <div className="border-t-2 border-red-500" />
            <span className="absolute -top-1.5 left-1 h-3 w-3 rounded-full bg-red-500 ring-2 ring-white" />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

interface ConvRow {
  id: string;
  external_id: string | null;
  channel: string;
  client_id: string | null;
}

interface MsgRow {
  id: string;
  direction: "in" | "out";
  text: string;
  payload?: unknown;
  created_at: string;
}

interface ChatMsg {
  id: string;
  direction: "in" | "out";
  text: string;
  createdAt: string;
  mine: boolean;
}

function msgKind(payload: unknown): "human" | "bot" {
  if (payload && typeof payload === "object") {
    const k = (payload as Record<string, unknown>).kind;
    if (k === "human") return "human";
  }
  return "bot";
}

function fmtHour(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

/** Pannello chat del cliente selezionato (canale simulation, logica DemoChat). */
export function ClientChatPanel({
  appt,
  contact,
  onChanged,
}: {
  appt: StudioAppointment | null;
  contact: StudioClient | null;
  onChanged: () => void;
}) {
  const [convId, setConvId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "empty" | "ready">("idle");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmDone, setConfirmDone] = useState(false);
  interface ApprovalRow { id: string; status: string; question?: string; kind?: string }
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRow[]>([]);
  const listRef = useRef<HTMLDivElement | null>(null);

  const key = appt ? (appt.client_id ?? appt.client_name ?? appt.id) : null;

  useEffect(() => {
    setConvId(null);
    setMsgs([]);
    setDraft("");
    setError("");
    setConfirmDone(false);
    setPendingApprovals([]);
    if (!appt || !contact) {
      setState("idle");
      return;
    }
    let alive = true;
    setState("loading");
    const phoneExt = digits(contact.phone);
    const candidates = [phoneExt, contact.id].filter(Boolean);
    api<{ conversations: ConvRow[] }>("/api/studio/conversations?channel=simulation")
      .then(async (d) => {
        if (!alive) return;
        const found =
          d.conversations.find((c) => c.client_id === contact.id) ??
          d.conversations.find((c) => c.external_id != null && candidates.includes(c.external_id));
        if (!found) {
          setState("empty");
          return;
        }
        setConvId(found.id);
        const m = await api<{ messages: MsgRow[] }>(
          `/api/studio/conversations/${found.id}/messages`,
        );
        if (!alive) return;
        setMsgs(
          m.messages.map((x) => ({
            id: x.id,
            direction: x.direction === "out" ? "out" : "in",
            text: x.text,
            createdAt: x.created_at,
            mine: x.direction === "out" && msgKind(x.payload) === "human",
          })),
        );
        setState("ready");
        // Approvazioni pendenti legate a questa conversazione (stesso flusso DemoChatTab).
        api<{ approvals: ApprovalRow[] }>("/api/studio/approvals")
          .then((d) => {
            if (!alive) return;
            setPendingApprovals(
              (d.approvals ?? []).filter((a) => a.status === "pending"),
            );
          })
          .catch(() => {
            // best-effort: il pulsante resta comunque disponibile se c'e' un appuntamento
          });
      })
      .catch((e) => {
        if (alive) {
          setError(e instanceof Error ? e.message : "Impossibile caricare la chat.");
          setState("empty");
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy, state]);

  if (!appt) {
    return (
      <div className="flex h-full min-h-[16rem] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center shadow-sm">
        <p className="text-3xl">💬</p>
        <p className="mt-2 text-sm font-bold text-slate-700">Chat cliente</p>
        <p className="mt-1 max-w-[16rem] text-xs leading-relaxed text-slate-400">
          Seleziona un appuntamento dal calendario per vedere qui la conversazione con la cliente.
        </p>
      </div>
    );
  }

  if (!contact) {
    return (
      <div className="flex h-full min-h-[16rem] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center shadow-sm">
        <p className="text-3xl">👤</p>
        <p className="mt-2 text-sm font-bold text-slate-700">
          {appt.client_name ?? "Cliente"} — nessun contatto collegato
        </p>
        <p className="mt-1 max-w-[16rem] text-xs leading-relaxed text-slate-400">
          Questo appuntamento non e&apos; collegato a un&apos;anagrafica cliente, quindi non c&apos;e&apos;
          una conversazione da mostrare. Collegalo da Clienti per attivare la chat.
        </p>
      </div>
    );
  }

  const externalId = digits(contact.phone) || contact.id;

  const startChat = async () => {
    setBusy(true);
    setError("");
    try {
      const resp = await api<{ reply: string; conversationId: string }>(
        "/api/studio/conversations",
        { method: "POST", body: { channel: "simulation", external_id: externalId, text: "Ciao!" } },
      );
      setConvId(resp.conversationId);
      setMsgs([
        { id: `local-${Date.now()}`, direction: "in", text: "Ciao!", createdAt: new Date().toISOString(), mine: false },
        { id: `ai-${Date.now()}`, direction: "out", text: resp.reply, createdAt: new Date().toISOString(), mine: false },
      ]);
      setState("ready");
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossibile avviare la chat.");
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || busy || !convId) return;
    setBusy(true);
    setError("");
    setDraft("");
    setMsgs((h) => [
      ...h,
      { id: `local-${Date.now()}`, direction: "in", text, createdAt: new Date().toISOString(), mine: false },
    ]);
    try {
      const resp = await api<{ reply: string }>(`/api/studio/conversations/${convId}/messages`, {
        method: "POST",
        body: { text },
      });
      setMsgs((h) => [
        ...h,
        { id: `ai-${Date.now()}`, direction: "out", text: resp.reply, createdAt: new Date().toISOString(), mine: false },
      ]);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nell'invio del messaggio.");
    } finally {
      setBusy(false);
    }
  };

  // "Conferma e invia appuntamento": riusa gli endpoint esistenti.
  // 1) approva le eventuali approvazioni pendenti (POST /api/studio/approvals);
  // 2) conferma la prenotazione (PUT status confirmed);
  // 3) invia il messaggio di chiusura con data/ora (POST .../messages direction out);
  // 4) aggiorna UI (calendario + chat, pulsante che sparisce).
  const confirmAndSend = async () => {
    if (!appt || !convId || confirmBusy || confirmDone) return;
    setConfirmBusy(true);
    setError("");
    try {
      for (const pa of pendingApprovals) {
        try {
          await api("/api/studio/approvals", {
            method: "POST",
            body: { approvalId: pa.id, approved: true },
          });
        } catch {
          // singola approvazione fallita: prosegui con le altre
        }
      }
      setPendingApprovals([]);
      if (appt.status !== "confirmed") {
        await api(`/api/studio/appointments/${appt.id}`, {
          method: "PUT",
          body: { status: "confirmed" },
        });
      }
      const when = new Date(appt.starts_at).toLocaleString("it-IT", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      });
      const first = (contact?.name ?? appt.client_name ?? "").split(" ")[0] || "Grazie";
      const closing = `Grazie${first && first !== "Grazie" ? ` ${first}` : ""}! Appuntamento confermato per ${when}. A presto!`;
      const resp = await api<{ message?: { id: string; created_at: string } }>(
        `/api/studio/conversations/${convId}/messages`,
        { method: "POST", body: { text: closing, direction: "out" } },
      );
      setMsgs((h) => [
        ...h,
        {
          id: String(resp.message?.id ?? `human-${Date.now()}`),
          direction: "out",
          text: closing,
          createdAt: String(resp.message?.created_at ?? new Date().toISOString()),
          mine: true,
        },
      ]);
      setConfirmDone(true);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Conferma non riuscita.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const showConfirmBtn =
    state === "ready" && convId != null && !confirmDone && appt.status !== "cancelled" && appt.status !== "completed";

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3 text-slate-950">
        <p className="flex items-center gap-2 text-sm font-black">
          <span>💬</span>
          <span className="truncate">Chat con {contact.name}</span>
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] font-semibold opacity-80">
          <span className="rounded-full bg-slate-950/20 px-2 py-0.5">canale: simulazione</span>
          {contact.phone && <span>{contact.phone}</span>}
          {contact.instagram && <span>@{cleanHandle(contact.instagram)}</span>}
        </p>
      </div>

      {state === "loading" || state === "idle" ? (
        <p className="bg-[#efeae2] px-4 py-10 text-center text-sm text-slate-500">Caricamento…</p>
      ) : state === "empty" ? (
        <div className="bg-[#efeae2] px-4 py-10 text-center">
          <p className="text-sm font-semibold text-slate-600">
            Nessuna conversazione con {contact.name}.
          </p>
          <Btn kind="primary" onClick={() => void startChat()} disabled={busy}>
            {busy ? "Avvio…" : `Avvia chat con ${contact.name.split(" ")[0]}`}
          </Btn>
          {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
        </div>
      ) : (
        <>
          <div ref={listRef} className="flex min-h-[16rem] flex-1 flex-col gap-3 overflow-y-auto bg-[#efeae2] p-4">
            {msgs.length === 0 && (
              <p className="self-center rounded-2xl bg-slate-950/85 px-4 py-3 text-center text-xs text-white">
                Conversazione trovata ma senza messaggi. Scrivi qui sotto per iniziare.
              </p>
            )}
            {msgs.map((m) => (
              <div
                key={m.id}
                className={`flex max-w-[85%] flex-col ${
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
                  {m.direction === "in" ? "Cliente · " : m.mine ? "Tu (studio) · " : "Assistente AI · "}
                  {fmtHour(m.createdAt)}
                </span>
              </div>
            ))}
            {busy && (
              <div className="flex max-w-[85%] flex-col self-start">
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
            {error && <p className="mb-2 text-xs font-semibold text-red-600">{error}</p>}
            {showConfirmBtn && (
              <button
                onClick={() => void confirmAndSend()}
                disabled={confirmBusy || busy}
                className="mb-2 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {confirmBusy
                  ? "Conferma in corso..."
                  : appt.status === "confirmed"
                    ? "Conferma e invia appuntamento"
                    : "Conferma e invia appuntamento"}
              </button>
            )}
            {confirmDone && (
              <p className="mb-2 rounded-lg bg-emerald-50 px-3 py-2 text-center text-xs font-bold text-emerald-700">
                Appuntamento confermato e messaggio inviato.
              </p>
            )}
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
                placeholder={`Scrivi a ${contact.name.split(" ")[0]}… (Invio per inviare)`}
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
          </div>
        </>
      )}
    </div>
  );
}

/** Popup "Conferma/Modifica appuntamento": overlay semi-trasparente (il
 * calendario resta visibile dietro), pannello max-w-md. Dettagli + azioni:
 * Contatta (wa.me/IG), Riprogramma (flusso esistente), Completa, Annulla
 * (conferma a due passi). */
export function AppointmentEditModal({
  appt,
  contact,
  busyAction,
  confirmCancel,
  onConfirmCancel,
  onContact,
  onInstagram,
  onReschedule,
  onStatus,
  onClose,
}: {
  appt: StudioAppointment;
  contact: StudioClient | null;
  busyAction: string | null;
  confirmCancel: boolean;
  onConfirmCancel: (v: boolean) => void;
  onContact: () => void;
  onInstagram: () => void;
  onReschedule: () => void;
  onStatus: (st: AppointmentStatus) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const tel = digits(contact?.phone);
  const ig = cleanHandle(contact?.instagram);
  const showStatusBtns = appt.status !== "completed" && appt.status !== "cancelled";
  const when = new Date(appt.starts_at).toLocaleString("it-IT", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-20"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Conferma/Modifica appuntamento"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Conferma/Modifica appuntamento</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Chiudi"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        <div className="mt-4 space-y-2 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700 ring-1 ring-slate-100">
          <p>
            <span className="font-semibold text-slate-400">Cliente:</span>{" "}
            <span className="font-bold text-slate-900">{appt.client_name ?? "Cliente"}</span>
          </p>
          {appt.service_name && (
            <p>
              <span className="font-semibold text-slate-400">Servizio:</span> {appt.service_name}
            </p>
          )}
          <p>
            <span className="font-semibold text-slate-400">Quando:</span>{" "}
            <span className="font-bold capitalize">{when}</span>
          </p>
          <p>
            <span className="font-semibold text-slate-400">Durata:</span> {durationOf(appt)} min{" "}
            <span className="font-semibold text-slate-400">(fine {formatEnd(appt)})</span>
          </p>
          <p className="flex items-center gap-2">
            <span className="font-semibold text-slate-400">Stato:</span>{" "}
            <StatusBadge status={appt.status} />
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {(tel || ig) && (
            <>
              {tel && (
                <Btn kind="primary" onClick={onContact}>
                  Contatta WhatsApp
                </Btn>
              )}
              {ig && (
                <Btn kind="primary" onClick={onInstagram}>
                  Contatta Instagram
                </Btn>
              )}
            </>
          )}
          <Btn kind="subtle" onClick={onReschedule}>
            Riprogramma
          </Btn>
          {showStatusBtns && (
            <>
              <Btn kind="ghost" onClick={() => onStatus("completed")} disabled={busyAction != null}>
                {busyAction === appt.id + "completed" ? "Attendi..." : "Completa"}
              </Btn>
              {confirmCancel ? (
                <span className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2 py-1 ring-1 ring-red-200">
                  <span className="text-xs font-bold text-red-700">Confermi?</span>
                  <button
                    onClick={() => onStatus("cancelled")}
                    disabled={busyAction != null}
                    className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
                  >
                    {busyAction === appt.id + "cancelled" ? "Attendi..." : "Si, annulla"}
                  </button>
                  <button
                    onClick={() => onConfirmCancel(false)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    No
                  </button>
                </span>
              ) : (
                <Btn kind="danger" onClick={() => onConfirmCancel(true)}>
                  Annulla
                </Btn>
              )}
            </>
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <Btn kind="subtle" onClick={onClose}>
            Chiudi
          </Btn>
        </div>
      </div>
    </div>
  );
}

/** Riprogrammazione con data/ora + eventuale cambio durata (PUT esistente). */
export function RescheduleWithDurationModal({
  appt,
  onClose,
  onSaved,
}: {
  appt: StudioAppointment;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [start, setStart] = useState(toLocalInput(new Date(appt.starts_at)));
  const [duration, setDuration] = useState(String(durationOf(appt)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!start) return setError("Seleziona data e ora.");
    const dur = Math.max(5, Math.round(Number(duration) || 0));
    if (!dur) return setError("Inserisci una durata valida (minuti).");
    setBusy(true);
    setError("");
    try {
      await api(`/api/studio/appointments/${appt.id}`, {
        method: "PUT",
        body: { starts_at: new Date(start).toISOString(), duration_minutes: dur },
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Salvataggio non riuscito.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Riprogramma appuntamento" onClose={onClose}>
      <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
        <span className="font-semibold">{appt.client_name ?? "Cliente"}</span>
        {appt.service_name ? ` · ${appt.service_name}` : ""} ·{" "}
        <span className="font-semibold">
          {formatTime(appt.starts_at)} · {durationOf(appt)} min → {formatEnd(appt)}
        </span>
      </p>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nuova data e ora *">
          <input
            type="datetime-local"
            className={inputCls}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="Durata (minuti)">
          <input
            type="number"
            min={5}
            step={5}
            className={inputCls}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </Field>
        <div className="flex items-center gap-2">
          <StatusBadge status={appt.status} />
        </div>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <Btn kind="subtle" onClick={onClose}>
            Annulla
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? "Salvataggio…" : "Salva nuova data"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
