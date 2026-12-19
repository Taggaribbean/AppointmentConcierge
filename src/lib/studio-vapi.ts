// Studio — chiamate con assistente vocale (Vapi).
//
// Ogni studio ha UN assistente vocale, creato via API (italiano, si dichiara AI):
// risponde alle chiamate in entrata del numero dello studio (comportamento base:
// prima frase di saluto in entrata) e fa le chiamate in uscita con
// assistantOverrides (primo messaggio + nome/motivo). Le chiamate in uscita
// partono da POST /api/studio/vapi/call e l'esito arriva dal webhook pubblico
// POST /api/vapi/webhook (end-of-call-report, tool-calls).
//
// Vincoli: nessuna dipendenza nuova (fetch diretto a https://api.vapi.ai), e
// nessuna chiamata parte senza un numero collegato in Vapi (VAPI_PHONE_NUMBER_ID).
import { sql } from "~/db";
import { freeSlotsForVoice } from "~/lib/studio-brain";

export const VAPI_API_BASE = "https://api.vapi.ai";
/** URL pubblico del webhook registrato sugli assistenti (end-of-call-report). */
export const VAPI_WEBHOOK_URL = "https://site-phi-six-14.vercel.app/api/vapi/webhook";

/** Voce italiana (Azure, disponibile nell'account Vapi senza chiavi extra). */
export const VAPI_VOICE = {
  provider: "azure",
  voiceId: "it-IT-ElsaNeural",
} as const;

/** Modello gestito da Vapi (stesso provider usato dall'assistente dell'owner). */
export const VAPI_MODEL = "sapien";

/** Messaggio chiaro quando in Vapi non c'è ancora un numero collegato. */
export const VAPI_NO_PHONE_ERROR =
  "Nessun numero collegato: aggiungi un numero italiano in Vapi e salva VAPI_PHONE_NUMBER_ID";

/** Stati di chiamata Vapi considerati "in corso" (bloccano una seconda chiamata). */
export const ACTIVE_CALL_STATUSES = ["queued", "ringing", "in-progress", "forwarding"] as const;

/** Finestra (minuti) in cui una chiamata attiva blocca un nuovo tentativo sullo stesso lead. */
export const ACTIVE_CALL_WINDOW_MINUTES = 30;

// ---------------------------------------------------------------------------
// Telefono
// ---------------------------------------------------------------------------

/**
 * Numero in formato E.164 per Vapi (richiesto: +39…). I numeri italiani trovati
 * online arrivano quasi sempre senza prefisso (333…, 02…): in quel caso si
 * aggiunge 39. Null se nel testo non c'è un numero plausibile.
 */
export function extractPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = /(\+?\d[\d\s.\-/()]{7,})/.exec(raw);
  if (!m) return null;
  let d = m[1].replace(/\D/g, "");
  if (d.startsWith("0039")) d = d.slice(2);
  else if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("39") && d.length >= 11) return `+${d}`;
  if (d.length >= 9 && d.length <= 10) return `+39${d}`;
  if (d.length >= 11) return `+${d}`;
  return null;
}

// ---------------------------------------------------------------------------
// Contesto dello studio (nome, servizi, orari, istruzioni)
// ---------------------------------------------------------------------------

export interface StudioVoiceContext {
  accountId: string;
  studioName: string;
  services: {
    name: string;
    duration_minutes: number | null;
    price_cents: number | null;
    price_currency: string | null;
  }[];
  hours: Record<string, { open?: string; close?: string; open_day?: boolean }>;
  aiInstructions: string | null;
}

const DEFAULT_HOURS: Record<string, { open: string; close: string; open_day: boolean }> = {
  monday: { open: "09:00", close: "18:00", open_day: true },
  tuesday: { open: "09:00", close: "18:00", open_day: true },
  wednesday: { open: "09:00", close: "18:00", open_day: true },
  thursday: { open: "09:00", close: "18:00", open_day: true },
  friday: { open: "09:00", close: "18:00", open_day: true },
  saturday: { open: "09:00", close: "13:00", open_day: true },
  sunday: { open: "09:00", close: "13:00", open_day: false },
};

const DAY_IT: Record<string, string> = {
  monday: "lunedì",
  tuesday: "martedì",
  wednesday: "mercoledì",
  thursday: "giovedì",
  friday: "venerdì",
  saturday: "sabato",
  sunday: "domenica",
};

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export async function loadStudioVoiceContext(accountId: string): Promise<StudioVoiceContext | null> {
  const acc = (await sql`
    SELECT id, studio_name FROM studio_accounts WHERE id = ${accountId} LIMIT 1
  `) as unknown as { id: string; studio_name: string | null }[];
  if (!acc[0]) return null;
  const services = (await sql`
    SELECT name, duration_minutes, price_cents, price_currency
    FROM studio_services
    WHERE active = true AND studio_account_id = ${accountId}
    ORDER BY sort_order, name
  `) as unknown as StudioVoiceContext["services"];
  // Settings: righe dello studio + base condivisa storica (studio_account_id
  // NULL); lo studio vince. Stesso criterio del cervello AI (studio-brain.ts).
  const settingsRows = (await sql`
    SELECT key, value, studio_account_id FROM studio_settings
    WHERE studio_account_id = ${accountId} OR studio_account_id IS NULL
    ORDER BY key ASC
  `) as unknown as { key: string; value: unknown; studio_account_id: string | null }[];
  const settings: Record<string, unknown> = {};
  for (const r of settingsRows) {
    if (typeof r.key !== "string" || r.key.startsWith("plan:")) continue;
    if (r.studio_account_id == null && Object.prototype.hasOwnProperty.call(settings, r.key)) continue;
    settings[r.key] = r.value;
  }
  const bh = settings.business_hours;
  const hours: StudioVoiceContext["hours"] = {
    ...DEFAULT_HOURS,
    ...(bh && typeof bh === "object" && !Array.isArray(bh)
      ? (bh as StudioVoiceContext["hours"])
      : {}),
  };
  return {
    accountId,
    studioName: str(acc[0].studio_name) ?? "lo studio",
    services: Array.isArray(services) ? services : [],
    hours,
    aiInstructions: str(settings.ai_instructions),
  };
}

// ---------------------------------------------------------------------------
// Configurazione dell'assistente (italiano, si dichiara AI)
// ---------------------------------------------------------------------------

function priceLine(s: StudioVoiceContext["services"][number]): string {
  const dur = s.duration_minutes ? `${s.duration_minutes} min` : "durata da confermare";
  const price =
    s.price_cents && s.price_cents > 0
      ? `${(s.price_cents / 100).toFixed(2).replace(".", ",")} €`
      : "prezzo da confermare con lo studio";
  return `- ${s.name}: ${dur}, ${price}`;
}

function hoursLine(hours: StudioVoiceContext["hours"]): string {
  const open = Object.entries(DEFAULT_HOURS)
    .filter(([day]) => {
      const v = hours[day];
      return v && v.open_day !== false;
    })
    .map(([day]) => {
      const v = hours[day];
      return `${DAY_IT[day] ?? day} ${v?.open ?? "09:00"}-${v?.close ?? "18:00"}`;
    });
  return open.length ? open.join(", ") : "lun-ven 09:00-18:00";
}

export function buildVoiceSystemPrompt(ctx: StudioVoiceContext): string {
  const services = ctx.services.length
    ? ctx.services.map(priceLine).join("\n")
    : "- nessun servizio inserito: dì che lo studio ti dirà quali servizi offre";
  return [
    `Sei l'assistente vocale AI dello studio "${ctx.studioName}". Lo stesso assistente risponde alle chiamate in entrata dello studio e fa le chiamate in uscita.`,
    "Dichiari sempre, se serve, di essere un assistente vocale AI dello studio: non devi mai far credere di essere una persona.",
    "",
    "SERVIZI DELLO STUDIO (nome, durata, prezzo):",
    services,
    "",
    `ORARI DI LAVORO: ${hoursLine(ctx.hours)}`,
    ctx.aiInstructions ? `ISTRUZIONI DEL TITOLARE: ${ctx.aiInstructions}` : "",
    "",
    "TIPO DI CHIAMATA:",
    "- Se il nome e il motivo qui sotto sono vuoti o contengono ancora i segnaposto {{nome}} / {{motivo}}, la chiamata è IN ENTRATA: una persona telefona allo studio per informazioni. Presentati come assistente vocale AI dello studio, chiedi come puoi aiutarla e rispondi su servizi, prezzi, durata e orari usando solo i dati qui sopra.",
    "- Se nome e motivo sono compilati, la chiamata è IN USCITA: stai chiamando tu quella persona per la sua richiesta.",
    "CONTESTO DELLA CHIAMATA (fornito dal sistema): nome della persona: {{nome}}; motivo della chiamata: {{motivo}}.",
    "",
    "REGOLE:",
    "- Parla SEMPRE in italiano, tono cordiale e professionale, frasi brevi e naturali per il telefono.",
    "- Fai una domanda alla volta e ascolta la risposta.",
    "- Non inventare prezzi, durate, disponibilità o orari: usa solo i dati qui sopra. Se non sai qualcosa, dì \"lo chiedo allo studio\" e prendi nota di nome, numero di telefono e richiesta.",
    "- Se la persona vuole un appuntamento, usa lo strumento verifica_disponibilita per vedere i primi orari liberi e proponile quelli. Se è d'accordo, prendi nota di nome, numero, servizio e orario preferito e dì che lo studio la ricontatterà per la conferma.",
    "- Se ti chiedono se sei un'AI o una persona, rispondi con sincerità che sei un assistente vocale AI dello studio.",
    "- Se la persona dice di non volere essere chiamata o non è interessata, scusati e chiudi la chiamata con cortesia; non insistere.",
    "- Se non è un buon momento, offri di richiamare più tardi e chiudi con cortesia.",
    "- Chiudi la chiamata in modo gentile quando la conversazione è conclusa.",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/**
 * Primo messaggio BASE dell'assistente = saluto per le chiamate in ENTRATA.
 * Le chiamate in uscita usano l'override (buildCallFirstMessage).
 */
export function buildFirstMessage(studioName: string): string {
  return `Buongiorno, ha chiamato ${studioName}, sono l'assistente vocale AI dello studio. Come posso aiutarla?`;
}

/** Primo messaggio della singola chiamata (override per il lead/cliente chiamato). */
export function buildCallFirstMessage(
  studioName: string,
  target: { name?: string | null; reason?: string | null },
): string {
  const name = target.name ? ` ${target.name}` : "";
  const reason = target.reason
    ? ` in merito alla sua richiesta: ${target.reason.replace(/\s+/g, " ").trim().slice(0, 180)}`
    : " per una sua richiesta di informazioni";
  return `Ciao${name}, sono l'assistente vocale AI di ${studioName}. La chiamo${reason}. È un buon momento per parlare un minuto?`;
}

/** Strumento che l'assistente può chiamare durante la conversazione (tool-calls). */
export interface VapiToolDef {
  type: "function";
  async: boolean;
  function: {
    name: string;
    description: string;
    parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] };
  };
}

/** Nome dello strumento per la disponibilità orari (gestito dal webhook). */
export const VAPI_TOOL_AVAILABILITY = "verifica_disponibilita";

/**
 * Strumento "verifica_disponibilita": legge il calendario dello studio (stessi
 * orari liberi del cervello chat) così l'assistente può proporre un appuntamento
 * in entrata quando c'è uno slot libero. La chiamata arriva al webhook come
 * evento `tool-calls` e la risposta viene restituita in `results`.
 */
export function buildVoiceTools(): VapiToolDef[] {
  return [
    {
      type: "function",
      async: false,
      function: {
        name: VAPI_TOOL_AVAILABILITY,
        description:
          "Controlla il calendario dello studio e restituisce i primi due orari liberi (in giorni diversi) per un appuntamento. Usalo quando la persona chiede un appuntamento o chiede quando c'è posto.",
        parameters: {
          type: "object",
          properties: {
            servizio: {
              type: "string",
              description: "Nome del servizio richiesto dalla persona, se lo ha detto.",
            },
          },
        },
      },
    },
  ];
}

export interface VapiAssistantConfig {
  name: string;
  firstMessage: string;
  voice: typeof VAPI_VOICE;
  transcriber: {
    provider: string;
    model: string;
    languages: string[];
    fallbackPlan: { autoFallback: { enabled: boolean } };
  };
  model: {
    provider: string;
    model: string;
    messages: { role: "system"; content: string }[];
    tools: VapiToolDef[];
  };
  firstMessageMode: "assistant-speaks-first";
  endCallFunctionEnabled: boolean;
  serverUrl: string;
  analysisPlan: {
    summaryPlan: { enabled: boolean };
    structuredDataPlan: {
      enabled: boolean;
      schema: {
        type: "object";
        properties: Record<string, unknown>;
      };
    };
  };
  metadata: { studioAccountId: string };
}

export function buildAssistantConfig(ctx: StudioVoiceContext): VapiAssistantConfig {
  return {
    name: `Appointment Concierge — ${ctx.studioName}`,
    firstMessage: buildFirstMessage(ctx.studioName),
    voice: VAPI_VOICE,
    transcriber: {
      provider: "soniox",
      model: "stt-rt-v6",
      languages: ["it"],
      fallbackPlan: { autoFallback: { enabled: true } },
    },
    model: {
      provider: "vapi",
      model: VAPI_MODEL,
      messages: [{ role: "system", content: buildVoiceSystemPrompt(ctx) }],
      tools: buildVoiceTools(),
    },
    firstMessageMode: "assistant-speaks-first",
    endCallFunctionEnabled: true,
    serverUrl: VAPI_WEBHOOK_URL,
    analysisPlan: {
      summaryPlan: { enabled: true },
      structuredDataPlan: {
        enabled: true,
        schema: {
          type: "object",
          properties: {
            callerName: {
              type: "string",
              description: "Nome della persona che ha chiamato (solo se lo dice). Vuoto se non lo dice.",
            },
            request: {
              type: "string",
              description: "Cosa chiede la persona: servizio, orario, domanda o richiesta di informazioni.",
            },
          },
        },
      },
    },
    metadata: { studioAccountId: ctx.accountId },
  };
}

/** Hash deterministico (FNV-1a) del JSON: serve a capire se la config è cambiata. */
export function configHash(config: unknown): string {
  const text = JSON.stringify(config);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(16)}:${text.length}`;
}

// ---------------------------------------------------------------------------
// API Vapi (fetch diretto, nessuna dipendenza)
// ---------------------------------------------------------------------------

export function vapiApiKey(): string | null {
  return str(process.env.VAPI_API_KEY);
}

async function vapiFetch(
  path: string,
  init: { method: string; body?: unknown },
  key: string,
): Promise<Response> {
  return fetch(`${VAPI_API_BASE}${path}`, {
    method: init.method,
    headers: {
      authorization: `Bearer ${key}`,
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
}

async function vapiErrorText(res: Response): Promise<string> {
  try {
    const t = await res.text();
    return t.slice(0, 300);
  } catch {
    return "";
  }
}

export interface AssistantSyncResult {
  assistantId: string;
  action: "created" | "updated" | "unchanged";
  studioName: string;
}

/**
 * Garantisce che lo studio abbia il proprio assistente vocale su Vapi:
 * - nessun id salvato → POST /assistant e salva l'id;
 * - id salvato e configurazione cambiata (servizi, orari, istruzioni, nome) →
 *   PATCH /assistant/:id;
 * - configurazione identica → nessuna chiamata a Vapi.
 * Lancia con messaggio leggibile se Vapi rifiuta o la chiave manca.
 */
export async function ensureStudioAssistant(accountId: string): Promise<AssistantSyncResult> {
  const key = vapiApiKey();
  if (!key) {
    throw new Error("Chiamate AI non configurate: manca VAPI_API_KEY tra i secret.");
  }
  const ctx = await loadStudioVoiceContext(accountId);
  if (!ctx) throw new Error("Studio non trovato.");
  const config = buildAssistantConfig(ctx);
  const hash = configHash(config);
  const rows = (await sql`
    SELECT vapi_assistant_id, vapi_assistant_hash FROM studio_accounts WHERE id = ${accountId} LIMIT 1
  `) as unknown as { vapi_assistant_id: string | null; vapi_assistant_hash: string | null }[];
  const existingId = str(rows[0]?.vapi_assistant_id);

  if (existingId && rows[0]?.vapi_assistant_hash === hash) {
    return { assistantId: existingId, action: "unchanged", studioName: ctx.studioName };
  }

  if (existingId) {
    const res = await vapiFetch(
      `/assistant/${encodeURIComponent(existingId)}`,
      { method: "PATCH", body: config },
      key,
    );
    if (res.ok) {
      await sql`UPDATE studio_accounts SET vapi_assistant_hash = ${hash} WHERE id = ${accountId}`;
      return { assistantId: existingId, action: "updated", studioName: ctx.studioName };
    }
    const detail = await vapiErrorText(res);
    console.error("vapi assistant PATCH error", res.status, detail);
    // Assistente cancellato su Vapi (o id non più valido): se ne crea uno nuovo.
    if (res.status !== 404) {
      throw new Error(`Vapi: aggiornamento dell'assistente non riuscito (HTTP ${res.status}).`);
    }
  }

  const res = await vapiFetch("/assistant", { method: "POST", body: config }, key);
  if (!res.ok) {
    const detail = await vapiErrorText(res);
    console.error("vapi assistant POST error", res.status, detail);
    throw new Error(`Vapi: creazione dell'assistente non riuscita (HTTP ${res.status}).`);
  }
  const data = (await res.json().catch(() => null)) as { id?: string } | null;
  const newId = str(data?.id);
  if (!newId) throw new Error("Vapi non ha restituito l'id dell'assistente.");
  await sql`
    UPDATE studio_accounts
    SET vapi_assistant_id = ${newId}, vapi_assistant_hash = ${hash}
    WHERE id = ${accountId}
  `;
  return { assistantId: newId, action: "created", studioName: ctx.studioName };
}

// ---------------------------------------------------------------------------
// Destinatario della chiamata (lead o cliente) + avvio chiamata
// ---------------------------------------------------------------------------

export interface CallTarget {
  kind: "lead" | "client";
  id: string;
  name: string | null;
  phone: string | null;
  /** Motivo della chiamata: bozza/messaggio del lead, oppure titolo/descrizione. */
  reason: string | null;
}

export async function loadCallTarget(
  accountId: string,
  opts: { leadId?: string | null; clientId?: string | null },
): Promise<CallTarget | null> {
  if (opts.leadId) {
    const rows = (await sql`
      SELECT id, title, description, contact_info, ai_message
      FROM studio_leads
      WHERE id = ${opts.leadId} AND studio_account_id = ${accountId}
      LIMIT 1
    `) as unknown as {
      id: string;
      title: string | null;
      description: string | null;
      contact_info: string | null;
      ai_message: string | null;
    }[];
    if (!rows[0]) return null;
    const reason = str(rows[0].ai_message) ?? str(rows[0].description) ?? str(rows[0].title);
    return {
      kind: "lead",
      id: rows[0].id,
      name: null,
      phone: extractPhone(rows[0].contact_info),
      reason,
    };
  }
  if (opts.clientId) {
    const rows = (await sql`
      SELECT id, name, phone FROM studio_clients
      WHERE id = ${opts.clientId} AND studio_account_id = ${accountId}
      LIMIT 1
    `) as unknown as { id: string; name: string | null; phone: string | null }[];
    if (!rows[0]) return null;
    return {
      kind: "client",
      id: rows[0].id,
      name: str(rows[0].name),
      phone: extractPhone(rows[0].phone),
      reason: null,
    };
  }
  return null;
}

/** C'è già una chiamata in corso per questo lead (max 1 in corso per lead). */
export async function hasActiveCall(accountId: string, leadId: string): Promise<boolean> {
  const rows = (await sql`
    SELECT id FROM studio_calls
    WHERE lead_id = ${leadId}
      AND studio_account_id = ${accountId}
      AND status IN ('queued', 'ringing', 'in-progress', 'forwarding')
      AND created_at > now() - (${ACTIVE_CALL_WINDOW_MINUTES} * interval '1 minute')
    LIMIT 1
  `) as unknown as { id: string }[];
  return rows.length > 0;
}

export interface StartedCall {
  id: string;
  vapi_call_id: string | null;
  status: string;
  lead_id: string | null;
  client_id: string | null;
  phone_number: string | null;
  created_at: string;
}

/**
 * Avvia la chiamata in uscita: assicura l'assistente dello studio, chiama
 * POST /call di Vapi con l'override del primo messaggio (nome + motivo) e
 * registra la chiamata in studio_calls (stato iniziale `queued`).
 * Il chiamante ha già validato numero e VAPI_PHONE_NUMBER_ID.
 */
export async function startStudioCall(
  accountId: string,
  target: CallTarget,
  phoneNumberId: string,
): Promise<StartedCall> {
  const key = vapiApiKey();
  if (!key) {
    throw new Error("Chiamate AI non configurate: manca VAPI_API_KEY tra i secret.");
  }
  const sync = await ensureStudioAssistant(accountId);
  const firstMessage = buildCallFirstMessage(sync.studioName, {
    name: target.name,
    reason: target.reason,
  });
  const payload = {
    assistantId: sync.assistantId,
    phoneNumberId,
    customer: { number: target.phone },
    assistantOverrides: {
      firstMessage,
      variableValues: {
        nome: target.name ?? "",
        motivo: target.reason ?? "",
        studio: sync.studioName,
      },
    },
    metadata: {
      accountId,
      leadId: target.kind === "lead" ? target.id : null,
      clientId: target.kind === "client" ? target.id : null,
    },
  };
  const res = await vapiFetch("/call", { method: "POST", body: payload }, key);
  if (!res.ok) {
    const detail = await vapiErrorText(res);
    console.error("vapi call POST error", res.status, detail);
    throw new Error(`Vapi: la chiamata non è partita (HTTP ${res.status}).`);
  }
  const data = (await res.json().catch(() => null)) as { id?: string; status?: string } | null;
  const vapiCallId = str(data?.id);
  const status = str(data?.status) ?? "queued";
  const rows = (await sql`
    INSERT INTO studio_calls
      (studio_account_id, vapi_call_id, lead_id, client_id, phone_number, status, direction)
    VALUES (
      ${accountId}, ${vapiCallId},
      ${target.kind === "lead" ? target.id : null},
      ${target.kind === "client" ? target.id : null},
      ${target.phone}, ${status}, 'outbound'
    )
    RETURNING id, vapi_call_id, status, lead_id, client_id, phone_number, created_at
  `) as unknown as StartedCall[];
  return rows[0];
}

// ---------------------------------------------------------------------------
// Disponibilità orari per l'assistente (strumento verifica_disponibilita)
// ---------------------------------------------------------------------------

function normText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Risposta allo strumento verifica_disponibilita: i primi due orari liberi
 * dello studio (stessi orari del cervello chat) in testo per la voce.
 * Non lancia mai: in caso di errore restituisce un'istruzione di fallback.
 */
export async function voiceAvailabilityReply(
  accountId: string | null,
  servizio: string | null,
): Promise<string> {
  const fallback =
    "Non riesco a leggere il calendario: dì alla persona che lo studio la ricontatterà e prendi nota di nome, numero e richiesta.";
  if (!accountId) return fallback;
  try {
    const ctx = await loadStudioVoiceContext(accountId);
    if (!ctx) return fallback;
    let duration: number | null = null;
    if (servizio) {
      const wanted = normText(servizio).trim();
      const found = ctx.services.find((s) => {
        const n = normText(s.name).trim();
        return n && wanted && (n.includes(wanted) || wanted.includes(n));
      });
      duration = found?.duration_minutes ?? null;
    }
    const slots = await freeSlotsForVoice(accountId, duration, ctx.hours);
    if (!slots.length) {
      return "Nessun orario libero nei prossimi 14 giorni: dì alla persona che lo studio la ricontatterà per fissare l'appuntamento e prendi nota di nome, numero e richiesta.";
    }
    return `Primi orari liberi: ${slots.map((s) => s.label).join("; ")}. Proponili alla persona; se le vanno bene prendi nota di nome, numero e servizio e dì che lo studio confermerà l'appuntamento.`;
  } catch (e) {
    console.error("vapi availability error", e);
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Webhook Vapi (end-of-call-report, tool-calls)
// ---------------------------------------------------------------------------

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** Studio dell'evento: da metadata, poi dall'assistente, poi dalla chiamata. */
async function resolveEventAccountId(
  metadata: Record<string, unknown>,
  assistantId: string | null,
  callId: string | null,
): Promise<string | null> {
  let accountId = str(metadata.accountId);
  if (!accountId && assistantId) {
    const rows = (await sql`
      SELECT id FROM studio_accounts WHERE vapi_assistant_id = ${assistantId} LIMIT 1
    `) as unknown as { id: string }[];
    accountId = str(rows[0]?.id);
  }
  if (!accountId && callId) {
    const rows = (await sql`
      SELECT studio_account_id FROM studio_calls WHERE vapi_call_id = ${callId} LIMIT 1
    `) as unknown as { studio_account_id: string | null }[];
    accountId = str(rows[0]?.studio_account_id);
  }
  return accountId;
}

/**
 * Chiamante in entrata → lead dello studio: se esiste già una lead con lo
 * stesso numero si riusa e si aggiorna il riassunto; altrimenti se ne crea una
 * nuova (source 'call') con nome (se detto), numero e richiesta.
 */
async function ensureInboundLead(
  accountId: string,
  callerNumber: string | null,
  callerName: string | null,
  request: string | null,
  summary: string | null,
): Promise<string | null> {
  const summaryText = (summary ?? request ?? "").trim().slice(0, 1000) || null;
  const digits = callerNumber ? callerNumber.replace(/\D/g, "").slice(-9) : "";
  if (digits.length >= 6) {
    const rows = (await sql`
      SELECT id FROM studio_leads
      WHERE studio_account_id = ${accountId}
        AND contact_info IS NOT NULL
        AND regexp_replace(contact_info, '[^0-9]', '', 'g') LIKE ${"%" + digits}
      ORDER BY created_at DESC
      LIMIT 1
    `) as unknown as { id: string }[];
    if (rows[0]) {
      if (summaryText) {
        await sql`
          UPDATE studio_leads
          SET last_call_summary = ${summaryText}, updated_at = now()
          WHERE id = ${rows[0].id}
        `;
      }
      return rows[0].id;
    }
  }
  const title = callerName
    ? `Chiamata in entrata — ${callerName}`
    : callerNumber
      ? `Chiamata in entrata da ${callerNumber}`
      : "Chiamata in entrata";
  const description = (request ?? summary ?? "").trim().slice(0, 2000) || null;
  const inserted = (await sql`
    INSERT INTO studio_leads
      (studio_account_id, source, title, description, contact_info, last_call_summary)
    VALUES (
      ${accountId}, 'call', ${title.slice(0, 200)}, ${description},
      ${callerNumber}, ${summaryText}
    )
    RETURNING id
  `) as unknown as { id: string }[];
  return str(inserted[0]?.id);
}

interface VapiToolCallItem {
  id?: string;
  toolCallId?: string;
  name?: string;
  arguments?: unknown;
  function?: { name?: string; arguments?: unknown };
}

/** Evento `tool-calls`: esegue gli strumenti e restituisce i risultati a Vapi. */
async function handleToolCalls(
  message: Record<string, unknown>,
  metadata: Record<string, unknown>,
  callId: string | null,
): Promise<{ results: { toolCallId: string; result: string }[] }> {
  const listRaw = message.toolCallList ?? message.toolCalls;
  const list = Array.isArray(listRaw) ? (listRaw as VapiToolCallItem[]) : [];
  const call = (message.call && typeof message.call === "object"
    ? message.call
    : {}) as Record<string, unknown>;
  const assistantId = str(call.assistantId) ?? str(message.assistantId);
  const accountId = await resolveEventAccountId(metadata, assistantId, callId);
  const results: { toolCallId: string; result: string }[] = [];
  for (const tc of list) {
    const toolCallId = str(tc.toolCallId) ?? str(tc.id) ?? "";
    const name = str(tc.function?.name) ?? str(tc.name) ?? "";
    const rawArgs = tc.function?.arguments ?? tc.arguments;
    let args: Record<string, unknown> = {};
    if (typeof rawArgs === "string") {
      try {
        const parsed = JSON.parse(rawArgs) as unknown;
        if (parsed && typeof parsed === "object") args = parsed as Record<string, unknown>;
      } catch {
        args = {};
      }
    } else if (rawArgs && typeof rawArgs === "object") {
      args = rawArgs as Record<string, unknown>;
    }
    let result: string;
    if (name === VAPI_TOOL_AVAILABILITY) {
      result = await voiceAvailabilityReply(accountId, str(args.servizio));
    } else {
      result = "Strumento non disponibile.";
    }
    results.push({ toolCallId, result });
  }
  return { results };
}

export interface VapiWebhookReply {
  /** Presente solo per l'evento `tool-calls` (risposta sincrona a Vapi). */
  results?: { toolCallId: string; result: string }[];
}

/**
 * Gestisce un evento del webhook Vapi. Non lancia mai: gli errori vengono
 * loggati (il webhook risponde sempre 200).
 *
 * - tool-calls: esegue verifica_disponibilita e restituisce i risultati.
 * - end-of-call-report: aggiorna la chiamata in studio_calls (stato, durata,
 *   transcript, summary, recordingUrl, endedReason, direzione, numero
 *   chiamante) trovando studio e lead da metadata (o dall'assistente /
 *   dall'id chiamata), e salva il riassunto breve sul lead
 *   (studio_leads.last_call_summary). Per una chiamata IN ENTRATA senza lead
 *   salva il chiamante come nuova lead (source 'call').
 */
export async function handleVapiWebhook(payload: unknown): Promise<VapiWebhookReply | undefined> {
  try {
    const root = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
    if (!root) return;
    const message = (root.message && typeof root.message === "object"
      ? root.message
      : root) as Record<string, unknown>;
    const type = str(message.type) ?? "";
    const call = (message.call && typeof message.call === "object"
      ? message.call
      : {}) as Record<string, unknown>;
    const callId = str(call.id) ?? str(message.callId);
    const metaRaw =
      call.metadata && typeof call.metadata === "object"
        ? call.metadata
        : message.metadata && typeof message.metadata === "object"
          ? message.metadata
          : {};
    const metadata = metaRaw as Record<string, unknown>;
    const assistantId = str(call.assistantId) ?? str(message.assistantId);
    const metaLeadId = str(metadata.leadId);
    const metaClientId = str(metadata.clientId);

    if (type === "tool-calls") {
      return await handleToolCalls(message, metadata, callId);
    }

    if (type === "status-update") {
      const status = str(message.status);
      if (callId && status) {
        await sql`
          UPDATE studio_calls SET status = ${status}, updated_at = now()
          WHERE vapi_call_id = ${callId}
        `;
      }
      return;
    }

    if (type !== "end-of-call-report") return;

    let accountId = await resolveEventAccountId(metadata, assistantId, callId);

    const artifact = (message.artifact && typeof message.artifact === "object"
      ? message.artifact
      : {}) as Record<string, unknown>;
    const analysis = (message.analysis && typeof message.analysis === "object"
      ? message.analysis
      : {}) as Record<string, unknown>;

    const status = str(call.status) ?? "ended";
    const durationSeconds = num(message.durationSeconds ?? call.durationSeconds);
    const transcript = str(message.transcript) ?? str(artifact.transcript);
    const summary = str(analysis.summary) ?? str(artifact.summary) ?? str(message.summary);
    const recordingUrl = str(artifact.recordingUrl) ?? str(message.recordingUrl);
    const endedReason = str(message.endedReason) ?? str(call.endedReason);

    // Direzione: Vapi mette call.type = inboundPhoneCall / outboundPhoneCall.
    // Senza tipo, una chiamata con lead/cliente in metadata è in uscita.
    const callType = str(call.type);
    const callDir = str(call.direction);
    let direction: "inbound" | "outbound" | null =
      callType === "inboundPhoneCall"
        ? "inbound"
        : callType === "outboundPhoneCall"
          ? "outbound"
          : callDir === "inbound" || callDir === "outbound"
            ? callDir
            : null;
    if (!direction && (metaLeadId || metaClientId)) direction = "outbound";

    const customer = (call.customer && typeof call.customer === "object"
      ? call.customer
      : message.customer && typeof message.customer === "object"
        ? message.customer
        : {}) as Record<string, unknown>;
    const callerNumber = str(customer.number);

    let leadId = metaLeadId;
    let callRowId: string | null = null;
    if (callId) {
      const updated = (await sql`
        UPDATE studio_calls
        SET status = ${status},
            duration_seconds = ${durationSeconds},
            transcript = ${transcript},
            summary = ${summary},
            recording_url = ${recordingUrl},
            ended_reason = ${endedReason},
            direction = COALESCE(${direction}::text, direction),
            phone_number = COALESCE(phone_number, ${callerNumber}::text),
            updated_at = now()
        WHERE vapi_call_id = ${callId}
        RETURNING id, studio_account_id, lead_id, direction
      `) as unknown as {
        id: string;
        studio_account_id: string | null;
        lead_id: string | null;
        direction: string | null;
      }[];
      if (updated[0]) {
        callRowId = updated[0].id;
        leadId = leadId ?? updated[0].lead_id;
        accountId = accountId ?? str(updated[0].studio_account_id);
        direction = direction ?? (updated[0].direction === "inbound" ? "inbound" : null);
      } else if (accountId) {
        // Chiamata non registrata da noi (es. chiamata in entrata o avviata
        // dalla dashboard Vapi): si salva comunque l'esito.
        const inserted = (await sql`
          INSERT INTO studio_calls
            (studio_account_id, vapi_call_id, lead_id, client_id, phone_number, status,
             duration_seconds, transcript, summary, recording_url, ended_reason, direction)
          VALUES (
            ${accountId}, ${callId}, ${leadId}, ${metaClientId},
            ${callerNumber}, ${status},
            ${durationSeconds}, ${transcript}, ${summary}, ${recordingUrl}, ${endedReason},
            ${direction ?? "outbound"}
          )
          RETURNING id
        `) as unknown as { id: string }[];
        callRowId = str(inserted[0]?.id);
      }
    }

    // Chiamata in entrata senza lead: il chiamante diventa una nuova lead
    // (nome se detto, numero, richiesta nel riassunto) visibile nel tab Lead.
    if (accountId && direction === "inbound" && !leadId) {
      const structuredRaw = analysis.structuredData ?? artifact.structuredData;
      const structured = (structuredRaw && typeof structuredRaw === "object"
        ? structuredRaw
        : {}) as Record<string, unknown>;
      const callerName =
        str(structured.callerName) ?? str(structured.caller_name) ?? str(structured.nome);
      const request =
        str(structured.request) ?? str(structured.richiesta) ?? str(structured.reason);
      const newLeadId = await ensureInboundLead(
        accountId,
        callerNumber,
        callerName,
        request,
        summary,
      );
      if (newLeadId) {
        leadId = newLeadId;
        if (callRowId) {
          await sql`
            UPDATE studio_calls
            SET lead_id = ${newLeadId}, updated_at = now()
            WHERE id = ${callRowId}
          `;
        }
      }
    }

    if (leadId && summary) {
      if (accountId) {
        await sql`
          UPDATE studio_leads
          SET last_call_summary = ${summary.slice(0, 1000)}, updated_at = now()
          WHERE id = ${leadId} AND studio_account_id = ${accountId}
        `;
      } else {
        await sql`
          UPDATE studio_leads
          SET last_call_summary = ${summary.slice(0, 1000)}, updated_at = now()
          WHERE id = ${leadId}
        `;
      }
    }
  } catch (e) {
    console.error("vapi webhook error", e);
  }
}
