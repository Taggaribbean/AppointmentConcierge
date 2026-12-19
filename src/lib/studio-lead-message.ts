// Studio — Lead generation Fase 2: bozza AI del messaggio di primo contatto.
//
// HUMAN-IN-THE-LOOP: questo modulo produce soltanto una BOZZA testuale e la
// salva sulla lead (`studio_leads.ai_message`). Il titolare la rivede, la
// modifica e la invia a mano dal suo canale (WhatsApp / Instagram / email).
// Qui non esiste — e non deve esistere — alcun invio automatico.
//
// Riusa lo stesso pattern LLM del resto dell'app (chat completions via fetch,
// nessun SDK aggiuntivo: vedi src/lib/studio-brain.ts e src/lib/studio-leads.ts).
import { sql } from "~/db";

export interface LeadMessageLead {
  id: string;
  source: string;
  source_url: string | null;
  title: string;
  description: string | null;
  location: string | null;
  price: string | null;
  contact_info: string | null;
  matched_keyword: string | null;
  ai_message: string | null;
  ai_message_at: string | null;
}

export interface LeadMessageService {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  duration_minutes: number | null;
  price_cents: number | null;
}

export interface LeadMessageResult {
  message: string;
  service: { id: string; name: string } | null;
  generated_at: string;
}

// ---------------------------------------------------------------------------
// LLM (pattern condiviso)
// ---------------------------------------------------------------------------
export function llmKey(): string | null {
  return process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || null;
}

export function llmModel(): string {
  return process.env.LLM_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini";
}

export interface LlmCallOptions {
  system: string;
  user: string;
  temperature?: number;
  timeoutMs?: number;
}

export type LlmCallOutcome =
  | { ok: true; content: string }
  | { ok: false; status: number; error: string; reason: "no_key" | "http" | "empty" | "network" };

/**
 * Una chiamata chat-completions in modalità JSON. Non lancia mai: gli errori
 * tornano come esito strutturato, così il chiamante può rispondere con un
 * messaggio chiaro invece di andare in 500.
 */
export async function llmChatJson(opts: LlmCallOptions): Promise<LlmCallOutcome> {
  const key = llmKey();
  if (!key) {
    return {
      ok: false,
      status: 502,
      reason: "no_key",
      error:
        "Generazione AI non disponibile: manca la chiave del modello (OPENAI_API_KEY). " +
        "Puoi comunque scrivere il messaggio a mano.",
    };
  }
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: llmModel(),
        temperature: opts.temperature ?? 0.6,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
    });
    if (!res.ok) {
      return {
        ok: false,
        status: 502,
        reason: "http",
        error: `Il servizio AI ha risposto con un errore (HTTP ${res.status}). Riprova tra qualche secondo.`,
      };
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content || !content.trim()) {
      return { ok: false, status: 502, reason: "empty", error: "Il servizio AI ha risposto a vuoto. Riprova." };
    }
    return { ok: true, content };
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    const timeout = name === "TimeoutError" || name === "AbortError";
    return {
      ok: false,
      status: 502,
      reason: "network",
      error: timeout
        ? "Il servizio AI non ha risposto in tempo. Riprova."
        : "Il servizio AI non è raggiungibile in questo momento. Riprova.",
    };
  }
}

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------
const SOURCE_LABEL: Record<string, string> = {
  subito: "Subito.it",
  facebook: "un gruppo Facebook",
  manual: "un annuncio online",
};

export function sourceLabel(source: string): string {
  return SOURCE_LABEL[source] ?? "un annuncio online";
}

/** Prompt di sistema: le regole di onestà e di forma del primo contatto. */
export function buildLeadMessageSystem(): string {
  return [
    "Sei l'assistente di uno studio professionale italiano del settore bellezza/benessere (estetica, extension ciglia, unghie, capelli, trucco).",
    "Devi scrivere il messaggio di PRIMO CONTATTO per una persona che ha pubblicato online una richiesta pertinente ai servizi dello studio.",
    "",
    "Regole inderogabili:",
    '1. È davvero il primo contatto: non dare mai per scontato un rapporto precedente o una conversazione già avviata. Vietato scrivere "come da accordi", "piacere di risentirti", "come ti dicevo", "grazie per averci contattato", "in riferimento alla nostra conversazione".',
    '2. Apri dicendo con onestà DOVE hai visto la richiesta e COSA la persona sta cercando, con parole tue. Esempio: "Ho visto il tuo annuncio su Subito.it in cui cercavi un corso di extension ciglia".',
    "3. Presenta in una frase lo studio (usa il nome esatto che ti viene fornito) e il servizio pertinente alla richiesta, collegandolo a ciò che la persona cerca.",
    "4. Chiudi con UNA sola domanda aperta, o un invito semplice a rispondere in chat (es. \"Se ti va, scrivimi qui: ti racconto come funziona\" oppure \"Dimmi pure cosa cerchi esattamente, così ti dico se possiamo aiutarti\").",
    "5. Lunghezza: 2-4 frasi brevi. Tono cordiale, concreto, professionale. Dai del tu alla persona.",
    '6. Vietato: urgenza, scarsità, "solo per te", sconti o prezzi non forniti, promesse di risultati, affermazioni non verificabili, più di una emoji.',
    "7. Non inventare nulla che non ti sia stato dato (prezzi, indirizzi, orari, certificazioni, disponibilità).",
    "8. Scrivi in italiano, senza formule da lettera commerciale e senza firma.",
    "",
    'Rispondi SOLO con un JSON valido di questa forma: {"message": "il testo del messaggio"}.',
  ].join("\n");
}

export interface LeadMessagePromptInput {
  lead: Pick<
    LeadMessageLead,
    "source" | "source_url" | "title" | "description" | "location" | "price" | "matched_keyword"
  >;
  studioName: string;
  service: LeadMessageService | null;
  previousMessage?: string | null;
}

/** Prompt utente: i soli fatti disponibili, in JSON. */
export function buildLeadMessageUser(input: LeadMessagePromptInput): string {
  const l = input.lead;
  const payload = {
    studio: { nome: input.studioName },
    lead: {
      canale_dove_e_stata_trovata: sourceLabel(l.source),
      titolo_annuncio: l.title,
      testo_richiesta: (l.description ?? "").slice(0, 900),
      localita: l.location,
      prezzo_indicato_nell_annuncio: l.price,
      parola_chiave_cercata: l.matched_keyword,
    },
    servizio_da_presentare: input.service
      ? {
          nome: input.service.name,
          descrizione: (input.service.description ?? "").slice(0, 400),
          categoria: input.service.category,
          durata_minuti: input.service.duration_minutes,
        }
      : null,
    nota_operativa: [
      input.service
        ? "Collega il servizio a quello che la persona cerca."
        : "Non citare un servizio specifico: invita la persona a raccontarti cosa le serve.",
      input.previousMessage
        ? "Esiste già una bozza (versione_precedente_da_migliorare): scrivine una versione diversa e migliore, senza copiarla."
        : "",
    ]
      .filter(Boolean)
      .join(" "),
    versione_precedente_da_migliorare: input.previousMessage ?? undefined,
  };
  return JSON.stringify(payload);
}

// ---------------------------------------------------------------------------
// Scelta del servizio pertinente
// ---------------------------------------------------------------------------
const STOPWORDS = new Set([
  "cerco", "cerca", "cercasi", "vorrei", "vendo", "corso", "corsi", "per", "con",
  "della", "dello", "delle", "degli", "presso", "zona", "sono", "come", "dove",
  "anche", "molto", "buon", "buona", "questa", "questo", "nella", "nelle",
]);

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4 && !STOPWORDS.has(t));
}

/**
 * Sceglie il servizio più pertinente confrontando il testo della lead con nome,
 * categoria e descrizione dei servizi dello studio. Se non c'è nessuna
 * sovvenzione usa il primo servizio del listino (il principale), che è comunque
 * un'indicazione ragionevole per uno studio; se il listino è vuoto ritorna null.
 */
export function pickRelevantService(
  leadText: string,
  services: LeadMessageService[],
): LeadMessageService | null {
  if (!services.length) return null;
  const words = new Set(tokens(leadText));
  let best: LeadMessageService | null = null;
  let bestScore = 0;
  for (const s of services) {
    const serviceTokens = new Set(tokens(`${s.name} ${s.category ?? ""} ${s.description ?? ""}`));
    let score = 0;
    for (const t of serviceTokens) if (words.has(t)) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best ?? services[0];
}

// ---------------------------------------------------------------------------
// Parsing della risposta del modello
// ---------------------------------------------------------------------------
/** Accetta sia il JSON richiesto sia, come tolleranza, il testo nudo. */
export function extractMessage(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  try {
    const parsed = JSON.parse(t) as { message?: unknown; testo?: unknown };
    const v = typeof parsed.message === "string" ? parsed.message : parsed.testo;
    if (typeof v === "string" && v.trim()) return v.trim();
  } catch {
    // il modello ha ignorato il formato JSON: uso il testo così com'è
  }
  if (t.startsWith("{")) return ""; // JSON malformato: meglio un errore che un JSON in faccia al titolare
  return t;
}

// ---------------------------------------------------------------------------
// Persistenza
// ---------------------------------------------------------------------------
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadLead(
  studioAccountId: string,
  leadId: string,
): Promise<LeadMessageLead | null> {
  if (!UUID_RE.test(leadId)) return null;
  const rows = (await sql`
    SELECT id, source, source_url, title, description, location, price, contact_info,
           matched_keyword, ai_message, ai_message_at
    FROM studio_leads
    WHERE id = ${leadId} AND studio_account_id = ${studioAccountId}
  `) as unknown as LeadMessageLead[];
  return rows[0] ?? null;
}

export async function listStudioServices(studioAccountId: string): Promise<LeadMessageService[]> {
  const rows = (await sql`
    SELECT id, name, description, category, duration_minutes, price_cents
    FROM studio_services
    WHERE studio_account_id = ${studioAccountId} AND active = true
    ORDER BY sort_order ASC, name ASC
    LIMIT 50
  `) as unknown as LeadMessageService[];
  return rows;
}

export async function studioName(studioAccountId: string): Promise<string> {
  const rows = (await sql`
    SELECT studio_name FROM studio_accounts WHERE id = ${studioAccountId}
  `) as unknown as { studio_name: string }[];
  return rows[0]?.studio_name?.trim() || "il nostro studio";
}

export async function saveLeadMessage(
  studioAccountId: string,
  leadId: string,
  message: string,
): Promise<boolean> {
  if (!UUID_RE.test(leadId)) return false;
  const rows = await sql`
    UPDATE studio_leads
    SET ai_message = ${message}, ai_message_at = now(), updated_at = now()
    WHERE id = ${leadId} AND studio_account_id = ${studioAccountId}
    RETURNING id
  `;
  return !!rows[0];
}

// ---------------------------------------------------------------------------
// Generazione
// ---------------------------------------------------------------------------
export type GenerateLeadMessageOutcome =
  | { ok: true; result: LeadMessageResult }
  | { ok: false; status: number; error: string };

/**
 * Genera (o rigenera) la bozza di primo contatto per una lead dello studio e la
 * salva. Non invia niente a nessuno: torna solo il testo per la revisione umana.
 */
export async function generateLeadMessage(
  studioAccountId: string,
  leadId: string,
  opts: { previousMessage?: string | null } = {},
): Promise<GenerateLeadMessageOutcome> {
  const lead = await loadLead(studioAccountId, leadId);
  if (!lead) return { ok: false, status: 404, error: "Lead non trovata." };

  const name = await studioName(studioAccountId);
  const services = await listStudioServices(studioAccountId);
  const service = pickRelevantService(
    [lead.title, lead.description ?? "", lead.matched_keyword ?? ""].join(" "),
    services,
  );

  const outcome = await llmChatJson({
    system: buildLeadMessageSystem(),
    user: buildLeadMessageUser({ lead, studioName: name, service, previousMessage: opts.previousMessage }),
    temperature: 0.6,
  });
  if (!outcome.ok) {
    return { ok: false, status: outcome.status, error: outcome.error };
  }
  const message = extractMessage(outcome.content);
  if (!message) {
    return {
      ok: false,
      status: 502,
      error: "Il servizio AI ha risposto in un formato non utilizzabile. Riprova.",
    };
  }
  const saved = await saveLeadMessage(studioAccountId, lead.id, message);
  if (!saved) return { ok: false, status: 404, error: "Lead non trovata." };

  return {
    ok: true,
    result: {
      message,
      service: service ? { id: service.id, name: service.name } : null,
      generated_at: new Date().toISOString(),
    },
  };
}
