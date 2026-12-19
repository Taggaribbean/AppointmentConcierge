// AppointmentConcierge — tab Riepilogo: contatti del giorno, calendario settimanale
// in stile iPhone (blocchi proporzionali alla durata), % occupazione, metriche e
// pannello cliente laterale (slide-over) con CTA WhatsApp / Instagram.
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api, formatDate, formatPrice, type StudioClient } from "./api";
import { ErrorNote } from "./ui";

const DAY_FULL = [
  "Lunedì",
  "Martedì",
  "Mercoledì",
  "Giovedì",
  "Venerdì",
  "Sabato",
  "Domenica",
] as const;

interface OverviewAppointment {
  id: string;
  client_id: string | null;
  client_name: string | null;
  client_phone: string | null;
  client_email: string | null;
  client_instagram: string | null;
  client_notes: string | null;
  client_custom_fields: Record<string, string> | null;
  service_name: string | null;
  starts_at: string;
  duration_minutes: number;
  status: string;
  price_cents: number | null;
}

interface OverviewDay {
  date: string;
  name: string;
  appointments: OverviewAppointment[];
  occupied_minutes: number;
  available_minutes: number;
  open_minutes: number;
  close_minutes: number;
  occupancy_pct: number | null;
}

interface OverviewConvDetail {
  id: string;
  channel: string;
  external_id: string | null;
  client_name: string | null;
  in_count: number;
  out_count: number;
  updated_at: string | null;
}

interface OverviewApproval {
  id: string;
  kind: string;
  question: string;
  context: Record<string, unknown>;
  status: string;
  human_note: string | null;
  created_at: string;
  resolved_at: string | null;
  channel: string;
  client_name: string | null;
}

interface OverviewTodayAppt {
  id: string;
  client_name: string | null;
  service_name: string | null;
  starts_at: string;
  duration_minutes: number;
  status: string;
  price_cents: number | null;
}

interface OverviewData {
  contacts: {
    today_total: number;
    da_gestire: number;
    da_confermare: number;
    gestiti: number;
    buckets_detail?: {
      da_gestire: OverviewConvDetail[];
      da_confermare: OverviewConvDetail[];
      gestiti: OverviewConvDetail[];
    };
  };
  week: { start: string; days: OverviewDay[] };
  metrics: {
    new_clients_30d: number;
    new_clients_detail?: { id: string; name: string; phone: string | null; created_at: string }[];
    top_service: { name: string; bookings: number } | null;
    top_services_detail?: { name: string; bookings: number }[];
    potential_revenue_cents: number;
    revenue_detail?: {
      service_name: string | null;
      client_name: string | null;
      starts_at: string;
      price_cents: number | null;
    }[];
    pending_approvals: number;
  };
  approvals_detail?: OverviewApproval[];
  today_appointments?: OverviewTodayAppt[];
}

const MIN_PX = 24; // altezza minima blocco appuntamento
const PX_PER_HOUR = 60; // scala calendario: 60px/h

/** Lunedì (00:00 locale) della settimana che contiene `d`. */
function mondayOf(d: Date): Date {
  const copy = new Date(d);
  const dow = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - dow);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Chiave locale YYYY-MM-DD. */
function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function labelWeek(start: Date): string {
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return `${start.getDate()} ${start.toLocaleDateString("it-IT", { month: "short" })} – ${end.getDate()} ${end.toLocaleDateString("it-IT", { month: "short" })} ${end.getFullYear()}`;
}

/** Solo cifre (per wa.me). */
function digits(v: string | null): string {
  return (v ?? "").replace(/\D/g, "");
}

const clamp2 =
  "overflow-hidden text-ellipsis [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]";

const STATUS_RING: Record<string, string> = {
  pending: "border-l-amber-500",
  confirmed: "border-l-emerald-500",
  completed: "border-l-sky-500",
  cancelled: "border-l-slate-400",
};

export function OverviewTab() {
  const [current, setCurrent] = useState<OverviewData | null>(null);
  const [next, setNext] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [showNext, setShowNext] = useState(false);
  const [selected, setSelected] = useState<OverviewAppointment | null>(null);
  const [detail, setDetail] =
    useState<null | { kind: "new_clients" | "top_services" | "revenue" | "approvals" | "bucket" | "today"; bucket?: "da_gestire" | "da_confermare" | "gestiti" }>(null);

  const loadOverview = () => {
    setLoading(true);
    setError("");
    const nextStart = new Date(weekStart);
    nextStart.setDate(nextStart.getDate() + 7);
    return Promise.all([
      api<OverviewData>(`/api/studio/overview?week=${encodeURIComponent(dateKey(weekStart))}`),
      api<OverviewData>(
        `/api/studio/overview?week=${encodeURIComponent(dateKey(nextStart))}`,
      ),
    ])
      .then(([cc, n]) => {
        setCurrent(cc);
        setNext(n);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  const weekStart = useMemo(() => {
    const base = mondayOf(new Date());
    base.setDate(base.getDate() + weekOffset * 7);
    return base;
  }, [weekOffset]);

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart]);

  const todayKey = dateKey(new Date());

  if (loading && !current) {
    return <p className="py-10 text-center text-slate-400">Caricamento…</p>;
  }

  const c = current ?? PLACEHOLDER; // i bucket mostrano "—" finché non c'è il primo fetch

  return (
    <section className="space-y-6">
      <ErrorNote message={error} />

      {/* Metriche (cliccabili: aprono il dettaglio) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          icon="🆕"
          label="Nuovi clienti"
          value={current ? String(current.metrics.new_clients_30d) : "—"}
          sub={current !== null ? "ultimi 30 giorni" : undefined}
          accent="text-amber-600"
          onClick={() => setDetail({ kind: "new_clients" })}
        />
        <MetricCard
          icon="⭐"
          label="Servizio top"
          value={current?.metrics.top_service?.name ?? "—"}
          sub={
            current?.metrics.top_service
              ? `${current.metrics.top_service.bookings} prenotazioni / 30 gg`
              : undefined
          }
          accent="text-emerald-600"
          onClick={() => setDetail({ kind: "top_services" })}
        />
        <MetricCard
          icon="💶"
          label="Introiti potenziali"
          value={current ? formatPrice(current.metrics.potential_revenue_cents) : "—"}
          sub={current !== null ? "prenotazioni della settimana" : undefined}
          accent="text-sky-700"
          onClick={() => setDetail({ kind: "revenue" })}
        />
        <MetricCard
          icon="🛎️"
          label="Coda approvazioni"
          value={current !== null ? String(current.metrics.pending_approvals) : "—"}
          sub={current !== null ? "richieste da esaminare" : undefined}
          accent="text-orange-600"
          onClick={() => setDetail({ kind: "approvals" })}
        />
      </div>

      {/* Contatti del giorno */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={() => setDetail({ kind: "today" })}
            className="group rounded-lg text-left transition hover:opacity-80"
            title="Vedi le prenotazioni di oggi in tabella"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Contatti del giorno <span className="text-amber-500 transition group-hover:translate-x-0.5 group-hover:text-amber-600">›</span>
            </h3>
            <p className="text-sm text-slate-500">
              {current !== null
                ? `${current.contacts.today_total} conversazioni iniziate oggi · tocca per le prenotazioni di oggi`
                : "Conversazioni iniziate oggi"}
            </p>
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Bucket
            label="Da gestire"
            hint="Arrivati oggi, serve una risposta"
            value={c.contacts.da_gestire}
            cls="border-amber-300 bg-amber-50"
            badge="bg-amber-500 text-white"
            onClick={() => setDetail({ kind: "bucket", bucket: "da_gestire" })}
          />
          <Bucket
            label="Da confermare"
            hint="Slot proposti, in attesa della scelta"
            value={c.contacts.da_confermare}
            cls="border-orange-200 bg-orange-50"
            badge="bg-orange-500 text-white"
            onClick={() => setDetail({ kind: "bucket", bucket: "da_confermare" })}
          />
          <Bucket
            label="Gestiti"
            hint="Risposti e/o chiusi"
            value={c.contacts.gestiti}
            cls="border-emerald-200 bg-emerald-50"
            badge="bg-emerald-500 text-white"
            onClick={() => setDetail({ kind: "bucket", bucket: "gestiti" })}
          />
        </div>
      </div>

      {/* Calendario settimanale */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Calendario</h3>
            <p className="text-sm text-slate-500">{current ? labelWeek(weekStart) : "Settimana"}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setWeekOffset((o) => o - 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              aria-label="Settimana precedente"
            >
              ←
            </button>
            <button
              onClick={() => setWeekOffset(0)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                weekOffset === 0
                  ? "bg-amber-500 text-slate-950"
                  : "border border-slate-300 text-slate-600 hover:bg-slate-50"
              }`}
            >
              Questa settimana
            </button>
            <button
              onClick={() => setWeekOffset((o) => o + 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              aria-label="Settimana successiva"
            >
              →
            </button>
            {weekOffset === 0 && (
              <div className="ml-1 flex items-center overflow-hidden rounded-lg border border-slate-300 text-sm font-semibold">
                <button
                  onClick={() => setShowNext(false)}
                  className={`px-3 py-1.5 ${!showNext ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}
                >
                  Corrente
                </button>
                <button
                  onClick={() => setShowNext(true)}
                  className={`px-3 py-1.5 ${showNext ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}
                >
                  Prossima
                </button>
              </div>
            )}
          </div>
        </div>
        <WeekTimeline
          days={c.week.days}
          highlightKey={todayKey}
          onSelect={setSelected}
          onTodayClick={() => setDetail({ kind: "today" })}
        />
        {showNext && weekOffset === 0 && (
          <div className="mt-6">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              Settimana successiva
            </p>
            <WeekTimeline days={next?.week.days ?? []} highlightKey={todayKey} onSelect={setSelected} />
          </div>
        )}
      </div>

      {detail && current && (
        <DetailModal
          detail={detail}
          data={current}
          onClose={() => setDetail(null)}
          onRefresh={loadOverview}
        />
      )}

      {selected && (
        <SlideOver
          appt={selected}
          onClose={() => setSelected(null)}
          onWhatsApp={() => {
            const tel = digits(selected.client_phone);
            if (tel) window.open(`https://wa.me/${tel}`, "_blank");
          }}
          onInstagram={() => {
            const ig = (selected.client_instagram ?? "")
              .replace(/^@/, "")
              .replace(/^https?:\/\/(www\.)?instagram\.com\//, "")
              .replace(/\/.*$/, "")
              .trim();
            if (ig) window.open(`https://www.instagram.com/${encodeURIComponent(ig)}`, "_blank");
          }}
        />
      )}
    </section>
  );
}

const DAYS_TEMPLATE: OverviewDay[] = [
  "Lun",
  "Mar",
  "Mer",
  "Gio",
  "Ven",
  "Sab",
  "Dom",
].map((name) => ({
  date: "",
  name,
  appointments: [],
  occupied_minutes: 0,
  available_minutes: 0,
  open_minutes: 540,
  close_minutes: 1080,
  occupancy_pct: null,
}));

// Carta vuota per il primo render: i bucket mostrano 0/+ senza numeri reali.
const PLACEHOLDER: OverviewData = {
  contacts: { today_total: 0, da_gestire: 0, da_confermare: 0, gestiti: 0 },
  week: { start: "", days: DAYS_TEMPLATE },
  metrics: {
    new_clients_30d: 0,
    top_service: null,
    potential_revenue_cents: 0,
    pending_approvals: 0,
  },
};

function WeekTimeline({
  days,
  highlightKey,
  onSelect,
  onTodayClick,
}: {
  days: OverviewDay[];
  highlightKey: string;
  onSelect: (a: OverviewAppointment) => void;
  onTodayClick?: () => void;
}) {
  const [start, setStart] = useState(9);
  const [end, setEnd] = useState(23);

  useEffect(() => {
    let s = 9;
    let e = 23;
    if (days.length) {
      const opens = Math.min(...days.map((d) => d.open_minutes));
      s = Math.min(9, Math.floor(opens / 60));
      const ends = days.map((d) => d.close_minutes);
      for (const d of days) {
        for (const a of d.appointments) {
          const st = new Date(a.starts_at);
          ends.push(st.getHours() * 60 + st.getMinutes() + a.duration_minutes);
        }
      }
      e = Math.max(23, Math.ceil((Math.max(...ends) + 60) / 60));
    }
    setStart(s);
    setEnd(e);
  }, [days]);

  if (days.length === 0) return null;

  return (
    <div className="flex gap-2">
      <div className="hidden pt-10 sm:block" style={{ width: 52 }}>
        {Array.from({ length: end - start }, (_, i) => {
          const h = start + i;
          return (
            <div key={h} className="relative pr-2" style={{ height: PX_PER_HOUR }}>
              <span className="absolute -top-1.5 right-0 text-[9px] font-semibold leading-3 text-slate-400">
                {pad(h)}:00
              </span>
            </div>
          );
        })}
      </div>
      <div className="grid flex-1 grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((day) => {
          const d = new Date(`${day.date}T00:00:00`);
          const isToday = day.date !== "" && day.date === highlightKey;
          return (
            <div key={day.date + day.name} className="min-w-0">
              {isToday && onTodayClick ? (
                <button
                  onClick={onTodayClick}
                  title="Vedi le prenotazioni di oggi in tabella"
                  className="mb-1 block w-full cursor-pointer rounded-lg bg-amber-500 px-1 py-1.5 text-center text-slate-950 shadow-sm transition hover:bg-amber-400"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wide sm:text-xs">{day.name}</p>
                  <p className="text-sm font-black leading-tight text-slate-950 sm:text-base">
                    {day.date ? d.getDate() : "·"} <span aria-hidden>›</span>
                  </p>
                </button>
              ) : (
                <div
                  className={`mb-1 rounded-lg px-1 py-1.5 text-center ${
                    isToday ? "bg-amber-500 text-slate-950 shadow-sm" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wide sm:text-xs">{day.name}</p>
                  <p
                    className={`text-sm font-black leading-tight sm:text-base ${
                      isToday ? "text-slate-950" : "text-slate-800"
                    }`}
                  >
                    {day.date ? d.getDate() : "·"}
                  </p>
                </div>
              )}
              <div
                className={`relative overflow-hidden rounded-xl border bg-white ${
                  isToday ? "border-amber-400 ring-2 ring-amber-100" : "border-slate-200"
                }`}
                style={{ minHeight: 80 }}
              >
                <div className="pointer-events-none absolute left-0 right-0 top-0 z-0">
                  {Array.from({ length: end - start }, (_, i) => (
                    <div
                      key={i}
                      className="border-b border-dashed border-slate-100"
                      style={{ height: PX_PER_HOUR }}
                    />
                  ))}
                </div>
                {day.appointments.map((a) => {
                  const h = new Date(a.starts_at);
                  const hMin = h.getHours() * 60 + h.getMinutes();
                  if (hMin < start * 60 || hMin >= end * 60) return null;
                  const top = hMin - start * 60;
                  const height = Math.max(MIN_PX, ((a.duration_minutes / 60) * PX_PER_HOUR) / 1);
                  return (
                    <button
                      key={a.id}
                      onClick={() => onSelect(a)}
                      title={`${a.service_name ?? "Servizio"} — ${a.client_name ?? "Cliente"} (${a.duration_minutes} min) — tocca per dettagli`}
                      className={`absolute left-1 right-1 z-10 cursor-pointer rounded-md border-l-4 bg-amber-500/90 px-1.5 py-1 text-left text-slate-950 shadow-sm transition hover:bg-amber-400 ${
                        STATUS_RING[a.status] ?? "border-l-amber-600"
                      }`}
                      style={{ top: top + 2, height: height - 4 }}
                    >
                      <span className={`block text-[9px] font-black leading-none ${clamp2}`}>
                        {h.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}{" "}
                        {a.service_name ?? "Servizio"}
                      </span>
                      <span className={`mt-0.5 block text-[9px] font-semibold leading-tight ${clamp2}`}>
                        {a.client_name ?? "Cliente"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-1 text-center">
                {day.occupancy_pct == null ? (
                  <span className="text-[10px] font-semibold text-slate-300">—</span>
                ) : (
                  <span
                    className={`text-[10px] font-bold ${
                      day.occupancy_pct === 0
                        ? "text-slate-300"
                        : day.occupancy_pct >= 80
                          ? "text-orange-600"
                          : "text-emerald-600"
                    }`}
                  >
                    {day.occupancy_pct}%
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  sub,
  accent,
  onClick,
}: {
  icon: string;
  label: string;
  value: string;
  sub?: string;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title="Vedi dettaglio"
      className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-amber-300 hover:shadow-md"
    >
      <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
        <span>
          {icon} {label}
        </span>
        <span className="text-base font-black text-amber-500" aria-hidden>›</span>
      </p>
      <p className={`mt-1.5 text-xl font-black leading-tight ${accent} ${clamp2}`}>{value}</p>
      {sub ? <p className="mt-0.5 text-[11px] text-slate-400">vedi dettaglio · {sub}</p> : null}
    </button>
  );
}

function Bucket({
  label,
  hint,
  value,
  cls,
  badge,
  onClick,
}: {
  label: string;
  hint: string;
  value: number;
  cls: string;
  badge: string;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title="Vedi dettaglio"
      className={`cursor-pointer rounded-xl border p-4 text-left transition hover:shadow-md ${cls} hover:border-amber-300`}
    >
      <p className="flex items-center justify-between text-sm font-bold text-slate-800">
        <span>{label}</span>
        <span className="text-base font-black text-slate-400" aria-hidden>›</span>
      </p>
      <p className="text-xs text-slate-500">{hint}</p>
      <p className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 text-sm font-black ${badge}`}>
        {value}
      </p>
    </button>
  );
}

type DetailKind =
  | { kind: "new_clients" | "top_services" | "revenue" | "approvals" | "today" }
  | { kind: "bucket"; bucket: "da_gestire" | "da_confermare" | "gestiti" };

const DETAIL_TITLES: Record<string, string> = {
  new_clients: "Nuovi clienti (ultimi 30 giorni)",
  top_services: "Servizi piu prenotati (30 giorni)",
  revenue: "Introiti potenziali della settimana",
  approvals: "Coda approvazioni",
  bucket_da_gestire: "Contatti da gestire",
  bucket_da_confermare: "Contatti da confermare",
  bucket_gestiti: "Contatti gestiti",
  today: "Prenotazioni di oggi",
};

const BUCKET_LABELS: Record<string, string> = {
  da_gestire: "Da gestire",
  da_confermare: "Da confermare",
  gestiti: "Gestiti",
};

function channelBadge(channel: string): string {
  if (channel === "whatsapp") return "bg-emerald-100 text-emerald-700";
  if (channel === "instagram") return "bg-pink-100 text-pink-700";
  return "bg-slate-100 text-slate-500";
}

function channelLabel(channel: string): string {
  if (channel === "whatsapp") return "WhatsApp";
  if (channel === "instagram") return "Instagram";
  return "Simulazione";
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })} ${d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`;
}

/** Riepilogo leggibile del draft di prenotazione dentro context (kind=confirm_booking). */
function draftSummary(ctx: Record<string, unknown>): string | null {
  const d = ctx.draft && typeof ctx.draft === "object" ? (ctx.draft as Record<string, unknown>) : null;
  if (!d) return null;
  const bits: string[] = [];
  const svc = d.serviceName ?? d.serviceId;
  if (svc) bits.push(`servizio: ${String(svc)}`);
  const when = d.startsAt ?? d.startsA ?? d.startsB;
  if (when) bits.push(`orario proposto: ${fmtDateTime(String(when))}`);
  const cli = ctx.clientName ?? d.clientName;
  if (cli) bits.push(`cliente: ${String(cli)}`);
  return bits.length ? bits.join(" · ") : null;
}

/** Testo precompilato e modificabile per "Modifica e invia". */
function editableProposalText(a: OverviewApproval): string {
  const ctx = a.context ?? {};
  const cli = a.client_name ?? (typeof ctx.clientName === "string" ? ctx.clientName : null);
  const sum = draftSummary(ctx);
  const who = cli ? ` ${cli}` : "";
  if (sum) return `Buongiorno${who}, per la sua richiesta (${sum}): confermiamo cosi? Risponda pure qui per qualsiasi modifica.`;
  return `Buongiorno${who}, riguardo alla sua richiesta: "${a.question}" — le confermiamo quanto proposto. Risponda pure qui per qualsiasi modifica.`;
}

/** Modale di dettaglio dei riquadri Riepilogo (stile SlideOver esistente). */
function DetailModal({
  detail,
  data,
  onClose,
  onRefresh,
}: {
  detail: DetailKind;
  data: OverviewData;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const key = detail.kind === "bucket" ? `bucket_${detail.bucket}` : detail.kind;
  const title = DETAIL_TITLES[key] ?? "Dettaglio";

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} aria-hidden />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b bg-white px-5 py-4">
          <p className="text-sm font-bold uppercase tracking-wide text-slate-500">{title}</p>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Chiudi dettaglio"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {detail.kind === "new_clients" && <NewClientsDetail rows={data.metrics.new_clients_detail ?? []} />}
          {detail.kind === "top_services" && <TopServicesDetail rows={data.metrics.top_services_detail ?? []} />}
          {detail.kind === "revenue" && (
            <RevenueDetail rows={data.metrics.revenue_detail ?? []} total={data.metrics.potential_revenue_cents} />
          )}
          {detail.kind === "approvals" && (
            <ApprovalsDetail approvals={data.approvals_detail ?? []} onChanged={onRefresh} />
          )}
          {detail.kind === "bucket" && (
            <BucketDetail
              label={BUCKET_LABELS[detail.bucket]}
              rows={(data.contacts.buckets_detail ?? { da_gestire: [], da_confermare: [], gestiti: [] })[detail.bucket]}
              onClose={onClose}
            />
          )}
          {detail.kind === "today" && <TodayDetail rows={data.today_appointments ?? []} />}
        </div>
      </aside>
    </div>
  );
}

function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full min-w-[480px] text-left text-sm">{children}</table>
    </div>
  );
}

function Th({ children }: { children: ReactNode }) {
  return (
    <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wide text-slate-500">
      {children}
    </th>
  );
}

function Td({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return (
    <td className={`border-b border-slate-100 px-3 py-2 text-slate-700 ${strong ? "font-bold text-slate-900" : ""}`}>
      {children}
    </td>
  );
}

function EmptyNote({ text }: { text: string }) {
  return <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{text}</p>;
}

function NewClientsDetail({ rows }: { rows: { id: string; name: string; phone: string | null; created_at: string }[] }) {
  if (rows.length === 0) return <EmptyNote text="Nessun nuovo cliente negli ultimi 30 giorni." />;
  return (
    <TableWrap>
      <thead>
        <tr>
          <Th>Nome</Th>
          <Th>Telefono</Th>
          <Th>Creato il</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td strong>{r.name || "—"}</Td>
            <Td>{r.phone || "—"}</Td>
            <Td>{formatDate(r.created_at)}</Td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

function TopServicesDetail({ rows }: { rows: { name: string; bookings: number }[] }) {
  if (rows.length === 0) return <EmptyNote text="Nessuna prenotazione negli ultimi 30 giorni." />;
  return (
    <TableWrap>
      <thead>
        <tr>
          <Th>Servizio</Th>
          <Th>Prenotazioni (30gg)</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name}>
            <Td strong>{r.name || "—"}</Td>
            <Td>{r.bookings}</Td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

function RevenueDetail({
  rows,
  total,
}: {
  rows: { service_name: string | null; client_name: string | null; starts_at: string; price_cents: number | null }[];
  total: number;
}) {
  if (rows.length === 0) return <EmptyNote text="Nessuna prenotazione in questa settimana." />;
  return (
    <div className="space-y-3">
      <TableWrap>
        <thead>
          <tr>
            <Th>Cliente</Th>
            <Th>Servizio</Th>
            <Th>Data/ora</Th>
            <Th>Prezzo</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.starts_at}-${i}`}>
              <Td strong>{r.client_name || "—"}</Td>
              <Td>{r.service_name || "—"}</Td>
              <Td>{fmtDateTime(r.starts_at)}</Td>
              <Td>{formatPrice(r.price_cents)}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-right text-sm font-bold text-slate-900">Totale: {formatPrice(total)}</p>
    </div>
  );
}

function BucketDetail({ label, rows, onClose }: { label: string; rows: OverviewConvDetail[]; onClose: () => void }) {
  if (rows.length === 0) return <EmptyNote text={`Nessun contatto in "${label}" oggi.`} />;
  const goDemo = () => {
    onClose();
    window.location.assign("/studio?tab=demo");
  };
  return (
    <ul className="space-y-2">
      {rows.map((c) => (
        <li key={c.id} className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-slate-900">{c.client_name || "Cliente senza anagrafica"}</p>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${channelBadge(c.channel)}`}>
              {channelLabel(c.channel)}
            </span>
          </div>
          {!c.client_name && c.external_id && <p className="mt-0.5 text-xs text-slate-400">{c.external_id}</p>}
          <p className="mt-1 text-xs text-slate-500">
            {c.in_count} in · {c.out_count} out
            {c.updated_at ? ` · aggiornato ${fmtDateTime(c.updated_at)}` : ""}
          </p>
          <button onClick={goDemo} className="mt-2 text-xs font-bold text-amber-600 hover:text-amber-700">
            apri chat ›
          </button>
        </li>
      ))}
    </ul>
  );
}

function TodayDetail({ rows }: { rows: OverviewTodayAppt[] }) {
  if (rows.length === 0) return <EmptyNote text="Nessuna prenotazione oggi." />;
  return (
    <TableWrap>
      <thead>
        <tr>
          <Th>Cliente</Th>
          <Th>Servizio</Th>
          <Th>Ora</Th>
          <Th>Durata</Th>
          <Th>Stato</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td strong>{r.client_name || "—"}</Td>
            <Td>{r.service_name || "—"}</Td>
            <Td>
              {new Date(r.starts_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
            </Td>
            <Td>{r.duration_minutes} min</Td>
            <Td>{r.status}</Td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

/** Coda approvazioni: pending con Conferma/Modifica, poi risolte oggi. */
function ApprovalsDetail({ approvals, onChanged }: { approvals: OverviewApproval[]; onChanged: () => Promise<void> }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [local, setLocal] = useState<OverviewApproval[]>(approvals);
  useEffect(() => {
    setLocal(approvals);
  }, [approvals]);

  const pending = local.filter((a) => a.status === "pending");
  const resolved = local.filter((a) => a.status !== "pending");

  const send = async (id: string, approved: boolean, humanNote?: string) => {
    setBusyId(id);
    setNote("");
    try {
      await api<{ ok: boolean }>("/api/studio/approvals", {
        method: "POST",
        body: { approvalId: id, approved, human_note: humanNote ?? undefined },
      });
      setLocal((prev) =>
        prev.map((a) =>
          a.id === id
            ? { ...a, status: approved ? "approved" : "rejected", human_note: humanNote ?? a.human_note, resolved_at: new Date().toISOString() }
            : a,
        ),
      );
      setEditingId(null);
      await onChanged();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Errore durante l'invio");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <h4 className="mb-2 text-sm font-black uppercase tracking-wide text-orange-600">
          In attesa della tua conferma ({pending.length})
        </h4>
        {note && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{note}</p>}
        {pending.length === 0 ? (
          <EmptyNote text="Nessuna richiesta in attesa. Tutto gestito." />
        ) : (
          <ul className="space-y-3">
            {pending.map((a) => (
              <li key={a.id} className="rounded-xl border border-orange-200 bg-orange-50/60 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${channelBadge(a.channel)}`}>
                    {channelLabel(a.channel)}
                  </span>
                  {a.client_name && <span className="text-xs font-bold text-slate-700">{a.client_name}</span>}
                  <span className="ml-auto text-[11px] text-slate-400">{fmtDateTime(a.created_at)}</span>
                </div>
                <p className="mt-2 text-sm font-semibold text-slate-800">{a.question}</p>
                {a.kind === "confirm_booking" && draftSummary(a.context) && (
                  <p className="mt-1 rounded-lg bg-white px-3 py-2 text-xs text-slate-600">
                    Prenotazione proposta: {draftSummary(a.context)}
                  </p>
                )}
                {editingId === a.id ? (
                  <div className="mt-3 space-y-2">
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      rows={4}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-amber-400 focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        disabled={busyId === a.id || draft.trim() === ""}
                        onClick={() => void send(a.id, true, draft.trim())}
                        className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                      >
                        {busyId === a.id ? "Invio…" : "Invia la modifica"}
                      </button>
                      <button
                        disabled={busyId === a.id}
                        onClick={() => setEditingId(null)}
                        className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"
                      >
                        Annulla
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      disabled={busyId === a.id}
                      onClick={() => void send(a.id, true)}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {busyId === a.id ? "Invio…" : "Conferma e invia"}
                    </button>
                    <button
                      disabled={busyId === a.id}
                      onClick={() => {
                        setDraft(editableProposalText(a));
                        setEditingId(a.id);
                      }}
                      className="rounded-xl border border-amber-400 bg-white px-4 py-2 text-sm font-bold text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                    >
                      Modifica e invia
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h4 className="mb-2 text-sm font-black uppercase tracking-wide text-slate-400">
          Risolte oggi ({resolved.length})
        </h4>
        {resolved.length === 0 ? (
          <EmptyNote text="Nessuna richiesta risolta oggi." />
        ) : (
          <ul className="space-y-2">
            {resolved.map((a) => (
              <li key={a.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      a.status === "approved" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600"
                    }`}
                  >
                    {a.status === "approved" ? "Confermata" : "Rifiutata"}
                  </span>
                  {a.client_name && <span className="text-xs font-bold text-slate-700">{a.client_name}</span>}
                  <span className="ml-auto text-[11px] text-slate-400">
                    {a.resolved_at ? fmtDateTime(a.resolved_at) : fmtDateTime(a.created_at)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-slate-700">{a.question}</p>
                {a.human_note && (
                  <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    Messaggio inviato: {a.human_note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SlideOver({
  appt,
  onClose,
  onWhatsApp,
  onInstagram,
}: {
  appt: OverviewAppointment;
  onClose: () => void;
  onWhatsApp: () => void;
  onInstagram: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const client: StudioClient = {
    id: appt.client_id ?? "",
    name: appt.client_name ?? "Cliente non assegnato",
    phone: appt.client_phone,
    email: appt.client_email,
    instagram: appt.client_instagram,
    notes: appt.client_notes,
    custom_fields: appt.client_custom_fields ?? {},
    source: null,
    created_at: "",
    updated_at: "",
  };
  const hasPhone = digits(appt.client_phone).length > 0;
  const ig = (appt.client_instagram ?? "")
    .replace(/^@/, "")
    .replace(/^https?:\/\/(www\.)?instagram\.com\//, "")
    .replace(/\/.*$/, "")
    .trim();
  const hasIg = ig.length > 0;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} aria-hidden />
      <aside className="absolute right-0 top-0 h-full w-full max-w-sm overflow-y-auto bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
          <p className="text-sm font-bold uppercase tracking-wide text-slate-400">
            Dettaglio appuntamento
          </p>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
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
        <div className="space-y-5 px-5 py-5">
          <div>
            <p className="text-2xl font-black text-slate-900">{client.name}</p>
            {appt.service_name && (
              <p className="mt-1 text-sm font-semibold text-amber-600">{appt.service_name}</p>
            )}
            <p className="mt-0.5 text-sm text-slate-500">
              {(() => {
                const d = new Date(appt.starts_at);
                return `${DAY_FULL[(d.getDay() + 6) % 7]} ${d.getDate()} ${d.toLocaleDateString(
                  "it-IT",
                  { month: "short" },
                )} · ${d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`;
              })()}{" "}
              · {appt.duration_minutes} min
            </p>
            <p className="mt-0.5 text-sm text-slate-500">
              {appt.price_cents != null ? formatPrice(appt.price_cents) : "Prezzo non impostato"}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {hasPhone ? (
              <button
                onClick={onWhatsApp}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 font-bold text-white hover:opacity-90"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.297-.497.1-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Avvia conversazione WhatsApp
              </button>
            ) : null}
            {hasIg ? (
              <button
                onClick={onInstagram}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-400 px-4 py-3 font-bold text-white hover:opacity-90"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
                Vedi profilo Instagram
              </button>
            ) : null}
            {!hasPhone && !hasIg && (
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
                Nessun recapito (telefono o Instagram) salvato per questo cliente.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Contatti</p>
            <dl className="mt-2 space-y-1.5 text-sm">
              <Row k="Telefono" v={client.phone} />
              <Row k="Email" v={client.email} />
              <Row k="Instagram" v={client.instagram} />
            </dl>
            {client.notes ? (
              <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
                <span className="font-bold text-slate-700">Note: </span>
                {client.notes}
              </p>
            ) : null}
            {Object.keys(client.custom_fields).length > 0 ? (
              <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
                {Object.entries(client.custom_fields).map(([k, v]) => (
                  <Row key={k} k={k} v={v} />
                ))}
              </dl>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Row({ k, v }: { k: string; v: unknown }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-slate-400">{k}</dt>
      <dd className="text-right font-semibold text-slate-700">
        {v == null || String(v).trim() === "" ? "—" : String(v)}
      </dd>
    </div>
  );
}