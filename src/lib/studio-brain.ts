import { sql } from "~/db";
import { appointmentIcsUrl, ensureAppointmentIcsToken } from "~/lib/appointment-ics";

/**
 * Studio AI — Fase 2b: il "cervello" del chatbot.
 *
 * Motore LLM-ready: se process.env.LLM_API_KEY (o OPENAI_API_KEY) e' presente,
 * le risposte vengono generate da un LLM (chat completions, base URL e modello
 * configurabili); altrimenti entra in gioco la logica deterministica a regole
 * (keyword matching). Entrambe producono lo STESSO output strutturato JSON:
 *   { reply: string, actions: { updateClient?, proposeSlots?, createAppointment?, requestApproval? } }
 * cosi' la UI / le API restano identiche in entrambe le modalita'.
 *
 * Ogni mossa: salva il messaggio in studio_messages (direction in/out),
 * aggiorna conversation.state, e se richiesta un'approvazione umana INSERT
 * in studio_approvals (status pending).
 *
 * NOTA: nessun canale reale qui — solo il motore. I webhook WhatsApp/Instagram
 * si agganceranno in Fase finale, chiamando processIncomingMessage.
 */

const ROME_TZ = "Europe/Rome";
const DEFAULT_HOURS: Record<string, { open: string; close: string; open_day: boolean }> = {
  monday: { open: "09:00", close: "18:00", open_day: true },
  tuesday: { open: "09:00", close: "18:00", open_day: true },
  wednesday: { open: "09:00", close: "18:00", open_day: true },
  thursday: { open: "09:00", close: "18:00", open_day: true },
  friday: { open: "09:00", close: "18:00", open_day: true },
  saturday: { open: "09:00", close: "13:00", open_day: true },
  sunday: { open: "09:00", close: "13:00", open_day: false },
};
const WEEKDAY_MAP: Record<string, string> = {
  mon: "monday", tue: "tuesday", wed: "wednesday", thu: "thursday", fri: "friday", sat: "saturday", sun: "sunday",
};
const IT_WEEKDAYS: Record<string, string> = {
  lunedì: "monday", lunedi: "monday", lun: "monday",
  martedì: "tuesday", martedi: "tuesday", mar: "tuesday",
  mercoledì: "wednesday", mercoledi: "wednesday", mer: "wednesday",
  giovedì: "thursday", giovedi: "thursday", gio: "thursday",
  venerdì: "friday", venerdi: "friday", ven: "friday",
  sabato: "saturday", sab: "saturday",
  domenica: "sunday", dom: "sunday",
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface BrainActions {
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
  /** Segnale interno: il bot ha elencato i servizi e attende quale vuole il cliente. */
  awaitingServiceChoice?: boolean;
}
export interface BrainResult {
  reply: string;
  actions: BrainActions;
}
export interface StudioService {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number | null;
  price_cents: number | null;
  category: string | null;
  payment_link: string | null;
}
export interface StudioClientRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  custom_fields: Record<string, unknown> | null;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const norm = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9@#\s]/g, " ");
const STOPWORDS = new Set([
  "ciao", "salve", "buongiorno", "buonasera", "vorrei", "voglio", "volevo", "prenotare", "prenota",
  "prenotazione", "prenotazioni", "appuntamento", "appuntamenti", "per", "una", "un", "uno", "il", "la",
  "le", "lo", "di", "da", "che", "mi", "ti", "ci", "si", "e", "ed", "o", "ma", "pero", "anche", "con",
  "avere", "hai", "ha", "ho", "sono", "sei", "ecco", "grazie", "graziee", "ok", "okay", "va", "bene",
  "benissimo", "perfetto", "perfetta", "sarebbe", "possibile", "potresti", "puoi", "fa", "fare", "fai",
  "meglio", "bella", "bello", "cortesemente", "gentilmente", "info", "informazioni", "chiedo", "chiedere",
  "domanda", "aiuto", "aiutami", "avrei", "bisogno", "servirebbe", "serve", "quanto", "costa", "costi",
  "prezzo", "prezzi", "vale", "pagare", "pago", "ieri", "oggi", "domani", "alle", "ore", "ora", "dalle",
]);

function tokens(text: string): string[] {
  const cleaned = norm(text);
  const words = cleaned.split(/\s+/).filter(Boolean);
  const t = new Set<string>();
  for (const w of words) {
    if (STOPWORDS.has(w) || w.length < 2) continue;
    t.add(w);
  }
  return [...t];
}

function containsAny(text: string, words: string[]): boolean {
  const n = norm(text);
  return words.some((w) => w.length >= 3 && n.includes(w));
}

function romeParts(d: Date): { weekday: string; hour: number; minute: number; y: number; m: number; day: number; key: string } {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
    timeZone: ROME_TZ,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  let hour = parseInt(get("hour"), 10);
  if (hour === 24) hour = 0;
  const y = parseInt(get("year"), 10);
  const m = parseInt(get("month"), 10);
  const day = parseInt(get("day"), 10);
  return { weekday: get("weekday").toLowerCase(), hour, minute: parseInt(get("minute"), 10), y, m, day, key: `${y}-${m}-${day}` };
}

function fmtSlot(d: Date): string {
  const now = romeParts(new Date());
  const slot = romeParts(d);
  const hhmm = `${String(slot.hour).padStart(2, "0")}:${String(slot.minute).padStart(2, "0")}`;
  if (slot.key === now.key) return `oggi alle ${hhmm}`;
  const tomorrow = romeParts(new Date(Date.now() + 86400000));
  if (tomorrow.key === slot.key) return `domani alle ${hhmm}`;
  const wd = new Intl.DateTimeFormat("it-IT", { timeZone: ROME_TZ, day: "numeric", month: "numeric" }).format(d);
  const wdLong = new Intl.DateTimeFormat("it-IT", { timeZone: ROME_TZ, weekday: "long" }).format(d);
  return `${wdLong} ${wd} alle ${hhmm}`;
}

function businessHoursFromSettings(settings: Record<string, unknown>): Record<string, { open: string; close: string; open_day: boolean }> {
  const bh = settings.business_hours as Record<string, { open?: string; close?: string; open_day?: boolean }> | undefined;
  const out: Record<string, { open: string; close: string; open_day: boolean }> = { ...DEFAULT_HOURS };
  if (bh && typeof bh === "object") {
    for (const day of Object.keys(DEFAULT_HOURS)) {
      const v = bh[day];
      if (v && typeof v === "object") {
        out[day] = {
          open: String(v.open ?? DEFAULT_HOURS[day].open),
          close: String(v.close ?? DEFAULT_HOURS[day].close),
          open_day: Boolean(v.open_day ?? DEFAULT_HOURS[day].open_day),
        };
      }
    }
  }
  return out;
}

const toMin = (hhmm: string): number => {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return 540;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
};

function overlaps(aStart: Date, aDur: number, bStart: Date, bDur: number): boolean {
  const aEnd = aStart.getTime() + aDur * 60000;
  const bEnd = bStart.getTime() + bDur * 60000;
  return aStart.getTime() < bEnd && bStart.getTime() < aEnd;
}

// ---------------------------------------------------------------------------
// Client info extraction
// ---------------------------------------------------------------------------
function extractClientInfo(text: string): { name?: string | null; phone?: string | null; email?: string | null; instagram?: string | null } {
  const out: { name?: string | null; phone?: string | null; email?: string | null; instagram?: string | null } = {};
  const nameM = text.match(/(?:mi chiamo|sono)\s+([A-Za-zÀ-ÿ' ]{2,40}?)(?:[,.!?;]|sono|vorrei|e |ho |$)/i);
  if (nameM) out.name = nameM[1].trim().split(/\s+/)[0];
  const emailM = text.match(/\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/);
  if (emailM) out.email = emailM[0];
  const igM = text.match(/@([a-zA-Z0-9_.]{2,30})/);
  if (igM) out.instagram = igM[1];
  const phoneM = text.match(/(\+?\d[\d\s.-]{7,16})/);
  if (phoneM) {
    const digits = phoneM[1].replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 15) out.phone = digits;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Service matching (deterministic)
// ---------------------------------------------------------------------------
function scoreService(service: StudioService, ttokens: string[]): number {
  const nameT = new Set(tokens(service.name));
  const catT = new Set(tokens(service.category ?? ""));
  const descT = new Set(tokens(service.description ?? ""));
  let score = 0;
  for (const w of ttokens) {
    if (nameT.has(w)) score += 3;
    else if (catT.has(w)) score += 2;
    else if (descT.has(w)) score += 1;
  }
  return score;
}

function matchService(services: StudioService[], text: string): { service: StudioService; ambiguity: boolean } | { service: null; ambiguity: boolean } {
  const ttokens = tokens(text);
  if (!ttokens.length) return { service: null, ambiguity: false };
  const scored = services
    .map((s) => ({ s, score: scoreService(s, ttokens) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return { service: null, ambiguity: false };
  const best = scored[0];
  const second = scored[1];
  const ambiguous = !!second && best.score < 6 && second.score >= best.score * 0.8;
  return { service: best.s, ambiguity: ambiguous };
}

// ---------------------------------------------------------------------------
// Slot finding
// ---------------------------------------------------------------------------
interface ApptRow { id: string; starts_at: Date; duration_minutes: number | null; status: string }

async function findFreeSlots(service: StudioService, hours: Record<string, { open: string; close: string; open_day: boolean }>, studioAccountId: string | null): Promise<Date[]> {
  const duration = Math.max(30, service.duration_minutes ?? 60);
  const now = Date.now();
  const horizon = now + 14 * 86400000;
  const appts = (await sql`SELECT id, starts_at, duration_minutes, status FROM studio_appointments WHERE studio_account_id = ${studioAccountId} AND starts_at > ${new Date(now).toISOString()} AND starts_at < ${new Date(horizon).toISOString()} AND status IN ('pending','confirmed')`) as unknown as ApptRow[];
  // Orari sempre "tondi": solo :00 e :30, a partire dal prossimo con almeno 30 min di preavviso.
  const STEP = 30 * 60000;
  const first = Math.ceil((now + STEP) / STEP) * STEP;
  const slots: Date[] = [];
  const daysTaken = new Set<string>();
  for (let t = first; t <= horizon && slots.length < 2; t += STEP) {
    const d = new Date(t);
    const p = romeParts(d);
    const dayKey = WEEKDAY_MAP[p.weekday];
    const bh = hours[dayKey];
    if (!bh || !bh.open_day) continue;
    // Un solo orario per giorno: i due slot proposti stanno sempre in giorni diversi.
    if (daysTaken.has(p.key)) continue;
    const cur = p.hour * 60 + p.minute;
    const open = toMin(bh.open);
    const close = toMin(bh.close);
    if (cur < open || cur + duration > close) continue;
    const free = !appts.some((a) => overlaps(d, duration, new Date(a.starts_at), a.duration_minutes ?? duration));
    if (free) {
      slots.push(d);
      daysTaken.add(p.key);
    }
  }
  return slots;
}

/**
 * Primi orari liberi per l'assistente vocale (stessa logica del cervello chat:
 * :00/:30, un solo orario per giorno, 30 min di preavviso). Ritorna etichetta
 * già in italiano ("domani alle 10:00") per il prompt vocale.
 */
export async function freeSlotsForVoice(
  studioAccountId: string,
  durationMinutes: number | null,
  hours: Record<string, { open?: string; close?: string; open_day?: boolean }>,
): Promise<{ startsAt: string; label: string }[]> {
  const h: Record<string, { open: string; close: string; open_day: boolean }> = {};
  for (const day of Object.keys(DEFAULT_HOURS)) {
    const v = hours?.[day];
    h[day] = {
      open: String(v?.open ?? DEFAULT_HOURS[day].open),
      close: String(v?.close ?? DEFAULT_HOURS[day].close),
      open_day: v?.open_day !== undefined ? Boolean(v.open_day) : DEFAULT_HOURS[day].open_day,
    };
  }
  const svc: StudioService = {
    id: "voice",
    name: "voice",
    description: null,
    duration_minutes: durationMinutes,
    price_cents: null,
    category: null,
    payment_link: null,
  };
  const slots = await findFreeSlots(svc, h, studioAccountId);
  return slots.map((d) => ({ startsAt: d.toISOString(), label: fmtSlot(d) }));
}

// ---------------------------------------------------------------------------
// Date/time intent from free text ("domani alle 15", "oggi", "giovedi 10:30")
// ---------------------------------------------------------------------------
function extractSlotIntent(text: string): { day?: string; hour?: number; minute?: number } {
  const n = text.toLowerCase();
  const out: { day?: string; hour?: number; minute?: number } = {};
  if (/\boggi\b/.test(n)) out.day = "today";
  if (/\bdomani\b/.test(n)) out.day = "tomorrow";
  for (const [k, v] of Object.entries(IT_WEEKDAYS)) {
    if (new RegExp(`\\b${k}\\b`).test(n.replace(/[ìè]/g, (c) => (c === "ì" ? "i" : "e")))) out.day = v;
  }
  const hm = n.match(/(\d{1,2})[:h.](\d{2})/);
  if (hm) {
    const h = parseInt(hm[1], 10);
    if (h >= 0 && h <= 23) { out.hour = h; out.minute = parseInt(hm[2], 10); }
  } else {
    const al = n.match(/(?:alle|ore|dalle|per le|le|verso)\s+(\d{1,2})(?:\s*[:.]?\s*(\d{2}))?\b/);
    if (al) {
      const h = parseInt(al[1], 10);
      if (h >= 0 && h <= 23) { out.hour = h; out.minute = al[2] ? parseInt(al[2], 10) : 0; }
    }
  }
  return out;
}

function pickSlot(slots: Date[], text: string): Date | null {
  if (!slots.length) return null;
  if (slots.length === 1) return slots[0];
  const intent = extractSlotIntent(text);
  const todayKey = romeParts(new Date()).key;
  const tomorrowKey = romeParts(new Date(Date.now() + 86400000)).key;
  if (intent.day === "today") {
    const i = slots.findIndex((s) => romeParts(s).key === todayKey);
    if (i >= 0) return slots[i];
  }
  if (intent.day === "tomorrow") {
    const i = slots.findIndex((s) => romeParts(s).key === tomorrowKey);
    if (i >= 0) return slots[i];
  }
  if (intent.day && intent.day !== "today" && intent.day !== "tomorrow") {
    const i = slots.findIndex((s) => WEEKDAY_MAP[romeParts(s).weekday] === intent.day);
    if (i >= 0) return slots[i];
  }
  if (intent.hour != null) {
    const target = intent.hour * 60 + (intent.minute ?? 0);
    let best = 0;
    let bestDiff = Infinity;
    slots.forEach((s, i) => {
      const p = romeParts(s);
      const diff = Math.abs(p.hour * 60 + p.minute - target);
      if (diff < bestDiff) { bestDiff = diff; best = i; }
    });
    return slots[best];
  }
  // "va bene / ok / si / perfetto" → primo slot
  if (/(va bene|va benissimo|ok|okay|si\b|sì|perfetto|perfetta|confermo|conferma|accetto|direi di sì|direi di si)/i.test(text)) return slots[0];
  return null;
}

// ---------------------------------------------------------------------------
// Custom fields extraction
// ---------------------------------------------------------------------------
function extractCustomFields(text: string, fields: { label: string; field_type: string; options: string[] | null }[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const n = norm(text);
  for (const f of fields) {
    const labelTokens = tokens(f.label);
    for (const opt of f.options ?? []) {
      const optN = norm(opt);
      if (optN.length >= 3 && n.includes(optN)) {
        out[f.label] = opt;
      }
    }
    const m = text.match(new RegExp(`${f.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[:=]\\s*([^,;.!?]+)`, "i"));
    if (m && m[1].trim()) out[f.label] = m[1].trim();
    if (!out[f.label] && labelTokens.length) {
      // "tipo pelle: ..." match
      const lm = text.match(new RegExp(`${labelTokens.join("\\s*")}\\s*[:=]\\s*([^,;.!?]+)`, "i"));
      if (lm && lm[1].trim()) out[f.label] = lm[1].trim();
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// LLM mode (LLM-ready). Ritorna null se non configurato o su errore.
// ---------------------------------------------------------------------------
async function llmRespond(system: string, history: string[]): Promise<BrainResult | null> {
  const key = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) return null;
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.LLM_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini";
  const messages = [
    { role: "system" as const, content: system },
    ...history.map((h, i) => ({ role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant", content: h })),
  ];
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2,
        response_format: { type: "json_object" },
        // Lo schema e' chiesto nel prompt: {"reply": "...", "actions": {...}}
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content) as { reply?: unknown; actions?: unknown };
    if (typeof parsed.reply !== "string") return null;
    return { reply: parsed.reply, actions: sanitizeActions(parsed.actions) };
  } catch {
    return null;
  }
}

function sanitizeActions(a: unknown): BrainActions {
  const out: BrainActions = {};
  if (!a || typeof a !== "object") return out;
  const o = a as Record<string, unknown>;
  if (o.updateClient && typeof o.updateClient === "object") {
    const u = o.updateClient as Record<string, unknown>;
    out.updateClient = {
      name: typeof u.name === "string" ? u.name : undefined,
      phone: typeof u.phone === "string" ? u.phone : undefined,
      email: typeof u.email === "string" ? u.email : undefined,
      instagram: typeof u.instagram === "string" ? u.instagram : undefined,
      custom_fields: u.custom_fields && typeof u.custom_fields === "object" ? (u.custom_fields as Record<string, unknown>) : undefined,
    };
  }
  if (o.proposeSlots && typeof o.proposeSlots === "object") {
    const p = o.proposeSlots as Record<string, unknown>;
    if (typeof p.serviceId === "string" && typeof p.startsA === "string" && typeof p.startsB === "string") {
      out.proposeSlots = { serviceId: p.serviceId, startsA: p.startsA, startsB: p.startsB, durationMinutes: typeof p.durationMinutes === "number" ? p.durationMinutes : 60 };
    }
  }
  if (o.createAppointment && typeof o.createAppointment === "object") {
    const c = o.createAppointment as Record<string, unknown>;
    if (typeof c.serviceId === "string" && typeof c.startsAt === "string") {
      out.createAppointment = {
        clientId: typeof c.clientId === "string" ? c.clientId : undefined,
        serviceId: c.serviceId,
        startsAt: c.startsAt,
        durationMinutes: typeof c.durationMinutes === "number" ? c.durationMinutes : 60,
        status: c.status === "confirmed" ? "confirmed" : "pending",
        notes: typeof c.notes === "string" ? c.notes : undefined,
      };
    }
  }
  if (o.requestApproval && typeof o.requestApproval === "object") {
    const r = o.requestApproval as Record<string, unknown>;
    if (typeof r.kind === "string" && typeof r.question === "string") {
      out.requestApproval = { kind: r.kind, question: r.question, context: (r.context && typeof r.context === "object" ? r.context : {}) as Record<string, unknown> };
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Main engine
// ---------------------------------------------------------------------------
interface BrainCtx {
  conversation: { id: string; state: Record<string, unknown>; client_id: string | null; channel: string; external_id: string | null };
  studioAccountId: string | null;
  client: StudioClientRow | null;
  services: StudioService[];
  settings: Record<string, unknown>;
  customFields: { label: string; field_type: string; options: string[] | null }[];
  history: { direction: string; text: string }[];
}

export async function processIncomingMessage(opts: {
  conversationId: string;
  channel: string;
  externalId?: string | null;
  /** Studio dell'account che chiama: se indicato deve combaciare con quello della conversazione. */
  studioAccountId?: string | null;
  text: string;
}): Promise<BrainResult> {
  const { conversationId, channel, externalId, text } = opts;
  const msgText = String(text ?? "").trim();
  const rows = (await sql`SELECT id, state, client_id, channel, external_id, status, studio_account_id FROM studio_conversations WHERE id = ${conversationId}`) as unknown as {
    id: string; state: Record<string, unknown>; client_id: string | null; channel: string; external_id: string | null; status: string; studio_account_id: string | null;
  }[];
  if (!rows[0]) throw new Error("conversation not found");
  const conv = rows[0];
  // Tutto il cervello lavora SOLO nello studio della conversazione.
  const studioAccountId: string | null = conv.studio_account_id ?? null;
  if (opts.studioAccountId != null && studioAccountId !== opts.studioAccountId) throw new Error("conversation not found");

  const [services] = await Promise.all([
    sql`SELECT id, name, description, duration_minutes, price_cents, category, payment_link FROM studio_services WHERE active = true AND studio_account_id = ${studioAccountId} ORDER BY sort_order, name`,
  ]);
  // Settings: righe dello studio + base condivisa storica (studio_account_id NULL); lo studio vince.
  const settingsRows = await sql`SELECT key, value, studio_account_id FROM studio_settings WHERE studio_account_id = ${studioAccountId} OR studio_account_id IS NULL ORDER BY key ASC`;
  const settings: Record<string, unknown> = {};
  for (const r of settingsRows as any[]) {
    if (typeof r.key === "string" && r.key.startsWith("plan:")) continue;
    if (r.studio_account_id == null && Object.prototype.hasOwnProperty.call(settings, r.key)) continue;
    settings[r.key] = r.value;
  }
  const customFields = (await sql`SELECT label, field_type, options FROM studio_custom_fields WHERE active = true AND studio_account_id = ${studioAccountId} ORDER BY sort_order`) as unknown as {
    label: string; field_type: string; options: string[] | null;
  }[];
  const history = (await sql`SELECT direction, text FROM studio_messages WHERE conversation_id = ${conversationId} AND studio_account_id = ${studioAccountId} ORDER BY created_at ASC LIMIT 12`) as unknown as { direction: string; text: string }[];

  let client: StudioClientRow | null = null;
  if (conv.client_id) {
    const cr = await sql`SELECT id, name, phone, email, instagram, custom_fields FROM studio_clients WHERE id = ${conv.client_id} AND studio_account_id = ${studioAccountId} LIMIT 1`;
    client = (cr as unknown as StudioClientRow[])[0] ?? null;
  }

  // 1. Salva il messaggio IN
  await sql`INSERT INTO studio_messages (conversation_id, channel, direction, text, payload, studio_account_id) VALUES (${conversationId}, ${channel}, 'in', ${msgText}, ${JSON.stringify({ kind: "user" })}, ${studioAccountId})`;

  const ctx: BrainCtx = { conversation: conv, studioAccountId, client, services: services as unknown as StudioService[], settings, customFields, history };

  // 2. LLM se configurato → altrimenti deterministico
  const state = (conv.state && typeof conv.state === "object" ? conv.state : {}) as Record<string, unknown>;
  const system = buildSystemPrompt(ctx);
  const llmHistory = [...history.map((h) => h.text), msgText];
  let llmResult: BrainResult | null = null;
  try {
    llmResult = await llmRespond(system, llmHistory.slice(-10));
  } catch {
    llmResult = null;
  }

  const result: BrainResult = llmResult ?? (await deterministicRespond(ctx, msgText));

  // Post-check LLM: l'LLM decide l'INTENTO ma non conosce gli ID servizio reali ne' la
  // disponibilita' (puo' inventare serviceId/date). Proposte slot e prenotazioni vengono
  // quindi ricalcolate col motore deterministico (fonte di verita') PRIMA di persistere.
  // IMPORTANTE: qui NON si fa return — si sostituisce result cosi' la persistenza sotto
  // (client, stato, messaggio out, approvazioni, appuntamenti) resta invariata.
  if (llmResult) {
    const a = result.actions;
    const lastState = (state as Record<string, unknown>).last as Record<string, unknown> | undefined;
    const lastProposed = lastState?.proposeSlots as { serviceId?: string; startsA?: string; startsB?: string } | undefined;
    const resolveSvc = (id?: string): StudioService | null => {
      if (id) {
        const f = ctx.services.find((s) => s.id === id);
        if (f) return f;
      }
      const fromMsg = matchService(ctx.services, msgText).service;
      if (fromMsg) return fromMsg;
      const histText = ctx.history.filter((h) => h.direction === "in").map((h) => h.text).join(" ");
      return matchService(ctx.services, histText).service ?? null;
    };
    let override: BrainResult | null = null;
    if (a?.proposeSlots) {
      // Se l'utente sta scegliendo uno slot gia' proposto → conferma invece di riproporre
      if (lastProposed?.startsA && lastProposed?.startsB) {
        const cands = [new Date(lastProposed.startsA), new Date(lastProposed.startsB)].filter((d) => !isNaN(d.getTime()));
        const picked = pickSlot(cands, msgText);
        const svcPrev = lastProposed.serviceId ? ctx.services.find((s) => s.id === lastProposed.serviceId) ?? null : null;
        if (picked && svcPrev) override = confirmBooking(ctx, svcPrev, picked, a.updateClient, state);
      }
      if (!override) {
        const svc = resolveSvc(a.proposeSlots.serviceId);
        if (svc) override = await proposeSlotsReply(ctx, svc, businessHoursFromSettings(ctx.settings), a.updateClient);
      }
    }
    if (!override && a?.createAppointment) {
      const svc = resolveSvc(a.createAppointment.serviceId) ?? (lastProposed?.serviceId ? ctx.services.find((s) => s.id === lastProposed.serviceId) ?? null : null);
      let picked: Date | null = null;
      const st = svc ? new Date(a.createAppointment.startsAt) : null;
      if (st && !isNaN(st.getTime()) && st.getTime() > Date.now()) picked = st;
      if (!picked && svc && lastProposed?.startsA && lastProposed?.startsB) {
        const cands = [new Date(lastProposed.startsA), new Date(lastProposed.startsB)].filter((d) => !isNaN(d.getTime()));
        picked = pickSlot(cands, msgText);
      }
      if (svc && picked) override = confirmBooking(ctx, svc, picked, a.updateClient, state);
    }
    if (override) {
      result.reply = override.reply;
      result.actions = override.actions;
    }
  }

  // 3. Persisti: client, stato, messaggio OUT, approvazione
  const clientId = await ensureClient(ctx, channel, externalId ?? null, result, conv);
  const newState: Record<string, unknown> = { ...state, ...(result.actions ? { last: result.actions } : {}) };
  if (result.actions?.awaitingServiceChoice) newState.awaiting_service_choice = true;
  else if (result.actions?.proposeSlots || result.actions?.createAppointment || result.actions?.requestApproval) delete newState.awaiting_service_choice;

  await sql`INSERT INTO studio_messages (conversation_id, channel, direction, text, payload, studio_account_id) VALUES (${conversationId}, ${channel}, 'out', ${result.reply}, ${JSON.stringify({ kind: "bot", actions: result.actions ?? {} })}, ${studioAccountId})`;
  await sql`UPDATE studio_conversations SET state = ${JSON.stringify(newState)}, client_id = COALESCE(${clientId ?? null}, client_id), updated_at = now() WHERE id = ${conversationId} AND studio_account_id = ${studioAccountId}`;

  let approvalId: string | null = null;
  if (result.actions?.requestApproval) {
    const ra = result.actions.requestApproval;
    const rows2 = await sql`INSERT INTO studio_approvals (conversation_id, kind, question, context, status, studio_account_id) VALUES (${conversationId}, ${ra.kind}, ${ra.question}, ${JSON.stringify(ra.context)}, 'pending', ${studioAccountId}) RETURNING id`;
    approvalId = (rows2 as unknown as { id: string }[])[0]?.id ?? null;
  }
  if (result.actions?.createAppointment) {
    const ca = result.actions.createAppointment;
    // Guardia anti-allucinazione LLM: solo UUID validi possono finire nelle FK.
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const safeSvcId = UUID_RE.test(ca.serviceId) ? ca.serviceId : null;
    // Servizio e cliente devono appartenere allo studio della conversazione.
    const svcOwn = safeSvcId ? ctx.services.some((s) => s.id === safeSvcId) : false;
    let llmClientId: string | null = null;
    if (ca.clientId && UUID_RE.test(ca.clientId) && ca.clientId !== clientId) {
      const [own] = (await sql`SELECT id FROM studio_clients WHERE id = ${ca.clientId} AND studio_account_id = ${studioAccountId} LIMIT 1`) as unknown as { id: string }[];
      llmClientId = own?.id ?? null;
    }
    const finalClientId = llmClientId ?? clientId ?? null;
    if (safeSvcId && svcOwn && finalClientId) {
      await sql`INSERT INTO studio_appointments (client_id, service_id, starts_at, duration_minutes, status, notes, studio_account_id) VALUES (${finalClientId}, ${safeSvcId}, ${ca.startsAt}, ${ca.durationMinutes}, ${ca.status}, ${ca.notes ?? null}, ${studioAccountId})`;
    }
  }
  return { reply: result.reply, actions: { ...result.actions, ...(approvalId ? { approval: { id: approvalId } } : {}) } as BrainActions };
}

export { processIncomingMessage as processMessage };

function buildSystemPrompt(ctx: BrainCtx): string {
  const services = ctx.services
    .map((s) => `- ${s.name} (${s.category ?? "generico"}, ${s.duration_minutes ?? 60} min, ${s.price_cents ? `€${(s.price_cents / 100).toFixed(2)}` : "prezzo su richiesta"}${s.payment_link ? ", link pagamento disponibile" : ""})`)
    .join("\n");
  const hours = Object.entries(ctx.settings.business_hours ?? DEFAULT_HOURS)
    .filter(([, v]) => v.open_day)
    .map(([k, v]) => `${k} ${v.open}-${v.close}`)
    .join(", ");
  const aiIns = ctx.settings.ai_instructions ? String(ctx.settings.ai_instructions) : "Rispondi sempre in italiano, tono cordiale.";
  return [
    "Sei l'assistente AI di uno studio professionale. Rispondi SEMPRE in italiano, tono cordiale e professionale.",
    `LISTINO:\n${services || "- nessun servizio configurato"}`,
    `ORARI DI LAVORO: ${hours || "lun-ven 09:00-18:00"}`,
    `ISTRUZIONI TITOLARE: ${aiIns}`,
    "Compito: comprendi la richiesta del cliente, aggiorna la sua anagrafica, proponi 2 orari liberi in giorni diversi e sempre a :00 o :30, conferma prenotazioni, e se non sei sicuro dichiara che serve l'approvazione umana.",
    'Rispondi SOLO con JSON in questo formato esatto: {"reply": "testo della risposta", "actions": {"updateClient": {"name":"...","phone":"...","email":"...","instagram":"...","custom_fields":{}}, "proposeSlots": {"serviceId":"...","startsA":"ISO","startsB":"ISO","durationMinutes":60}, "createAppointment": {"clientId":"...","serviceId":"...","startsAt":"ISO","durationMinutes":60,"status":"pending"}, "requestApproval": {"kind":"unknown_service|schedule_slots|confirm_booking|free_text|other","question":"...","context":{}}}}',
    "Includi solo le azioni necessarie (omissis le altre). Per proposta orari usa formato ISO.",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Deterministic engine
// ---------------------------------------------------------------------------
async function deterministicRespond(ctx: BrainCtx, text: string): Promise<BrainResult> {
  const state = (ctx.conversation.state && typeof ctx.conversation.state === "object" ? ctx.conversation.state : {}) as Record<string, unknown>;
  const hours = businessHoursFromSettings(ctx.settings);
  const lines = text.toLowerCase().trim();

  // Estrai info cliente
  const info = extractClientInfo(text);
  const custom = extractCustomFields(text, ctx.customFields);
  const updateClient: BrainActions["updateClient"] = {};
  if (info.name) updateClient.name = info.name;
  if (info.phone) updateClient.phone = info.phone;
  if (info.email) updateClient.email = info.email;
  if (info.instagram) updateClient.instagram = info.instagram;
  if (Object.keys(custom).length) updateClient.custom_fields = custom;

  // Saluto puro / primo contatto senza servizio
  const isGreeting = /^(ciao|salve|buongiorno|buonasera|buon pomeriggio|hey|ehi|si|no)\b/i.test(lines) && !containsAny(text, ["prenotar", "vorrei", "appuntamento", "servizio", "ciglia", "unghie", "massaggio"]);
  if (isGreeting && !state.pending_service && !state.draft && state.awaiting_service_choice !== true) {
    const svc = ctx.services.map((s) => s.name).join(", ") || "al momento nessun servizio prenotabile online";
    return {
      reply: `Ciao! Benvenuto/a in ${ctx.settings.studio_name ? `"${ctx.settings.studio_name}"` : "studio"}. Sono l'assistente automatico dello studio: ti aiuto a prenotare il tuo appuntamento. Per trasparenza, i tuoi messaggi vengono letti da un assistente automatico; se preferisci parlare con una persona, scrivi "umano" e ti mettiamo subito in contatto con il nostro staff. I tuoi dati sono trattati secondo la nostra informativa privacy (puoi chiedermela in qualsiasi momento). I nostri servizi: ${svc}. Dimmi cosa desideri e in quale giorno preferisci.`,
      actions: { updateClient: Object.keys(updateClient).length ? updateClient : undefined },
    };
  }

  // Service match — salvo che stiamo aspettando la scelta di un orario proposto
  const match = matchService(ctx.services, text);
  let service: StudioService | null = match.service;
  let ambiguity = match.ambiguity;
  const lastActions = state.last && typeof state.last === "object" ? (state.last as Record<string, unknown>) : null;
  const awaitingSlot = state.pending_service === true || (!!lastActions?.proposeSlots && !service);

  // Se stiamo aspettando la scelta dello slot e il messaggio NON reintroduce un servizio → scegli slot
  if (awaitingSlot && !service) {
    const proposed = (lastActions?.proposeSlots ?? null) as { startsA?: string; startsB?: string; serviceId?: string } | null;
    if (proposed && typeof proposed === "object") {
      const slots = [proposed.startsA, proposed.startsB].filter((s): s is string => typeof s === "string").map((s) => new Date(s));
      const picked = pickSlot(slots, text);
      if (picked) {
        const svc = ctx.services.find((s) => s.id === proposed.serviceId) ?? null;
        return confirmBooking(ctx, svc, picked, updateClient, state);
      }
    }
    // Non ha scelto → riproponi
    const svc = ctx.services.find((s) => s.id === proposed?.serviceId) ?? null;
    if (svc) return await proposeSlotsReply(ctx, svc, hours, updateClient);
    return needsApproval(ctx, "free_text", `Il cliente ha risposto "${text}" ma non ho capito a quale orario si riferisce.`, { lastMessage: text }, "Non sono sicuro di aver capito. Puoi dirmi se preferisci il primo o il secondo orario proposto, oppure che tipo di servizio desideri? Intanto ti tengo la conversazione.");
  }

  if (!service) {
    const upd = Object.keys(updateClient).length ? updateClient : undefined;
    if (!ctx.services.length) {
      // Studio senza servizi attivi: dirlo e passare al titolare.
      return {
        reply: `Grazie per il messaggio! Al momento lo studio non ha servizi prenotabili online, quindi non posso fissare un appuntamento da solo: ho avvisato il titolare che ti ricontatterà al più presto.${upd?.name ? ` Grazie ${upd.name}, ho aggiornato i tuoi dati.` : ""}`,
        actions: {
          updateClient: upd,
          requestApproval: {
            kind: "unknown_service",
            question: `Il cliente scrive "${text}" ma lo studio non ha servizi attivi configurati.`,
            context: { lastMessage: text },
          },
        },
      };
    }
    // Non riconosciuto: elenca i servizi attivi dello studio e chiedi quale vuole.
    const list = ctx.services.map((s) => `• ${s.name} (${s.duration_minutes ?? 60} min)`).join("\n");
    return {
      reply: `Per aiutarti a prenotare, dimmi quale servizio ti interessa. I nostri servizi:\n${list}\nQuale vuoi prenotare?`,
      actions: { updateClient: upd, awaitingServiceChoice: true },
    };
  }

  // Ambiguity → approvazione umana (unknown_service)
  if (ambiguity) {
    return needsApproval(ctx, "unknown_service", `La richiesta "${text}" corrisponde a più servizi (tra cui ${service.name}). Qual è quello giusto?`, { serviceId: service.id, lastMessage: text }, `Hai chiesto "${service.name}" — ma vorrei esserne sicuro/a. Intanto ho inoltrato la richiesta al titolare.`);
  }

  // Trattamento completo/ridotto: variant non nota → conferma umana
  const variant = text.match(/\b(completo|ridotto|completa|ridotta|full|mini)\b/i);
  const variantSvcName = variant && service.name.toLowerCase().includes(variant[1].toLowerCase());
  if (variant && !variantSvcName && variant[1].length >= 5) {
    return needsApproval(ctx, "confirm_booking", `Il cliente chiede un trattamento "${variant[1]}" per "${service.name}" ma non ho una durata specifica. Che durata imposto?`, { serviceId: service.id, durationMinutes: service.duration_minutes, draft: { serviceId: service.id, durationMinutes: service.duration_minutes } }, `Per ${service.name} di solito servono ${service.duration_minutes ?? 60} minuti. Ho chiesto al titolare di confermare la durata esatta; ti confermo appena possibile. Intanto posso già proporti uno o due orari disponibili?`);
  }

  // Slot intent in questo stesso messaggio → proponi E prova a selezionare subito
  const slots = await awaitFreeSlotsSafely(ctx, service, hours);
  const intent = extractSlotIntent(text);
  if (intent.day || intent.hour != null) {
    const picked = pickSlot(slots, text);
    if (picked) {
      return confirmBooking(ctx, service, picked, updateClient, state);
    }
    return { reply: `Prenoto volentieri ${service.name}. Purtroppo non ho trovato orari liberi nei prossimi giorni: ho inoltrato la richiesta al titolare.`, actions: { updateClient: Object.keys(updateClient).length ? updateClient : undefined, requestApproval: { kind: "schedule_slots", question: `Nessuno slot libero trovato per "${service.name}" (durata ${service.duration_minutes ?? 60} min). Il cliente chiede ${intent.day ?? `alle ${intent.hour}`}. Che orario gli assegno?`, context: { serviceId: service.id, durationMinutes: service.duration_minutes, lastMessage: text } } } };
  }

  // Nessun intent di orario → propone 2 slot
  return proposeSlotsReply(ctx, service, hours, updateClient);
}

async function awaitFreeSlotsSafely(ctx: BrainCtx, service: StudioService, hours: Record<string, { open: string; close: string; open_day: boolean }>): Promise<Date[]> {
  try {
    return await findFreeSlots(service, hours, ctx.studioAccountId);
  } catch (e) {
    console.error("studio brain slots error", e);
    return [];
  }
}

async function proposeSlotsReply(ctx: BrainCtx, service: StudioService, hours: Record<string, { open: string; close: string; open_day: boolean }>, updateClient: BrainActions["updateClient"]): Promise<BrainResult> {
  const computed = await awaitFreeSlotsSafely(ctx, service, hours);
  return makePropose(ctx, service, computed, updateClient);
}

function makePropose(_ctx: BrainCtx, service: StudioService, slots: Date[], updateClient?: BrainActions["updateClient"]): BrainResult {
  if (slots.length < 2) {
    return {
      reply: `Grazie per la richiesta di ${service.name}. Purtroppo in questo momento non ho orari liberi nei prossimi giorni: ho inoltrato la richiesta al titolare che ti ricontatterà al più presto.`,
      actions: {
        updateClient: updateClient && Object.keys(updateClient).length ? updateClient : undefined,
        requestApproval: {
          kind: "schedule_slots",
          question: `Nessuno slot libero trovato per "${service.name}" (durata ${service.duration_minutes ?? 60} min). Quale orario assegno?`,
          context: { serviceId: service.id, durationMinutes: service.duration_minutes },
        },
      },
    };
  }
  const [a, b] = slots;
  const price = service.price_cents ? ` (€${(service.price_cents / 100).toFixed(2).replace(".", ",")})` : "";
  return {
    reply: `Perfetto! Per ${service.name}${price}, durata circa ${service.duration_minutes ?? 60} minuti, ho questi orari disponibili:\n• ${fmtSlot(a)}\n• ${fmtSlot(b)}\nQuale preferisci?`,
    actions: {
      updateClient: updateClient && Object.keys(updateClient).length ? updateClient : undefined,
      proposeSlots: { serviceId: service.id, startsA: a.toISOString(), startsB: b.toISOString(), durationMinutes: service.duration_minutes ?? 60 },
    },
  };
}

function confirmBooking(ctx: BrainCtx, service: StudioService | null, picked: Date, updateClient?: BrainActions["updateClient"], _state?: Record<string, unknown>): BrainResult {
  const svc = service ?? ctx.services[0] ?? null;
  if (!svc) {
    return needsApproval(ctx, "free_text", `Non conosco il servizio per la prenotazione a ${picked.toISOString()}.`, { lastMessage: picked.toISOString() }, "Ho un dubbio sul servizio: intanto ho passato la richiesta al titolare.");
  }
  const duration = svc.duration_minutes ?? 60;
  const pay = svc.payment_link ? `\nPuoi già procedere al pagamento: ${svc.payment_link}` : "";
  return {
    reply: `Ottimo! Ho segnato la tua prenotazione per ${svc.name}: ${fmtSlot(picked)} (durata ${duration} min).${pay}\nAlla conferma finale ti arriverà il promemoria. A presto!`,
    actions: {
      updateClient: updateClient && Object.keys(updateClient).length ? updateClient : undefined,
      createAppointment: { serviceId: svc.id, startsAt: picked.toISOString(), durationMinutes: duration, status: "pending", notes: "Prenotato via chat (AI)" },
    },
  };
}

function needsApproval(_ctx: BrainCtx, kind: string, question: string, context: Record<string, unknown>, reply: string): BrainResult {
  return {
    reply,
    actions: { requestApproval: { kind, question, context } },
  };
}

// ---------------------------------------------------------------------------
// Client upsert
// ---------------------------------------------------------------------------
async function ensureClient(ctx: BrainCtx, channel: string, externalId: string | null, result: BrainResult, conv: { client_id: string | null }): Promise<string | null> {
  const upd = result.actions?.updateClient;
  const acc = ctx.studioAccountId;
  if (conv.client_id) {
    // Aggiorna campi se estratti
    // NOTE: statement espliciti — il wrapper ~/db (src/db.ts) non espone un metodo query
    // dinamico e i tagged template neon non permettono SQL composto (i frammenti
    // diventerebbero parametri $N). L'appuntamento esistente (fetch/appuntamenti dynamic-set)
    // e' stato quindi sostituito con UPDATE espliciti per campo.
    if (upd?.name) await sql`UPDATE studio_clients SET name = ${upd.name}, updated_at = now() WHERE id = ${conv.client_id} AND studio_account_id = ${acc}`;
    if (upd?.phone) await sql`UPDATE studio_clients SET phone = ${upd.phone}, updated_at = now() WHERE id = ${conv.client_id} AND studio_account_id = ${acc}`;
    if (upd?.email) await sql`UPDATE studio_clients SET email = ${upd.email}, updated_at = now() WHERE id = ${conv.client_id} AND studio_account_id = ${acc}`;
    if (upd?.instagram) await sql`UPDATE studio_clients SET instagram = ${upd.instagram}, updated_at = now() WHERE id = ${conv.client_id} AND studio_account_id = ${acc}`;
    if (upd?.custom_fields && Object.keys(upd.custom_fields).length) {
      const cur = (ctx.client?.custom_fields ?? {}) as Record<string, unknown>;
      await sql`UPDATE studio_clients SET custom_fields = ${JSON.stringify({ ...cur, ...upd.custom_fields })}::jsonb, updated_at = now() WHERE id = ${conv.client_id} AND studio_account_id = ${acc}`;
    }
    return conv.client_id;
  }
  // Nessun cliente collegato → cerca per external_id nei custom_fields (source=channel), altrimenti crea
  const byExt = externalId
    ? await sql`SELECT id FROM studio_clients WHERE source = ${channel} AND custom_fields->>'external_id' = ${externalId} AND studio_account_id = ${acc} LIMIT 1`
    : [];
  if ((byExt as unknown as { id: string }[])[0]) return (byExt as unknown as { id: string }[])[0].id;
  const name = upd?.name ?? (externalId ? `Cliente ${externalId.slice(0, 12)}` : "Cliente chat");
  const cf: Record<string, unknown> = { external_id: externalId ?? null };
  if (upd?.custom_fields && Object.keys(upd.custom_fields).length) Object.assign(cf, upd.custom_fields);
  const created = await sql`INSERT INTO studio_clients (name, phone, email, instagram, custom_fields, source, studio_account_id) VALUES (${name}, ${upd?.phone ?? null}, ${upd?.email ?? null}, ${upd?.instagram ?? null}, ${JSON.stringify(cf)}, ${channel}, ${acc}) RETURNING id`;
  return (created as unknown as { id: string }[])[0]?.id ?? null;
}

// ---------------------------------------------------------------------------
// Approval resolution
// ---------------------------------------------------------------------------
const APPROVAL_KINDS = ["unknown_service", "schedule_slots", "confirm_booking", "free_text", "other"];
const APPROVAL_STATUSES = ["pending", "approved", "rejected", "done"];

export async function resolveApproval(opts: { approvalId: string; approved: boolean; humanNote?: string | null; studioAccountId?: string | null }): Promise<{
  ok: boolean; approvalStatus: string; outMessage?: string;
}> {
  const { approvalId, approved, humanNote } = opts;
  const rows = (await sql`SELECT a.*, c.studio_account_id AS studio_account_id FROM studio_approvals a JOIN studio_conversations c ON c.id = a.conversation_id WHERE a.id = ${approvalId}`) as unknown as {
    id: string; conversation_id: string; kind: string; question: string; context: Record<string, unknown>; status: string; human_note: string | null; studio_account_id: string | null;
  }[];
  const appr = rows[0];
  if (!appr) throw new Error("approval not found");
  const studioAccountId: string | null = appr.studio_account_id ?? null;
  if (opts.studioAccountId != null && studioAccountId !== opts.studioAccountId) throw new Error("approval not found");
  if (appr.status !== "pending") throw new Error("approval already resolved");

  const ctx = (appr.context && typeof appr.context === "object" ? appr.context : {}) as Record<string, unknown>;
  const draft = ctx.draft && typeof ctx.draft === "object" ? (ctx.draft as Record<string, unknown>) : null;
  const note = humanNote?.trim() || "";

  let outMessage = "";
  if (approved) {
    // Se c'è un draft di appuntamento → crea/appuntamento confermato
    if (appr.kind === "confirm_booking" && draft?.serviceId) {
      const conv = (await sql`SELECT client_id, channel FROM studio_conversations WHERE id = ${appr.conversation_id} AND studio_account_id = ${studioAccountId}`) as unknown as { client_id: string | null; channel: string }[];
      const clientId = conv[0]?.client_id ?? null;
      const startsAt = draft.startsAt ? String(draft.startsAt) : new Date().toISOString();
      const svc = (await sql`SELECT name, duration_minutes, payment_link FROM studio_services WHERE id = ${draft.serviceId} AND studio_account_id = ${studioAccountId} LIMIT 1`) as unknown as { name: string; duration_minutes: number | null; payment_link: string | null }[];
      const name = svc[0]?.name ?? "il servizio";
      const duration = typeof draft.durationMinutes === "number" ? draft.durationMinutes : (svc[0]?.duration_minutes ?? 60);
      let apptId: string | null = null;
      if (clientId && svc[0]) {
        const __ins = (await sql`INSERT INTO studio_appointments (client_id, service_id, starts_at, duration_minutes, status, notes, studio_account_id) VALUES (${clientId}, ${draft.serviceId}, ${startsAt}, ${duration}, 'confirmed', ${note ? note : "Confermato dal titolare (AI)"}, ${studioAccountId}) RETURNING id`) as unknown as { id: string }[];
        apptId = __ins[0]?.id ?? null;
      }
      const pay = svc[0]?.payment_link ? `\nPuoi pagare qui: ${svc[0].payment_link}` : "";
      // Servizio non trovato nello studio della conversazione → nessuna conferma di appuntamento.
      outMessage = svc[0]
        ? `Confermo la tua prenotazione per ${name}: ${new Date(startsAt).toLocaleString("it-IT", { timeZone: ROME_TZ, weekday: "long", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })} (durata ${duration} min).${pay}\n${note ? `Nota del titolare: ${note}` : ""}`
        : (note || defaultApprovalReply(appr.kind, approved));
      if (apptId) {
        try {
          const __ics = await ensureAppointmentIcsToken(apptId);
          if (__ics) outMessage += `\n\n📅 Aggiungi al calendario: ${appointmentIcsUrl(__ics)}`;
        } catch (e) { console.error("appointment ics token error", e); }
      }
    } else {
      outMessage = note || defaultApprovalReply(appr.kind, approved);
    }
  } else {
    outMessage = note || defaultApprovalReply(appr.kind, false);
  }

  await sql`INSERT INTO studio_messages (conversation_id, channel, direction, text, payload, studio_account_id) SELECT conversation_id, (SELECT channel FROM studio_conversations WHERE id = ${appr.conversation_id}), 'out', ${outMessage}, ${JSON.stringify({ kind: "human" })}, ${studioAccountId} FROM studio_approvals WHERE id = ${appr.id} AND studio_account_id = ${studioAccountId} RETURNING id`;
  await sql`UPDATE studio_approvals SET status = ${approved ? "approved" : "rejected"}, human_note = COALESCE(${note || null}, human_note), resolved_at = now() WHERE id = ${appr.id} AND studio_account_id = ${studioAccountId}`;
  return { ok: true, approvalStatus: approved ? "approved" : "rejected", outMessage };
}

function defaultApprovalReply(_kind: string, approved: boolean): string {
  if (approved) return "Il titolare ha approvato la tua richiesta: ti confermo che è tutto a posto. A presto!";
  return "Mi dispiace, ma in questo momento non possiamo accogliere la tua richiesta. Il titolare ti ha lasciato un messaggio: a presto!";
}

export const STUDIO_BRAIN = { APPROVAL_KINDS, APPROVAL_STATUSES };