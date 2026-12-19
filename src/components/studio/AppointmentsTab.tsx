// Studio AI — tab Prenotazioni: vista giorno+chat, vista settimana a blocchi,
// creazione, status, riprogrammazione.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  dayKey,
  formatTime,
  toLocalInput,
  type AppointmentStatus,
  type BusinessHours,
  type StudioAppointment,
  type StudioClient,
  type StudioService,
  type StudioSettings,
} from "./api";
import { Btn, ErrorNote, Field, inputCls, Modal } from "./ui";
import {
  AppointmentEditModal,
  BLOCK_STYLE,
  ClientChatPanel,
  FALLBACK_END,
  FALLBACK_START,
  MIN_BLOCK_PX,
  RANGE_MARGIN_MIN,
  RescheduleWithDurationModal,
  WEEK_KEYS,
  cleanHandle,
  collapseStudioSidebar,
  digits,
  durationOf,
  endDate,
  formatEnd,
  layoutBlocks,
  minutesOfDay,
  parseHM,
  restoreStudioSidebar,
  CalendarChatView,
} from "./CalendarChatView";

const DAY_NAMES = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"];
const FULL_DAY_NAMES = [
  "Lunedì",
  "Martedì",
  "Mercoledì",
  "Giovedì",
  "Venerdì",
  "Sabato",
  "Domenica",
];
const STATUS_OPTIONS: AppointmentStatus[] = ["pending", "confirmed", "completed", "cancelled"];

/** Lunedì della settimana che contiene `d`. */
function mondayOf(d: Date): Date {
  const copy = new Date(d);
  const dow = (copy.getDay() + 6) % 7; // 0 = lunedì
  copy.setDate(copy.getDate() - dow);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function readStoredView(): "day" | "week" {
  try {
    return sessionStorage.getItem("studio_appt_view") === "week" ? "week" : "day";
  } catch {
    return "day";
  }
}

export function AppointmentsTab() {
  const [weekStart, setWeekStart] = useState(() => {
    const t = new Date();
    return mondayOf(t).toISOString();
  });
  const [appointments, setAppointments] = useState<StudioAppointment[]>([]);
  const [clients, setClients] = useState<StudioClient[]>([]);
  const [services, setServices] = useState<StudioService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [view, setViewState] = useState<"day" | "week">(readStoredView);
  const [agendaKey, setAgendaKey] = useState(0);

  const setView = (v: "day" | "week") => {
    setViewState(v);
    try {
      sessionStorage.setItem("studio_appt_view", v);
    } catch {
      // storage non disponibile: la vista resta comunque attiva per la sessione
    }
  };

  const load = () => {
    setLoading(true);
    const from = weekStart;
    const to = new Date(new Date(from).getTime() + 7 * 86400000).toISOString();
    Promise.all([
      api<{ appointments: StudioAppointment[] }>(
        `/api/studio/appointments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      ),
      api<{ clients: StudioClient[] }>("/api/studio/clients"),
      api<{ services: StudioService[] }>("/api/studio/services"),
    ])
      .then(([a, c, s]) => {
        setAppointments(a.appointments);
        setClients(c.clients);
        setServices(s.services);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [weekStart]);

  return (
    <section>
      <div className="mb-5">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Prenotazioni</h2>
          <p className="mt-1 text-sm text-slate-500">Agenda settimanale del tuo studio.</p>
        </div>
        <div className="mt-4 flex justify-center">
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-lg border border-slate-300">
              <button
                onClick={() => setView("day")}
                className={`px-3 py-2 text-sm font-bold ${view === "day" ? "bg-amber-500 text-slate-950" : "bg-white text-slate-600 hover:bg-slate-50"}`}
              >
                Giorno + Chat
              </button>
              <button
                onClick={() => setView("week")}
                className={`px-3 py-2 text-sm font-bold ${view === "week" ? "bg-amber-500 text-slate-950" : "bg-white text-slate-600 hover:bg-slate-50"}`}
              >
                Settimana
              </button>
            </div>
            <Btn onClick={() => setCreating(true)}>+ Nuovo appuntamento</Btn>
          </div>
        </div>
      </div>
      {view === "day" && (
        <CalendarChatView
          clients={clients}
          agendaKey={agendaKey}
          onChanged={() => {
            setAgendaKey((k) => k + 1);
            load();
          }}
        />
      )}
      {view === "week" && (
        <WeekBlocksView
          weekStart={weekStart}
          onWeekStart={setWeekStart}
          appointments={appointments}
          clients={clients}
          loading={loading}
          loadError={error}
          onChanged={() => {
            setAgendaKey((k) => k + 1);
            load();
          }}
        />
      )}
      {creating && (
        <AppointmentModal
          clients={clients}
          services={services}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            load();
          }}
        />
      )}
    </section>
  );
}

/** Vista SETTIMANA a blocchi: stessa resa della vista giorno (perimetro = durata),
 * barra azioni FISSA sopra i giorni + chat della cliente selezionata a fianco.
 * Una sola schermata, niente scroll verticale (clamp orari 8:00-20:00). */
function WeekBlocksView({
  weekStart,
  onWeekStart,
  appointments,
  clients,
  loading,
  loadError,
  onChanged,
}: {
  weekStart: string;
  onWeekStart: (iso: string) => void;
  appointments: StudioAppointment[];
  clients: StudioClient[];
  loading: boolean;
  loadError: string;
  onChanged: () => void;
}) {
  const [hours, setHours] = useState<BusinessHours | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState<StudioAppointment | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState("");
  // Popup "Conferma/Modifica appuntamento": si apre al click sul blocco.
  const [editOpen, setEditOpen] = useState(false);
  const selBlockRef = useRef<HTMLButtonElement | null>(null);

  // Orari studio: una sola volta (non dipendono dalla settimana).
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

  const days = useMemo(() => {
    const start = new Date(weekStart);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [weekStart]);

  const dayKeys = useMemo(() => days.map((d) => dayKey(d.toISOString())), [days]);

  const byDay = useMemo(() => {
    const map: Record<string, StudioAppointment[]> = {};
    for (const k of dayKeys) map[k] = [];
    for (const a of appointments) {
      const k = dayKey(a.starts_at);
      if (map[k]) map[k].push(a);
    }
    return map;
  }, [appointments, dayKeys]);

  /** Intervallo visibile condiviso dai 7 giorni: unione delle aperture,
   * altrimenti compressione sull'intervallo reale della settimana. */
  const range = useMemo(() => {
    let start: number | null = null;
    let end: number | null = null;
    let fromHours = false;
    if (hours) {
      for (const wk of WEEK_KEYS) {
        const h = hours[wk];
        if (h?.open_day) {
          const o = parseHM(h.open);
          const c = parseHM(h.close);
          if (o != null && c != null && c > o) {
            start = start == null ? o : Math.min(start, o);
            end = end == null ? c : Math.max(end, c);
            fromHours = true;
          }
        }
      }
    }
    if (!fromHours) {
      if (appointments.length > 0) {
        const s = Math.min(...appointments.map((a) => minutesOfDay(a.starts_at)));
        const e = Math.max(...appointments.map((a) => minutesOfDay(endDate(a).toISOString())));
        start = Math.max(FALLBACK_START, s - RANGE_MARGIN_MIN);
        end = Math.min(FALLBACK_END, e + RANGE_MARGIN_MIN);
        if (end - start < 120) end = Math.min(FALLBACK_END, start + 120);
        if (end <= start) {
          start = FALLBACK_START;
          end = FALLBACK_END;
        }
      } else {
        start = FALLBACK_START;
        end = FALLBACK_END;
      }
    }
    return { start: start as number, end: end as number, fromHours };
  }, [hours, appointments]);

  const totalMin = Math.max(60, range.end - range.start);
  const blocksByDay = useMemo(() => {
    const out: Record<string, ReturnType<typeof layoutBlocks>> = {};
    for (const k of dayKeys) {
      const list = [...(byDay[k] ?? [])].sort(
        (a, b) => +new Date(a.starts_at) - +new Date(b.starts_at),
      );
      out[k] = layoutBlocks(list);
    }
    return out;
  }, [byDay, dayKeys]);

  const todayKey = dayKey(new Date().toISOString());
  const weekLabel = `${days[0].toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })} – ${days[6].toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" })}`;
  const countLabel = `${appointments.length} appuntament${appointments.length === 1 ? "o" : "i"} in settimana`;

  const selected = selectedId
    ? (appointments.find((a) => a.id === selectedId) ?? null)
    : null;
  const contact = selected
    ? (clients.find((c) => c.id === selected.client_id) ?? null)
    : null;

  const clearSelection = () => {
    setSelectedId(null);
    setConfirmCancel(false);
    setContactOpen(false);
    setEditOpen(false);
    restoreStudioSidebar();
  };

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

  const closeEditPopup = () => {
    setEditOpen(false);
    restoreStudioSidebar();
  };

  const shiftWeek = (delta: number) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + delta * 7);
    onWeekStart(mondayOf(d).toISOString());
    clearSelection();
  };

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
  const showStatusBtns =
    selected && selected.status !== "completed" && selected.status !== "cancelled";

  const openWhatsApp = () => {
    if (tel) window.open(`https://wa.me/${tel}`, "_blank");
  };
  const openInstagram = () => {
    if (ig) window.open(`https://www.instagram.com/${encodeURIComponent(ig)}`, "_blank");
  };

  const hourMarks: number[] = [];
  for (let h = Math.ceil(range.start / 60); h * 60 <= range.end; h++) hourMarks.push(h);
  const p2 = (n: number) => String(n).padStart(2, "0");

  return (
    <section>
      {/* ---- Barra azioni FISSA sopra i giorni ---- */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => shiftWeek(-1)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            ← Settimana prec.
          </button>
          <button
            onClick={() => {
              onWeekStart(mondayOf(new Date()).toISOString());
              clearSelection();
            }}
            className="rounded-lg px-3 py-1.5 text-xs font-bold text-amber-600 hover:underline"
          >
            Oggi
          </button>
          <button
            onClick={() => shiftWeek(1)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Settimana succ. →
          </button>
          <div className="ml-1 min-w-0">
            <p className="truncate text-sm font-black text-slate-900">{weekLabel}</p>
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

      <ErrorNote message={loadError} />
      <ErrorNote message={error} />

      {loading && appointments.length === 0 ? (
        <p className="py-10 text-center text-slate-400">Caricamento…</p>
      ) : (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch">
          {/* ---- Settimana a blocchi: tutta in una schermata, niente scroll verticale ---- */}
          <div className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
            <div className="overflow-x-auto">
              <div className="min-w-[840px]">
                <div className="flex">
                  <div className="w-11 shrink-0 sm:w-12">
                    <div className="h-12" />
                    <div className="relative h-[440px] lg:h-[560px]">
                      {hourMarks.map((h) => (
                        <span
                          key={h}
                          className="absolute right-1 -translate-y-1/2 text-[10px] font-bold text-slate-400"
                          style={{ top: `${((h * 60 - range.start) / totalMin) * 100}%` }}
                        >
                          {p2(h)}:00
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="grid flex-1 grid-cols-7 gap-1">
                    {days.map((d, i) => {
                      const k = dayKeys[i];
                      const isToday = k === todayKey;
                      const blocks = blocksByDay[k] ?? [];
                      return (
                        <div key={k} className="min-w-0">
                          <p
                            className={`mb-1 rounded-lg px-1 py-1.5 text-center ${
                              isToday ? "bg-amber-100 ring-1 ring-amber-300" : ""
                            }`}
                          >
                            <span className="block text-[10px] font-black uppercase tracking-wide text-slate-400">
                              {DAY_NAMES[i]}
                            </span>
                            <span
                              className={`block text-base font-black ${
                                isToday ? "text-amber-700" : "text-slate-800"
                              }`}
                            >
                              {d.getDate()}
                            </span>
                          </p>
                          <div
                            className={`relative h-[440px] overflow-hidden rounded-xl ring-1 lg:h-[560px] ${
                              isToday ? "bg-amber-50/60 ring-amber-200" : "bg-slate-50 ring-slate-100"
                            }`}
                            title={`${FULL_DAY_NAMES[i]} ${d.getDate()}`}
                            onClick={clearSelection}
                          >
                            {hourMarks.map((h) => (
                              <div
                                key={h}
                                className="absolute inset-x-0 border-t border-slate-200"
                                style={{ top: `${((h * 60 - range.start) / totalMin) * 100}%` }}
                              />
                            ))}
                            {blocks.length === 0 && (
                              <p className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-slate-300">
                                —
                              </p>
                            )}
                            {blocks.map((b) => {
                              const top = ((b.startMin - range.start) / totalMin) * 100;
                              const hPct = ((b.endMin - b.startMin) / totalMin) * 100;
                              const isSel = b.appt.id === selectedId;
                              const style = BLOCK_STYLE[b.appt.status] ?? BLOCK_STYLE.pending;
                              return (
                                <button
                                  key={b.appt.id}
                                  ref={isSel ? selBlockRef : undefined}
                                  onClick={(e) => {
                                    e.stopPropagation();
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
                                  className={`absolute overflow-hidden rounded-md border border-l-4 px-1 py-0.5 text-left transition ${
                                    style
                                  } ${isSel ? "z-10 shadow-lg ring-2 ring-slate-900 ring-offset-1" : "hover:shadow-md"}`}
                                  style={{
                                    top: `${top}%`,
                                    height: `max(${hPct}%, ${MIN_BLOCK_PX}px)`,
                                    left: `calc(${(b.lane / b.lanes) * 100}% + 1px)`,
                                    width: `calc(${100 / b.lanes}% - 2px)`,
                                  }}
                                >
                                  <span className="block truncate text-[10px] font-bold leading-tight">
                                    {formatTime(b.appt.starts_at)} → {formatEnd(b.appt)}
                                  </span>
                                  <span
                                    className={`block truncate text-[11px] font-black leading-tight ${
                                      b.appt.status === "cancelled" ? "line-through" : ""
                                    }`}
                                  >
                                    {b.appt.client_name ?? "Cliente"}
                                  </span>
                                  {b.appt.service_name && (
                                    <span className="block truncate text-[10px] leading-tight opacity-80">
                                      {b.appt.service_name}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
            {!range.fromHours && appointments.length > 0 && (
              <p className="mt-2 text-center text-[11px] text-slate-400">
                Orari di apertura non impostati: vista compressa sull&apos;intervallo reale della
                settimana.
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

function AppointmentModal({
  clients,
  services,
  onClose,
  onSaved,
}: {
  clients: StudioClient[];
  services: StudioService[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [clientId, setClientId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [start, setStart] = useState(toLocalInput(new Date()));
  const [status, setStatus] = useState<AppointmentStatus>("confirmed");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const selectedService = services.find((s) => s.id === serviceId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return setError("Seleziona un cliente.");
    if (!start) return setError("Seleziona data e ora.");
    setBusy(true);
    setError("");
    try {
      await api("/api/studio/appointments", {
        method: "POST",
        body: {
          client_id: clientId,
          service_id: serviceId || null,
          starts_at: new Date(start).toISOString(),
          status,
          notes: notes.trim() || null,
        },
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Nuovo appuntamento" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Cliente *">
          <select className={inputCls} value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">— Seleziona cliente —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Servizio">
          <select
            className={inputCls}
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
          >
            <option value="">— Nessun servizio —</option>
            {services.filter((s) => s.active).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.duration_minutes ?? "?"} min)
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Data e ora *">
            <input
              type="datetime-local"
              className={inputCls}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </Field>
          <Field
            label="Durata"
            hint={selectedService ? `Dal servizio: ${selectedService.duration_minutes} min` : "Dal servizio selezionato"}
          >
            <input className={inputCls} disabled value={selectedService?.duration_minutes != null ? `${selectedService.duration_minutes} min` : "—"} />
          </Field>
        </div>
        <Field label="Stato">
          <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as AppointmentStatus)}>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s === "pending" ? "In attesa" : s === "confirmed" ? "Confermato" : s === "completed" ? "Completato" : "Annullato"}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Note">
          <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <Btn kind="subtle" onClick={onClose}>
            Annulla
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? "Salvataggio…" : "Crea appuntamento"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
