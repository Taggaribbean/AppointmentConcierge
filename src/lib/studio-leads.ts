// Studio — Lead generation (Fase 1).
// Il titolare imposta i criteri (keywords + località) e l'app cerca richieste
// pertinenti su Subito.it, le filtra con euristiche (acquirente vs venditore) e
// le salva come "lead" per studio. I gruppi Facebook NON sono scrapati (login +
// anti-bot + ToS): passano dall'import manuale.
//
// Fase 2 (bozza AI del primo contatto) e Fase 3 (contatto automatico) NON sono
// implementate qui.
import { sql } from "~/db";
import { sessionAccount } from "~/lib/studio-accounts";
import { studioAuth } from "~/lib/studio-auth";

// ---------------------------------------------------------------------------
// Tipi e criteri
// ---------------------------------------------------------------------------

export const LEAD_STATUSES = ["new", "to_contact", "contacted", "archived"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_SOURCES = ["subito", "tavily", "facebook", "manual"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

/** Keywords di partenza: chi cerca un corso del settore beauty è una lead. */
export const DEFAULT_LEAD_KEYWORDS = [
  "cerco corso estetica",
  "corso extension ciglia",
  "cerco corso lash",
  "corso onicotecnica",
  "cerco corso trucco",
];

export interface LeadGenSettings {
  keywords: string[];
  location: string | null;
  /**
   * "Istruzioni per la ricerca": testo libero del titolare su come scegliere le
   * lead (es. "cerco persone che vogliono comprare un corso, non scuole che
   * vendono corsi"). Guida la query web e il filtro anti-venditore.
   */
  instructions: string | null;
}

/** Lunghezza massima delle istruzioni salvate (caratteri). */
export const LEAD_INSTRUCTIONS_MAX = 600;

/** Testo libero → stringa pulita (spazi collassati, max N caratteri) o null. */
export function normalizeLeadInstructions(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t) return null;
  return t.slice(0, LEAD_INSTRUCTIONS_MAX).trim();
}

/** Normalizza i criteri letti dal DB (jsonb) o dal client: mai lanciare. */
export function normalizeLeadGenSettings(raw: unknown): LeadGenSettings {
  let obj: Record<string, unknown> = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      obj = {};
    }
  }
  const kws = Array.isArray(obj.keywords) ? obj.keywords : [];
  const keywords: string[] = [];
  for (const k of kws) {
    if (typeof k !== "string") continue;
    const t = k.trim();
    if (!t) continue;
    if (keywords.some((x) => x.toLowerCase() === t.toLowerCase())) continue;
    keywords.push(t);
    if (keywords.length >= 20) break;
  }
  const loc = obj.location;
  return {
    keywords: keywords.length ? keywords : [...DEFAULT_LEAD_KEYWORDS],
    location: typeof loc === "string" && loc.trim() ? loc.trim() : null,
    instructions: normalizeLeadInstructions(obj.instructions),
  };
}

export async function getLeadGenSettings(studioAccountId: string): Promise<LeadGenSettings> {
  const rows = (await sql`
    SELECT lead_gen_settings FROM studio_accounts WHERE id = ${studioAccountId}
  `) as { lead_gen_settings: unknown }[];
  return normalizeLeadGenSettings(rows[0]?.lead_gen_settings);
}

export async function saveLeadGenSettings(
  studioAccountId: string,
  settings: LeadGenSettings,
): Promise<LeadGenSettings> {
  const clean = normalizeLeadGenSettings(settings);
  await sql`
    UPDATE studio_accounts SET lead_gen_settings = ${JSON.stringify(clean)}::jsonb
    WHERE id = ${studioAccountId}
  `;
  return clean;
}

// ---------------------------------------------------------------------------
// Auth (stesso pattern degli altri endpoint /api/studio/*)
// ---------------------------------------------------------------------------

/**
 * Sessione account titolare obbligatoria. La chiave admin condivisa NON è
 * collegata a un account (e quindi non ha lead proprie) → 403, come altrove.
 */
export async function requireStudioAccount(request: Request): Promise<{ id: string } | Response> {
  const account = await sessionAccount(request);
  if (!account) {
    if (studioAuth(request)) {
      return Response.json(
        {
          error:
            "Questa operazione richiede l'accesso con email e password del titolare (la chiave admin non \u00e8 collegata a un account).",
        },
        { status: 403 },
      );
    }
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return account;
}

// ---------------------------------------------------------------------------
// Fetch Subito.it
// ---------------------------------------------------------------------------

const SUBITO_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

/**
 * Intestazioni verificate il 2026-10-07: con questa combinazione (UA + Accept +
 * Accept-Language + sec-fetch-* + sec-ch-ua*) Subito.it risponde 200. Senza le
 * intestazioni "navigazione" risponde 403 (Akamai Access Denied).
 */
export const SUBITO_HEADERS: Record<string, string> = {
  "user-agent": SUBITO_UA,
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "accept-language": "it-IT,it;q=0.9,en;q=0.8",
  "sec-fetch-dest": "document",
  "sec-fetch-mode": "navigate",
  "sec-fetch-site": "none",
  "upgrade-insecure-requests": "1",
  "sec-ch-ua": '"Chromium";v="126", "Not)A;Brand";v="24"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"macOS"',
};

/**
 * URL di ricerca annunci su tutta Italia (verificato sul sito live).
 *
 * Verifica del 2026-10-07 sulle alternative (il dubbio era che "vendita/usato",
 * cioè merce usata in vendita, portasse annunci sbagliati). Esiti, con
 * SUBITO_HEADERS, su keyword "cerco corso extension ciglia" e parseSubitoHtml:
 *   - /annunci-italia/vendita/usato/?q=      → 200, 1 annuncio (cerco-lavoro)
 *   - /annunci-italia/vendita/?q=            → 200, 30 annunci MA è la lista
 *                                              generica multi-categoria (auto,
 *                                              bici, telefonia…): non è una
 *                                              ricerca pertinente
 *   - /annunci-italia/vendita/servizi/?q=    → 200, 0 annunci
 *   - /annunci-italia/?q= (tutte categorie)  → 404
 *   - /annunci-italia/corsi/?q=              → 404
 *   - …/usato/servizi, …/servizi-formazione  → 404
 * Quindi l'URL attuale è il migliore disponibile: le alternative o sono 404 o
 * non filtrano affatto. La pertinenza si gioca sul gate di classifySubitoAd,
 * non sull'URL.
 */
export function subitoSearchUrl(keyword: string): string {
  return `https://www.subito.it/annunci-italia/vendita/usato/?q=${encodeURIComponent(keyword)}`;
}

export interface RawSubitoAd {
  title: string;
  description: string | null;
  location: string | null;
  price: string | null;
  url: string;
  category: string | null;
  date: string | null;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  egrave: "è",
  agrave: "à",
  ograve: "ò",
  igrave: "ì",
  ugrave: "ù",
  euro: "€",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, name: string) => {
    if (name.charAt(0) === "#") {
      const hex = name.charAt(1) === "x" || name.charAt(1) === "X";
      const code = parseInt(hex ? name.slice(2) : name.slice(1), hex ? 16 : 10);
      if (!Number.isFinite(code)) return whole;
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    return ENTITIES[name] ?? whole;
  });
}

/** Il body dell'annuncio può contenere markup/entità: lo riportiamo a testo. */
export function cleanAdText(s: string): string {
  return decodeEntities(
    s
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function geoLocation(geo: unknown): string | null {
  if (!geo || typeof geo !== "object") return null;
  const g = geo as { town?: any; city?: any; region?: any };
  const town = str(g.town?.value);
  const city = str(g.city?.value);
  const shortName = str(g.city?.shortName);
  const region = str(g.region?.value);
  const parts: string[] = [];
  if (town) parts.push(shortName ? `${town} (${shortName})` : town);
  else if (city) parts.push(shortName ? `${city} (${shortName})` : city);
  if (region) parts.push(region);
  return parts.length ? parts.join(", ") : null;
}

function priceOf(item: any): string | null {
  const direct = str(item?.price);
  if (direct) return direct;
  const feat = item?.features?.["/price"];
  const vals = feat?.values;
  if (Array.isArray(vals) && vals.length) {
    const v = str(vals[0]?.value) ?? str(vals[0]?.key);
    if (v) return v;
  }
  if (typeof item?.price === "number") return `${item.price} €`;
  return null;
}

/**
 * Estrae l'array di annunci dal payload Next.js (`__NEXT_DATA__`) della pagina
 * di ricerca. Ritorna null se il payload non è riconoscibile (pagina bloccata,
 * layout cambiato).
 */
export function parseSubitoHtml(html: string): RawSubitoAd[] | null {
  const m = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  if (!m) return null;
  let data: any;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return null;
  }
  const list = data?.props?.pageProps?.initialState?.items?.originalList;
  if (!Array.isArray(list)) return null;
  const out: RawSubitoAd[] = [];
  for (const it of list) {
    if (!it || typeof it !== "object") continue;
    const title = str(it.subject);
    const url = str(it.urls?.default) ?? str(it.urls?.mobile);
    if (!title || !url) continue;
    let description: string | null = null;
    if (typeof it.body === "string" && it.body.trim()) {
      description = cleanAdText(it.body).slice(0, 2000);
    }
    out.push({
      title: cleanAdText(title).slice(0, 300),
      description,
      location: geoLocation(it.geo),
      price: priceOf(it),
      url,
      category: str(it.category?.friendlyName),
      date: str(it.date),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Euristiche acquirente ("cerco") vs venditore ("vendo") — funzionano SENZA LLM
// ---------------------------------------------------------------------------

/** Verbi/forme di richiesta (chi cerca, non chi vende). */
const REQUEST_TERMS = [
  "cerco",
  "cercasi",
  "cercando",
  "ricerco",
  "richiedo",
  "richiesta",
  "sono alla ricerca",
  "sto cercando",
  "mi piacerebbe",
  "vorrei",
  "avrei bisogno",
  "qualcuno che",
  "qualcuno sa",
  "dove posso",
  "consigli",
  "consigliarmi",
  "sapete dirmi",
  "sto valutando",
  "sono interessata a",
  "sono interessato a",
];

/** Verbi/forme di offerta (chi vende corsi o servizi). */
const SELLER_TERMS = [
  "vendo",
  "vendesi",
  "in vendita",
  "offro",
  "offriamo",
  "proponiamo",
  "offerta",
  "iscrizioni aperte",
  "iscriviti",
  "academy",
  "accademia",
  "docente",
  "insegnante certificata",
  "corso con attestato",
  "formazione professionale",
  "promozione",
  "sconto",
  "posti disponibili",
  "posti limitati",
  "organizziamo",
  "prenota il tuo corso",
];

/**
 * Categorie Subito di lavoro: chi cerca/offre lavoro non cerca un corso.
 * (Verificato il 2026-10-07: gli annunci di lavoro finiscono sotto
 * /offerte-lavoro/ e compaiono nelle ricerche per parola chiave.)
 */
const OFFERING_CATEGORIES = new Set(["cerco-lavoro", "offerte-lavoro", "offerte-di-lavoro"]);

/** Fallback quando la categoria non è nel payload: lo slug è nell'URL. */
const JOB_URL_HINTS = ["/offerte-lavoro/", "/cerco-lavoro/"];

/** Contesto di lavoro: annuncio di assunzione o candidatura, non richiesta di corso. */
const JOB_TERMS = [
  "curriculum",
  "candidat",
  "colloquio",
  "assunzione",
  "assumere",
  "inserire nel",
  "ampliamento organico",
  "stiamo cercando",
  "ricerca personale",
  "requisiti",
  "selezione",
  "offerta di lavoro",
  "offerte di lavoro",
  "cerco lavoro",
  "mi propongo",
  "propongo la mia collaborazione",
  "offro la mia disponibilita",
  "disponibilita lavorativa",
  "full time",
  "part time",
  "tirocinio",
  "stipendio",
  "retribuzione",
  "busta paga",
];

/**
 * Termini di formazione GENERICI. Da soli NON bastano piu' a tenere un
 * annuncio: "cerco corso di inglese/nuoto/guida" ne contiene uno ma non
 * riguarda lo studio. Servono solo a spiegare il motivo dello scarto.
 * (Prima erano OR-ati con i termini beauty in un'unica lista RELEVANCE_TERMS:
 * era il bug di pertinenza segnalato dall'owner.)
 */
const GENERIC_FORMATION_TERMS = [
  "corso",
  "corsi",
  "formazione",
  "imparare",
  "lezione",
  "lezioni",
  "master",
  "diploma",
  "attestato",
  "qualific",
  "specializz",
  "aggiornamento",
];

/**
 * Dominio dello studio (beauty/wellness): e' IL gate di pertinenza. Un annuncio
 * e' "in tema" solo se tocca almeno uno di questi termini — oppure un termine
 * distintivo della keyword cercata (vedi keywordDomainTerms).
 */
export const BEAUTY_DOMAIN_TERMS = [
  "estetica",
  "estetista",
  "ciglia",
  "lash",
  "onicotecnica",
  "nail",
  "unghie",
  "manicure",
  "pedicure",
  "trucco",
  "make up",
  "massagg",
  "parrucchier",
  "beauty",
  "skincare",
  "sopracciglia",
  "epilazione",
  "laser",
  "dermopigmentazione",
  "centro estetico",
  "acconciatura",
  "ricostruzione unghie",
  "laminazione",
  "extension",
];

/**
 * "estetica" da sola è AMBIGUA: negli annunci di usato significa "condizioni
 * estetiche" (auto, bici, moto). Nel corpo vale come segnale di settore solo se
 * compare in un contesto beauty esplicito (vedi BEAUTY_CONTEXT_PHRASES).
 */
const AMBIGUOUS_BEAUTY_TERMS = ["estetica"];

/** Contesti in cui "estetica" è davvero il settore dello studio. */
const BEAUTY_CONTEXT_PHRASES = [
  "corso di estetica",
  "corso estetica",
  "corsi di estetica",
  "corsi estetica",
  "lezione di estetica",
  "lezioni di estetica",
  "estetica base",
  "estetica professionale",
  "estetica avanzata",
  "settore estetica",
  "estetica e benessere",
  "istituto di estetica",
  "scuola di estetica",
  "centro estetico",
  "estetista",
];

/**
 * Rete di sicurezza SECONDARIA: materie di corso non-beauty molto comuni su
 * Subito. Scartano l'annuncio solo quando NON c'e' nessun segnale beauty, cosi'
 * non possono mai togliere una lead buona (es. "corso ciglia + corso inglese").
 */
const NON_BEAUTY_SUBJECT_TERMS = [
  "nuoto",
  "inglese",
  "guida",
  "patente",
  "informatica",
  "programmazione",
  "pilates",
  "yoga",
  "crossfit",
  "fotografia",
  "canto",
  "musica",
  "chitarra",
  "pianoforte",
  "cucina",
  "pasticceria",
  "cucito",
  "sartoria",
];

/** Parole della keyword che non identificano il settore (solo l'atto di cercare). */
const KEYWORD_STOPWORDS = new Set([
  "cerco",
  "cercasi",
  "cercando",
  "ricerco",
  "corso",
  "corsi",
  "lezione",
  "lezioni",
  "formazione",
  "master",
  "imparare",
  "di",
  "del",
  "della",
  "dei",
  "degli",
  "per",
  "a",
  "da",
  "in",
  "con",
  "e",
  "il",
  "lo",
  "la",
  "un",
  "uno",
  "una",
  "vorrei",
  "professionale",
  "base",
  "online",
  "come",
  "dove",
  "posso",
  "che",
]);

/**
 * Termini distintivi della keyword dell'utente, senza le parole di "ricerca":
 * "corso extension ciglia" implica il tema ciglia/extension, quindi un annuncio
 * che parla di extension ciglia e' in tema anche se la lista beauty non
 * combaciasse. Serve a non richiedere una lista sempre aggiornata quando il
 * titolare cambia keyword.
 */
export function keywordDomainTerms(keyword: string): string[] {
  const tokens = norm(keyword)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !KEYWORD_STOPWORDS.has(t));
  const out = [...new Set(tokens)];
  if (tokens.length >= 2) out.push(tokens.join(" "));
  return out;
}

export interface Classification {
  keep: boolean;
  reason: string;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function findTerms(text: string, terms: string[]): string[] {
  const hits: string[] = [];
  for (const t of terms) if (text.includes(t)) hits.push(t);
  return hits;
}

/**
 * Una ad è una lead se è una RICHIESTA di qualcuno che cerca (es. "cerco corso
 * extension ciglia"); è scartata se è un'OFFERTA ("vendo/offro corso").
 * Il titolo pesa più del corpo.
 *
 * Pertinenza: l'annuncio deve appartenere al dominio dello studio — un termine
 * di BEAUTY_DOMAIN_TERMS nel TITOLO, oppure nel corpo se il titolo annuncia un
 * corso o il corpo ha un contesto beauty esplicito — o contenere un termine
 * distintivo della keyword cercata (`matchedKeyword`). Un termine di formazione
 * generico ("corso", "attestato"…) NON basta più: "cerco corso di inglese" non è
 * una lead.
 */
export function classifySubitoAd(
  ad: {
    title: string;
    description?: string | null;
    category?: string | null;
    url?: string | null;
  },
  matchedKeyword?: string | null,
): Classification {
  const title = norm(ad.title);
  const body = norm((ad.description ?? "").slice(0, 1200));

  const reqTitle = findTerms(title, REQUEST_TERMS);
  const selTitle = findTerms(title, SELLER_TERMS);
  const reqBody = findTerms(body, REQUEST_TERMS);
  const selBody = findTerms(body, SELLER_TERMS);
  const text = `${title} ${body}`;
  const jobHits = findTerms(text, JOB_TERMS);
  const cat = (ad.category ?? "").toLowerCase();
  const urlLower = (ad.url ?? "").toLowerCase();
  const jobAd =
    OFFERING_CATEGORIES.has(cat) || JOB_URL_HINTS.some((h) => urlLower.includes(h));

  // Gli annunci di lavoro contengono spesso "ricerca/cerca" ("stiamo cercando
  // te") e finirebbero tra le richieste: si scartano se è il titolo a non
  // dichiarare una richiesta di corso/servizio.
  if ((jobAd || jobHits.length) && !reqTitle.length) {
    return { keep: false, reason: jobAd ? "annuncio di lavoro" : "contesto di lavoro" };
  }

  const rel = relevanceGate(ad, matchedKeyword);
  if (!rel.keep) return rel;

  if (reqTitle.length && !selTitle.length) return { keep: true, reason: "richiesta nel titolo" };
  if (selTitle.length && !reqTitle.length) return { keep: false, reason: "offerta nel titolo" };
  if (reqTitle.length && selTitle.length) return { keep: true, reason: "richiesta nel titolo (prevalente)" };
  if (reqBody.length && !selBody.length) return { keep: true, reason: "richiesta nel testo" };
  if (selBody.length && !reqBody.length) return { keep: false, reason: "offerta nel testo" };
  if (reqBody.length && selBody.length) {
    return reqBody.length >= selBody.length
      ? { keep: true, reason: "richiesta prevalente nel testo" }
      : { keep: false, reason: "offerta prevalente nel testo" };
  }
  return { keep: false, reason: "non è una richiesta" };
}

/**
 * Gate di PERTINENZA (settore dello studio), condiviso da Subito.it e dalla
 * ricerca web Tavily. Non guarda se è una richiesta o un'offerta: dice solo se
 * il testo tocca il dominio beauty o un termine distintivo della keyword.
 *
 * Il segnale di SETTORE deve stare nel titolo — è lì che una richiesta dice di
 * cosa parla ("cerco corso extension ciglia") — oppure nel corpo, ma solo se il
 * titolo annuncia già un corso oppure il corpo ha un contesto beauty esplicito.
 * Così non passano più:
 *  - "cerco corso di inglese/nuoto/patente" (solo termine di formazione);
 *  - gli annunci di usato con "condizioni estetiche" (auto, bici, moto);
 *  - i falsi positivi da omonimia (es. l'autore "Trucco" in un libro di diritto).
 */
export function relevanceGate(
  ad: { title: string; description?: string | null },
  matchedKeyword?: string | null,
): Classification {
  const title = norm(ad.title);
  const body = norm((ad.description ?? "").slice(0, 1200));
  const text = `${title} ${body}`;
  const kwTerms = matchedKeyword ? keywordDomainTerms(matchedKeyword) : [];
  const titleBeauty = findTerms(title, BEAUTY_DOMAIN_TERMS);
  const titleKw = findTerms(title, kwTerms);
  const bodyStrongBeauty = findTerms(
    body,
    BEAUTY_DOMAIN_TERMS.filter((t) => !AMBIGUOUS_BEAUTY_TERMS.includes(t)),
  );
  const bodyAmbiguous = findTerms(body, AMBIGUOUS_BEAUTY_TERMS);
  const bodyKw = findTerms(body, kwTerms);
  const beautyCtx = findTerms(text, BEAUTY_CONTEXT_PHRASES).length > 0;
  const titleFormation = findTerms(title, GENERIC_FORMATION_TERMS).length > 0;
  // Segnale nel corpo: vale solo se l'annuncio si presenta come corso (termine
  // di formazione nel titolo) o ha un contesto beauty esplicito. Altrimenti un
  // "Trucco" (cognome) in un libro di diritto o una "estetica" di carrozzeria
  // diventerebbero lead dello studio.
  const bodySignal =
    bodyStrongBeauty.length > 0 || (bodyAmbiguous.length > 0 && beautyCtx) || bodyKw.length > 0;
  const inTheme = titleBeauty.length > 0 || ((titleFormation || beautyCtx) && (bodySignal || titleKw.length > 0));
  if (!inTheme) {
    const generic = findTerms(text, GENERIC_FORMATION_TERMS);
    const offSubject = findTerms(text, NON_BEAUTY_SUBJECT_TERMS);
    // La ricerca per parola chiave su Subito.it è "morbida": senza questo gate
    // un "cerco corso di nuoto/inglese/guida" passava per via di "corso".
    if (offSubject.length) {
      return { keep: false, reason: `fuori tema (materia non beauty: ${offSubject[0]})` };
    }
    if (generic.length) {
      return { keep: false, reason: `fuori tema (formazione generica: ${generic[0]})` };
    }
    return { keep: false, reason: "fuori tema" };
  }
  return { keep: true, reason: "in tema" };
}

// ---------------------------------------------------------------------------
// "Istruzioni per la ricerca" (testo libero del titolare) — funzionano SENZA LLM
// ---------------------------------------------------------------------------

/**
 * Parole che dicono che il titolare cerca una DOMANDA (chi vuole comprare) e non
 * un'offerta: "cerco persone che vogliono comprare un corso, non scuole".
 */
const DEMAND_SIDE_TERMS = [
  "comprare",
  "compra",
  "comprarlo",
  "comprarla",
  "acquistare",
  "acquisto",
  "acquisti",
  "cercano",
  "cercare",
  "cerco",
  "cerca",
  "vogliono",
  "vuole",
  "vorrebbero",
  "vorrei",
  "clienti",
  "clientela",
  "persone che",
  "persone",
  "privati",
  "interessati",
  "interessate",
  "desiderano",
  "hanno bisogno",
  "studenti",
  "studentesse",
  "allieve",
  "allievi",
  "chi cerca",
  "chi vuole",
];

/** Formulazioni che dicono chiaramente "non chi vende". */
const DEMAND_NEGATION_RE =
  /\bnon\s+(scuol|academy|accademi|chi vende|venditor|insegnant|agenzi|distributor|rivenditor)/;

/** Segnali di chi VENDE corsi (cataloghi, scuole, academy, pagine prezzo). */
const SUPPLY_SIDE_TERMS = [
  "iscriviti",
  "iscrizione",
  "iscrizioni",
  "iscriviti ora",
  "prenota",
  "catalogo corsi",
  "catalogo",
  "academy",
  "accademia",
  "nostri corsi",
  "i nostri corsi",
  "diventa",
  "sconto",
  "sconti",
  "offerte",
  "offerta",
  "prezzo",
  "prezzi",
  "listino",
  "quota",
  "posti disponibili",
  "posti limitati",
  "corso con attestato",
  "videocorso",
  "certificazione",
  // Segnali di scuole/enti di formazione (falso positivo BVM "Corsi Formazione…").
  "corsi formazione",
  "corso formazione",
  "corsi di formazione",
  "corso di formazione",
  "formazione professionale",
  "iscriviti al corso",
  "iscrizione al corso",
  "programma del corso",
  "costo del corso",
  "prezzo del corso",
  "€",
];

/** Segnali di vendita nell'URL (pagine corso/catalogo/iscrizione di una scuola). */
const SUPPLY_SIDE_URL_HINTS = [
  "/cors",
  "/corsi/",
  "/corso-",
  "/corso/",
  "catalogo",
  "academy",
  "accademia",
  "scuola",
  "iscri",
  "/shop",
  "/prodott",
  "store",
];

export interface InstructionState {
  /** Istruzioni presenti (non vuote). */
  active: boolean;
  /** Le istruzioni descrivono una DOMANDA → si scartano i venditori. */
  demandSide: boolean;
  /** Parole che hanno fatto scattare il lato domanda. */
  terms: string[];
}

/** Legge le istruzioni del titolare e decide se il filtro anti-venditore vale. */
export function instructionState(instructions: string | null | undefined): InstructionState {
  const clean = normalizeLeadInstructions(instructions);
  if (!clean) return { active: false, demandSide: false, terms: [] };
  const n = norm(clean);
  const terms = findTerms(n, DEMAND_SIDE_TERMS);
  const demandSide = terms.length > 0 || DEMAND_NEGATION_RE.test(n);
  return { active: true, demandSide, terms };
}

/**
 * Filtro guidato dalle istruzioni: quando il titolare chiede compratori, scarta
 * i risultati che sono chiaramente OFFERTA (catalogo corsi, academy, scuola,
 * pagina prezzi/iscrizione). Una richiesta esplicita nel titolo ("cerco…",
 * "vorrei…") resta sempre. Funziona senza LLM.
 */
export function instructionGate(
  item: { title: string; description?: string | null; url?: string | null },
  state: InstructionState,
): Classification {
  if (!state.demandSide) return { keep: true, reason: "istruzioni non restrittive" };
  const title = norm(item.title);
  const body = norm((item.description ?? "").slice(0, 1200));
  const text = `${title} ${body}`;
  const urlLower = (item.url ?? "").toLowerCase();

  const reqTitle = findTerms(title, [...REQUEST_TERMS, "voglio", "vogliono", "cercano", "qualcuno"]);
  if (reqTitle.length) return { keep: true, reason: "richiesta nel titolo" };

  const supplyText = findTerms(text, SUPPLY_SIDE_TERMS);
  const supplyUrl = SUPPLY_SIDE_URL_HINTS.filter((h) => urlLower.includes(h));
  if (!supplyText.length && !supplyUrl.length) return { keep: true, reason: "nessun segnale di vendita" };
  return { keep: false, reason: `vende corsi (${supplyText[0] ?? supplyUrl[0]})` };
}

// ---------------------------------------------------------------------------
// Rifinitura opzionale con LLM (solo se OPENAI_API_KEY/LLM_API_KEY è presente)
// ---------------------------------------------------------------------------

/**
 * Chiede al modello di confermare quali candidati sono RICHIESTE di acquisto.
 * Se la chiave non c'è, o su qualsiasi errore/timeout, ritorna null e valgono le
 * euristiche. Mai bloccante.
 */
export async function refineWithLlm(
  candidates: RawSubitoAd[],
  instructions?: string | null,
): Promise<boolean[] | null> {
  const key = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  if (!key || !candidates.length || candidates.length > 30) return null;
  if (process.env.STUDIO_LEADS_LLM === "0") return null;
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.LLM_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini";
  const payload = candidates.map((c, i) => ({
    i,
    titolo: c.title,
    testo: (c.description ?? "").slice(0, 400),
    categoria: c.category,
  }));
  const ownerCriteria = normalizeLeadInstructions(instructions);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Sei un classificatore di annunci. Per ogni annuncio decidi se è la RICHIESTA di un " +
              "privato che CERCA un corso/servizio di formazione (buyer) oppure un'OFFERTA di chi " +
              "vende corsi, kit o servizi (seller). Rispondi SOLO con JSON: " +
              '{"keep":[indici degli annunci buyer]}.' +
              (ownerCriteria
                ? `\nCriteri del titolare per scegliere le lead (seguili come regola): "${ownerCriteria}"`
                : ""),
          },
          { role: "user", content: JSON.stringify(payload) },
        ],
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content) as { keep?: unknown };
    if (!Array.isArray(parsed.keep)) return null;
    const keepSet = new Set(
      parsed.keep.filter((n): n is number => typeof n === "number" && Number.isInteger(n)),
    );
    return candidates.map((_, i) => keepSet.has(i));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Modello per la ricerca web: riscrittura lato-domanda, filtro buyer, risposta
// ---------------------------------------------------------------------------
// OPENAI_API_KEY è ora attiva in produzione. Il modello serve a: (1) riformulare
// una domanda/descrizione in 2-4 ricerche lato-domanda, (2) tenere solo i
// risultati buyer, (3) scrivere la risposta in italiano sui risultati tenuti.
// Tutto NON bloccante: chiave assente, errore o timeout → null e valgono le
// euristiche.

/** Timeout (ms) per la riscrittura della domanda in ricerche. */
export const LLM_REWRITE_TIMEOUT_MS = 7000;
/** Timeout (ms) per la classificazione buyer/seller dei risultati web. */
export const LLM_CLASSIFY_TIMEOUT_MS = 8000;
/** Timeout (ms) per la risposta in italiano. */
export const LLM_ANSWER_TIMEOUT_MS = 7000;

/** Messaggio mostrato quando il filtro non lascia nessuna richiesta. */
export const NO_DEMAND_ANSWER =
  "Nessuna richiesta trovata: i risultati erano tutti venditori di corsi (scuole, academy, cataloghi). Prova a riformulare la domanda o a ripetere la ricerca più tardi.";

interface LlmEnv {
  key: string;
  base: string;
  model: string;
}

function llmEnv(): LlmEnv | null {
  const key = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) return null;
  if (process.env.STUDIO_LEADS_LLM === "0") return null;
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.LLM_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini";
  return { key, base, model };
}

/**
 * Una chiamata chat/completions che ritorna un oggetto JSON, o null. Mai lancia.
 * `onFail` (opzionale) riceve il motivo del fallimento, per il log del chiamante.
 */
async function llmJsonObject(
  system: string,
  user: string,
  timeoutMs: number,
  onFail?: (reason: string) => void,
): Promise<Record<string, unknown> | null> {
  const fail = (reason: string): null => {
    onFail?.(reason);
    return null;
  };
  const cfg = llmEnv();
  if (!cfg) return fail("modello non configurato");
  try {
    const res = await fetch(`${cfg.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return fail(`HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return fail("risposta vuota");
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      return fail("JSON non valido");
    }
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : fail("JSON non oggetto");
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    return fail(
      name === "TimeoutError" || name === "AbortError"
        ? "timeout"
        : `errore chiamata${name ? ` (${name})` : ""}`,
    );
  }
}

/**
 * Riscrive una domanda/descrizione in 2-4 query brevi in italiano che trovano
 * pagine di RICHIESTA (chi cerca/consiglia un corso), includendo la località e le
 * istruzioni del titolare come criterio. Ritorna null se il modello non c'è o
 * non risponde in modo valido: in quel caso resta la domanda letterale.
 */
export async function rewriteDemandQueries(
  keyword: string,
  opts: { location?: string | null; instructions?: string | null } = {},
): Promise<string[] | null> {
  if (!llmEnv()) return null;
  const location = (opts.location ?? "").trim();
  const instr = normalizeLeadInstructions(opts.instructions);
  const system =
    "Prepara ricerche web per trovare DOMANDA (persone o aziende che CERCANO un corso o " +
    "servizio), non offerta (scuole, academy, enti di formazione, cataloghi). Trasforma la " +
    "richiesta in 2-4 query brevi in italiano (max 12 parole ciascuna) che troverebbero " +
    "pagine di RICHIESTA: post, forum, gruppi, annunci di chi cerca o chiede consigli " +
    '(es. "cerco corso extension ciglia Milano", "vorrei imparare extension ciglia Milano", ' +
    '"dove posso fare corso lash Milano", "consigli corso extension ciglia"). Evita parole da ' +
    "catalogo/offerta (catalogo, iscrizione, prezzi, academy, recensione scuola). " +
    'Rispondi SOLO con JSON: {"queries": ["...", "..."]}.';
  const user = JSON.stringify({
    richiesta: keyword,
    localita: location || null,
    criteri: instr || null,
  });
  const parsed = await llmJsonObject(system, user, LLM_REWRITE_TIMEOUT_MS);
  const raw = parsed?.queries;
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const q of raw) {
    if (typeof q !== "string") continue;
    let s = cleanAdText(q).replace(/\s+/g, " ").trim().slice(0, TAVILY_QUERY_MAX).trim();
    if (!s) continue;
    if (location && !norm(s).includes(norm(location))) {
      s = `${s} ${location}`.slice(0, TAVILY_QUERY_MAX).trim();
    }
    if (out.some((x) => x.toLowerCase() === s.toLowerCase())) continue;
    out.push(s);
    if (out.length >= 4) break;
  }
  return out.length >= 2 ? out : null;
}

/**
 * Chiede al modello di tenere, tra i risultati web, SOLO le richieste di privati
 * o aziende che cercano (buyer) secondo le istruzioni, scartando scuole, academy,
 * cataloghi e pagine prezzo. Ritorna un verdetto per risultato, o null (euristiche).
 */
export async function classifyWebResultsWithLlm(
  results: { title: string; url: string; content: string | null }[],
  instructions?: string | null,
): Promise<boolean[] | null> {
  if (!results.length || !llmEnv()) return null;
  const instr = normalizeLeadInstructions(instructions);
  const system =
    "Sei un classificatore di risultati web. Per ognuno decidi se è una RICHIESTA di un " +
    "privato o di un'azienda che CERCA un corso/servizio (buyer: annunci \"cerco...\", " +
    "\"vorrei...\", domande su forum, post di chi chiede consigli) oppure l'OFFERTA di chi " +
    "vende (seller: scuole, academy, enti di formazione, cataloghi di corsi, pagine " +
    "prezzo/iscrizione, recensioni di scuole). Tieni SOLO i buyer. " +
    'Rispondi SOLO con JSON: {"keep": [indici dei risultati buyer]}.' +
    (instr ? `\nCriteri del titolare (seguili come regola): "${instr}"` : "");
  const out: boolean[] = [];
  for (let off = 0; off < results.length; off += 20) {
    const chunk = results.slice(off, off + 20);
    const payload = chunk.map((r, i) => ({
      i,
      titolo: r.title,
      url: r.url,
      testo: (r.content ?? "").slice(0, 400),
    }));
    let keep: unknown[] | null = null;
    let reason = "";
    // Un retry singolo: al primo giro a freddo la chiamata può fallire
    // (timeout/errore/JSON non valido) e i risultati resterebbero tutti lead.
    for (let attempt = 1; attempt <= 2 && !keep; attempt++) {
      let failReason = "";
      const parsed = await llmJsonObject(
        system,
        JSON.stringify(payload),
        LLM_CLASSIFY_TIMEOUT_MS,
        (r) => {
          failReason = r;
        },
      );
      if (parsed && Array.isArray(parsed.keep)) {
        keep = parsed.keep;
        break;
      }
      reason = failReason || "JSON senza campo keep";
      if (attempt === 1) {
        console.warn(
          `[studio-leads] classifyWebResultsWithLlm: tentativo 1 fallito (${reason}), riprovo una volta`,
        );
      }
    }
    if (!keep) {
      console.warn(
        `[studio-leads] classifyWebResultsWithLlm: fallback alle euristiche (${reason})`,
      );
      return null;
    }
    const keepSet = new Set(
      keep.filter((n): n is number => typeof n === "number" && Number.isInteger(n)),
    );
    for (let i = 0; i < chunk.length; i++) out.push(keepSet.has(i));
  }
  return out;
}

/**
 * Scrive in italiano, sui soli risultati TENUTI, una risposta breve e utile per
 * il titolare (cosa cercano le persone/aziende trovate). Null se il modello non
 * c'è o fallisce.
 */
export async function buildWebAnswer(
  keyword: string,
  kept: { title: string; url: string; content: string | null }[],
  instructions?: string | null,
): Promise<string | null> {
  if (!kept.length || !llmEnv()) return null;
  const instr = normalizeLeadInstructions(instructions);
  const system =
    "Scrivi in italiano una risposta breve (max 90 parole) per il titolare di uno studio: " +
    "riassumi cosa CERCANO le persone/aziende trovate (le lead), citando solo i risultati " +
    "forniti. Non elencare scuole, academy o corsi in vendita. Se i risultati non contengono " +
    'richieste, dillo. Rispondi SOLO con JSON: {"answer": "..."}.' +
    (instr ? `\nCriteri del titolare: "${instr}"` : "");
  const payload = kept.slice(0, 10).map((r) => ({
    titolo: r.title,
    url: r.url,
    testo: (r.content ?? "").slice(0, 300),
  }));
  const parsed = await llmJsonObject(
    system,
    JSON.stringify({ domanda: keyword, risultati: payload }),
    LLM_ANSWER_TIMEOUT_MS,
  );
  const a = typeof parsed?.answer === "string" ? cleanAdText(parsed.answer).replace(/\s+/g, " ").trim() : "";
  return a ? a.slice(0, 1200) : null;
}

// ---------------------------------------------------------------------------
// Ricerca web (Tavily) — seconda fonte accanto a Subito.it
// ---------------------------------------------------------------------------

export const TAVILY_SEARCH_URL = "https://api.tavily.com/search";
/** Timeout per la singola query web. Le query girano in parallelo. */
export const TAVILY_TIMEOUT_MS = 8000;
/** Timeout della query con risposta diretta (include_answer + advanced). */
export const TAVILY_ANSWER_TIMEOUT_MS = 12000;
export const TAVILY_MAX_RESULTS = 10;

/** Lunghezza massima della query web (keyword + zona + istruzioni). */
export const TAVILY_QUERY_MAX = 200;

/**
 * Query = keyword + località (se impostata dal titolare) + istruzioni per la
 * ricerca (se scritte). Le istruzioni orientano la ricerca web verso ciò che il
 * titolare vuole trovare; il totale resta entro ~200 caratteri.
 */
export function tavilyQuery(
  keyword: string,
  location?: string | null,
  instructions?: string | null,
): string {
  const loc = (location ?? "").trim();
  const base = loc ? `${keyword} ${loc}` : keyword;
  const instr = normalizeLeadInstructions(instructions);
  if (!instr) return base.slice(0, TAVILY_QUERY_MAX).trim();
  const room = TAVILY_QUERY_MAX - base.length - 1;
  if (room < 20) return base.slice(0, TAVILY_QUERY_MAX).trim();
  return `${base} ${instr.slice(0, room)}`.trim();
}

// ---------------------------------------------------------------------------
// Espansione delle query + domanda/descrizione → risposta diretta (standard)
// ---------------------------------------------------------------------------
// Standard della ricerca lead: vale sempre, anche senza "Istruzioni per la
// ricerca". Vedi /home/team/shared/lead-search-query-expansion.md.

/** Parole vuote / di richiesta: non identificano l'argomento della ricerca. */
const QUERY_STOPWORDS = new Set([
  "di", "del", "dello", "della", "dei", "degli", "delle",
  "a", "al", "allo", "alla", "ai", "agli", "alle",
  "da", "dal", "dallo", "dalla", "dai", "dagli", "dalle",
  "in", "nel", "nello", "nella", "nei", "negli", "nelle",
  "con", "su", "sul", "sullo", "sulla", "sui", "sugli", "sulle",
  "per", "tra", "fra", "il", "lo", "la", "i", "gli", "le", "un", "uno", "una",
  "e", "o", "che", "chi", "cosa", "come", "dove", "quando", "quale", "qual",
  "cerco", "cercasi", "cercando", "cerca", "cercano", "ricerco", "vorrei", "voglio",
  "vorremmo", "qualcuno", "qualcosa", "mi", "ti", "si", "ci", "ne", "ma", "se",
  "non", "piu", "anche", "posso", "sapere", "sapete", "serve", "bisogno",
  "consigli", "consigliarmi", "consigliate", "sono", "essere", "avere", "trovare",
  "trovo", "conoscete", "esiste", "esistono", "dirmi", "quanto", "quanti",
]);

/** Termini troppo generici per valere da soli come query. */
const QUERY_TOO_GENERIC = new Set([
  "extension", "online", "professionale", "base", "avanzato", "avanzata", "corso", "corsi",
  "formazione", "master", "lezione", "lezioni", "attestato", "certificato", "certificazione",
]);

/** Termini utili della keyword: token ≥3 caratteri, senza parole vuote né la località. */
export function queryTerms(keyword: string, location?: string | null): string[] {
  const locTokens = new Set(
    norm(location ?? "")
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3),
  );
  const tokens = norm(keyword).split(/[^a-z0-9]+/).filter(Boolean);
  const out: string[] = [];
  for (const t of tokens) {
    if (t.length < 3) continue;
    if (QUERY_STOPWORDS.has(t)) continue;
    if (locTokens.has(t)) continue;
    if (out.includes(t)) continue;
    out.push(t);
  }
  return out;
}

/** Inizi di frase che rivelano una domanda ("chi cerca…", "dove posso…"). */
const QUESTION_STARTERS = [
  "chi", "cosa", "che cosa", "come", "dove", "quando", "quale", "qual e", "qual è",
  "cerco qualcuno", "qualcuno che", "qualcuno sa", "sapete", "conoscete", "consigli",
  "mi consigliate", "vorrei", "voglio", "esiste", "ci sono", "avete",
];

/**
 * true se il testo è una DOMANDA o una DESCRIZIONE (→ risposta diretta Tavily):
 * finisce con "?", comincia con chi/cosa/come/dove/quando/qual è/vorrei…, oppure
 * è una frase di più di ~4 parole che contiene un verbo di richiesta.
 */
export function isQuestionQuery(text: string): boolean {
  const raw = (text ?? "").trim();
  if (!raw) return false;
  const t = norm(raw);
  if (raw.endsWith("?")) return true;
  for (const q of QUESTION_STARTERS) {
    if (t === q || t.startsWith(`${q} `)) return true;
  }
  if (
    /\b(qualcuno che|qualcuno sa|dove posso|come posso|chi mi|dove trovo|chi conosce|vorrei (trovare|sapere|capire|iscrivermi))\b/.test(
      t,
    )
  ) {
    return true;
  }
  const words = t.split(/\s+/).filter((w) => /[a-z0-9]/.test(w));
  if (words.length > 4 && findTerms(t, REQUEST_TERMS).length > 0) return true;
  if (words.length > 6) return true;
  return false;
}

/**
 * Espansioni di una keyword: coppie di termini forti e termini singoli, da
 * provare ACCANTO alla frase intera. "corso extension ciglia" → ["extension
 * ciglia", "ciglia"]; "lash maker corso certificato" → ["lash maker",
 * "maker certificato", "lash"]. Un termine generico da solo ("corso",
 * "extension") non diventa mai una query.
 */
export function expandKeywordQueries(keyword: string, location?: string | null): string[] {
  const terms = queryTerms(keyword, location).filter((t) => !GENERIC_FORMATION_TERMS.includes(t));
  const out: string[] = [];
  const add = (q: string) => {
    const t = q.trim();
    if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  };
  if (terms.length >= 3) {
    for (let i = 0; i + 1 < terms.length && out.length < 3; i++) add(`${terms[i]} ${terms[i + 1]}`);
  } else if (terms.length === 2) {
    add(terms.join(" "));
  }
  for (const t of terms) {
    if (out.length >= 3) break;
    if (QUERY_TOO_GENERIC.has(t)) continue;
    add(t);
  }
  return out;
}

/** Quante query web al massimo per una singola keyword (frase + espansioni). */
export const TAVILY_MAX_QUERIES_PER_KEYWORD = 4;
/** Quante query web in totale per una ricerca. */
export const TAVILY_MAX_QUERIES = 8;

export interface TavilyQueryPlanItem {
  keyword: string;
  query: string;
  kind: "phrase" | "terms" | "question";
  includeAnswer: boolean;
  depth: "basic" | "advanced";
}

/**
 * Piano delle query web: per ogni keyword la frase intera più le espansioni,
 * oppure una sola query in linguaggio naturale (con risposta diretta) se la
 * keyword è una domanda/descrizione. Tetto complessivo TAVILY_MAX_QUERIES.
 */
export function planTavilyQueries(
  keywords: string[],
  opts: { location?: string | null; instructions?: string | null } = {},
): { queries: TavilyQueryPlanItem[]; capped: boolean } {
  const location = opts.location ?? null;
  const instructions = normalizeLeadInstructions(opts.instructions);
  const planned: TavilyQueryPlanItem[] = [];
  for (const keyword of keywords) {
    const per: TavilyQueryPlanItem[] = [];
    if (isQuestionQuery(keyword)) {
      const loc = (location ?? "").trim();
      const q = loc && !norm(keyword).includes(norm(loc)) ? `${keyword} ${loc}` : keyword;
      per.push({
        keyword,
        query: q.slice(0, TAVILY_QUERY_MAX).trim(),
        kind: "question",
        includeAnswer: true,
        depth: "advanced",
      });
    } else {
      per.push({
        keyword,
        query: tavilyQuery(keyword, location, instructions),
        kind: "phrase",
        includeAnswer: false,
        depth: "basic",
      });
      for (const term of expandKeywordQueries(keyword, location).slice(
        0,
        TAVILY_MAX_QUERIES_PER_KEYWORD - 1,
      )) {
        per.push({
          keyword,
          query: tavilyQuery(term, location, instructions),
          kind: "terms",
          includeAnswer: false,
          depth: "basic",
        });
      }
    }
    for (const q of per) {
      if (planned.length >= TAVILY_MAX_QUERIES) return { queries: planned, capped: true };
      planned.push(q);
    }
  }
  return { queries: planned, capped: false };
}

export interface RawTavilyResult {
  title: string;
  url: string;
  content: string | null;
}

/** Legge il payload di /search: [{ title, url, content }] → risultati puliti. */
export function parseTavilyResponse(data: unknown): RawTavilyResult[] {
  const results = (data as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const out: RawTavilyResult[] = [];
  for (const r of results) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const title = str(o.title);
    const url = str(o.url);
    if (!title || !url) continue;
    const content = str(o.content);
    out.push({
      title: cleanAdText(title).slice(0, 300),
      url,
      content: content ? cleanAdText(content).slice(0, 2000) : null,
    });
  }
  return out;
}

/** Risposta diretta restituita da Tavily (include_answer) → testo pulito. */
export function parseTavilyAnswer(data: unknown): string | undefined {
  const a = (data as { answer?: unknown } | null)?.answer;
  if (typeof a !== "string" || !a.trim()) return undefined;
  return cleanAdText(a).replace(/\s+/g, " ").trim().slice(0, 1200);
}

async function fetchTavilyQuery(
  item: TavilyQueryPlanItem,
): Promise<{ results: RawTavilyResult[]; answer?: string; error?: string }> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return { results: [], error: "TAVILY_API_KEY non impostata" };
  try {
    const res = await fetch(TAVILY_SEARCH_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        query: item.query,
        max_results: TAVILY_MAX_RESULTS,
        search_depth: item.depth,
        ...(item.includeAnswer ? { include_answer: true } : {}),
      }),
      signal: AbortSignal.timeout(item.includeAnswer ? TAVILY_ANSWER_TIMEOUT_MS : TAVILY_TIMEOUT_MS),
    });
    if (!res.ok) return { results: [], error: `HTTP ${res.status}` };
    const data = await res.json();
    return { results: parseTavilyResponse(data), answer: parseTavilyAnswer(data) };
  } catch (e) {
    return {
      results: [],
      error: e instanceof Error && e.name === "TimeoutError" ? "timeout" : "errore di rete",
    };
  }
}

export interface TavilyKeywordOutcome {
  keyword: string;
  query: string;
  /** "phrase" | "terms" | "question" */
  kind: string;
  results: number;
  kept: number;
  error?: string;
}

export interface TavilyAnswer {
  keyword: string;
  query: string;
  answer: string;
}

export interface TavilyOutcome {
  /** true se almeno una query ha ricevuto risposta dall'API. */
  used: boolean;
  /** Risultati web letti (tutte le query). */
  fetched: number;
  /** Risultati web tenuti dopo il gate di pertinenza e il dedup per URL. */
  kept: number;
  /** true se le istruzioni del titolare sono state usate (query e filtro). */
  instructionsApplied: boolean;
  /** Risultati web scartati dal filtro guidato dalle istruzioni. */
  instructionsDropped: number;
  /** Motivi degli scarti delle istruzioni (motivo → numero). */
  instructionsDropReasons: Record<string, number>;
  leads: DiscoveredLead[];
  perKeyword: TavilyKeywordOutcome[];
  /** Query web effettivamente eseguite e se il tetto le ha tagliate. */
  queriesRun: number;
  queriesCapped: boolean;
  /** Risposte dirette di Tavily (domande/descrizioni). */
  answers: TavilyAnswer[];
  /** Query lato-domanda prodotte dal modello (0 = domanda letterale). */
  rewrittenQueries: number;
  /** true se il modello ha classificato i risultati web. */
  llmUsed: boolean;
  /** Risultati web scartati dal modello perché vendono corsi. */
  llmDropped: number;
  error?: string;
}

/**
 * Interroga Tavily per ogni keyword (query in parallelo, così la ricerca non si
 * allunga) e mappa i risultati in lead: titolo, url, estratto, località.
 * Le keyword multi-parola vengono espanse (frase + termini/coppie); una domanda
 * o descrizione diventa una query in linguaggio naturale con risposta diretta.
 * Tiene i filtri di pertinenza esistenti (relevanceGate), applica il filtro
 * delle "Istruzioni per la ricerca" (instructionGate) e deduplica per URL.
 * Non lancia mai: se Tavily fallisce o manca la chiave ritorna zero lead, e la
 * ricerca Subito.it resta quella di prima.
 */
export async function searchTavilyLeads(
  keywords: string[],
  opts: { location?: string | null; instructions?: string | null } = {},
): Promise<TavilyOutcome> {
  const planned = keywords.slice(0, SUBITO_MAX_KEYWORDS);
  const location = opts.location ?? null;
  const instructions = normalizeLeadInstructions(opts.instructions);
  const instrState = instructionState(instructions);
  const emptyOutcome = {
    used: false,
    fetched: 0,
    kept: 0,
    instructionsApplied: instrState.active,
    instructionsDropped: 0,
    instructionsDropReasons: {} as Record<string, number>,
    leads: [] as DiscoveredLead[],
    perKeyword: [] as TavilyKeywordOutcome[],
    queriesRun: 0,
    queriesCapped: false,
    answers: [] as TavilyAnswer[],
    rewrittenQueries: 0,
    llmUsed: false,
    llmDropped: 0,
  };
  if (!planned.length) return emptyOutcome;
  const plan = planTavilyQueries(planned, { location, instructions });
  if (!plan.queries.length) return emptyOutcome;
  const llmOn = llmEnv() !== null;

  // 1) Domanda/descrizione → il modello la riscrive in 2-4 ricerche lato-domanda
  //    (chi cerca/consiglia), che sostituiscono la domanda letterale.
  const questionKeywords = planned.filter((k) => isQuestionQuery(k));
  const rewritten = new Map<string, TavilyQueryPlanItem[]>();
  if (llmOn && questionKeywords.length) {
    const results = await Promise.all(
      questionKeywords.map((k) => rewriteDemandQueries(k, { location, instructions })),
    );
    questionKeywords.forEach((k, i) => {
      const qs = results[i];
      if (!qs) return;
      rewritten.set(
        k,
        qs.slice(0, TAVILY_MAX_QUERIES_PER_KEYWORD).map((q) => ({
          keyword: k,
          query: q,
          kind: "question" as const,
          includeAnswer: false,
          depth: "basic" as const,
        })),
      );
    });
  }
  const queries: TavilyQueryPlanItem[] = [];
  let rewrittenQueries = 0;
  const replaced = new Set<string>();
  for (const item of plan.queries) {
    if (item.kind === "question" && !replaced.has(item.keyword)) {
      const rep = rewritten.get(item.keyword);
      if (rep) {
        replaced.add(item.keyword);
        for (const r of rep) {
          if (queries.length >= TAVILY_MAX_QUERIES) break;
          queries.push(r);
          rewrittenQueries += 1;
        }
        continue;
      }
    }
    if (queries.length >= TAVILY_MAX_QUERIES) continue;
    queries.push(item);
  }
  if (!queries.length) return emptyOutcome;

  const settled = await Promise.all(queries.map((q) => fetchTavilyQuery(q)));
  const seen = new Set<string>();
  const leads: DiscoveredLead[] = [];
  const perKeyword: TavilyKeywordOutcome[] = [];
  const tavilyAnswers: TavilyAnswer[] = [];
  const dropReasons: Record<string, number> = {};
  let droppedByInstructions = 0;
  let fetched = 0;
  let used = false;
  let firstError: string | undefined;

  // Risultati web superstiti delle euristiche, in attesa del filtro del modello.
  const pending: { item: TavilyQueryPlanItem; res: RawTavilyResult; outcome: TavilyKeywordOutcome }[] = [];
  const resultsByKeyword = new Map<string, number>();

  queries.forEach((item, i) => {
    const r = settled[i];
    const outcome: TavilyKeywordOutcome = {
      keyword: item.keyword,
      query: item.query,
      kind: item.kind,
      results: r.results.length,
      kept: 0,
    };
    if (r.error) {
      outcome.error = r.error;
      firstError = firstError ?? r.error;
    } else {
      used = true;
    }
    if (r.answer) tavilyAnswers.push({ keyword: item.keyword, query: item.query, answer: r.answer });
    resultsByKeyword.set(item.keyword, (resultsByKeyword.get(item.keyword) ?? 0) + r.results.length);
    for (const item2 of r.results) {
      fetched += 1;
      if (seen.has(item2.url)) continue;
      const rel = relevanceGate({ title: item2.title, description: item2.content }, item.keyword);
      if (!rel.keep) continue;
      const ig = instructionGate(
        { title: item2.title, description: item2.content, url: item2.url },
        instrState,
      );
      if (!ig.keep) {
        droppedByInstructions += 1;
        dropReasons[ig.reason] = (dropReasons[ig.reason] ?? 0) + 1;
        if (process.env.STUDIO_LEADS_DEBUG === "1") {
          console.log("lead instructions drop (web):", item2.url, "|", ig.reason, "|", item2.title.slice(0, 60));
        }
        continue;
      }
      seen.add(item2.url);
      pending.push({ item, res: item2, outcome });
    }
    perKeyword.push(outcome);
  });

  // 2) Classificazione buyer/seller con il modello su TUTTI i risultati web
  //    superstiti (quando la chiave c'è). Se fallisce valgono le euristiche.
  let llmUsed = false;
  let llmDropped = 0;
  let survivors = pending;
  if (llmOn && pending.length) {
    const verdicts = await classifyWebResultsWithLlm(
      pending.map((p) => ({ title: p.res.title, url: p.res.url, content: p.res.content })),
      instructions,
    );
    if (verdicts) {
      llmUsed = true;
      survivors = pending.filter((_, i) => verdicts[i] === true);
      llmDropped = pending.length - survivors.length;
      if (process.env.STUDIO_LEADS_DEBUG === "1" && llmDropped) {
        for (let i = 0; i < pending.length; i++) {
          if (verdicts[i] === true) continue;
          console.log("lead llm drop (web):", pending[i].res.url, "|", pending[i].res.title.slice(0, 60));
        }
      }
    }
  }
  for (const p of survivors) {
    leads.push({
      source: "tavily",
      source_url: p.res.url,
      title: p.res.title,
      description: p.res.content,
      // Tavily non restituisce la località: è quella usata nella query.
      location,
      price: null,
      matched_keyword: p.item.keyword,
    });
    p.outcome.kept += 1;
  }

  // 3) Risposta in italiano, costruita dal modello sui soli risultati TENUTI.
  //    Nessuna richiesta rimasta → lo si dice, invece di mostrare le scuole.
  const answers: TavilyAnswer[] = [];
  for (const kw of questionKeywords) {
    const keptForKw = leads.filter((l) => l.matched_keyword === kw);
    if (llmOn) {
      if (keptForKw.length) {
        const built = await buildWebAnswer(
          kw,
          keptForKw.map((l) => ({ title: l.title, url: l.source_url, content: l.description })),
          instructions,
        );
        answers.push({
          keyword: kw,
          query: kw,
          answer:
            built ??
            `Trovate ${keptForKw.length} richieste pertinenti: ${keptForKw
              .slice(0, 3)
              .map((l) => l.title)
              .join("; ")}.`,
        });
      } else if ((resultsByKeyword.get(kw) ?? 0) > 0) {
        answers.push({ keyword: kw, query: kw, answer: NO_DEMAND_ANSWER });
      } else {
        const t = tavilyAnswers.find((a) => a.keyword === kw);
        if (t) answers.push(t);
      }
    } else {
      const t = tavilyAnswers.find((a) => a.keyword === kw);
      if (t) answers.push(t);
    }
  }

  return {
    used,
    fetched,
    kept: leads.length,
    instructionsApplied: instrState.active,
    instructionsDropped: droppedByInstructions,
    instructionsDropReasons: dropReasons,
    leads,
    perKeyword,
    queriesRun: queries.length,
    queriesCapped: plan.capped,
    answers,
    rewrittenQueries,
    llmUsed,
    llmDropped,
    ...(used ? {} : { error: firstError }),
  };
}

// ---------------------------------------------------------------------------
// Ricerca orchestrata
// ---------------------------------------------------------------------------

export interface DiscoveredLead {
  source: LeadSource;
  source_url: string;
  title: string;
  description: string | null;
  location: string | null;
  price: string | null;
  matched_keyword: string;
}

export interface KeywordOutcome {
  keyword: string;
  url: string;
  status: number | null;
  parsed: number;
  kept: number;
  /** Termini singoli/coppie provati quando la frase non ha dato lead. */
  tried?: string[];
  error?: string;
}

export interface SearchOutcome {
  blocked: boolean;
  blockedReason: string | null;
  /** Annunci letti su Subito.it (tutte le keyword). */
  fetched: number;
  /** Annunci riconosciuti come RICHIESTA dopo le euristiche (prima dell'LLM). */
  requestsFound: number;
  /** Annunci scartati: offerte/vendite, annunci di lavoro, non-richieste, fuori tema. */
  filteredOut: number;
  leads: DiscoveredLead[];
  perKeyword: KeywordOutcome[];
  llmUsed: boolean;
  /** true se la ricerca è stata tagliata (budget di tempo o limite keyword). */
  partial: boolean;
  /** Keyword effettivamente cercate (<= SUBITO_MAX_KEYWORDS). */
  keywordsSearched: number;
  /** Durata parete della ricerca in ms. */
  elapsedMs: number;
  /** Ricerca web (Tavily): true se almeno una query ha risposto. */
  webUsed: boolean;
  /** Risultati web letti / tenuti dopo i filtri di pertinenza. */
  webFetched: number;
  webKept: number;
  /** Motivo se la ricerca web non ha dato risultati (chiave mancante, errore). */
  webError: string | null;
  /** "Istruzioni per la ricerca" del titolare applicate alla ricerca. */
  instructionsApplied: boolean;
  /** Risultati scartati perché vendono corsi (filtro delle istruzioni). */
  instructionsDropped: number;
  /** Motivi degli scarti (motivo → numero), per verifica. */
  instructionsDropReasons: Record<string, number>;
  /** Query web eseguite (frase + termini, o domanda) e se il tetto le ha tagliate. */
  webQueries: number;
  webQueriesCapped: boolean;
  /** Risposte dirette della ricerca web (domande/descrizioni). */
  webAnswers: string[];
  /** Query lato-domanda del modello (domanda riformulata) — 0 se letterale. */
  webRewrittenQueries: number;
  /** true se il modello ha filtrato i risultati web (buyer/seller). */
  webLlmUsed: boolean;
  /** Risultati web scartati dal modello perché vendono corsi. */
  webLlmDropped: number;
}

const BLOCK_MARKERS = ["access denied", "captcha", "are you a robot", "cf-challenge"];

// ---------------------------------------------------------------------------
// Limiti di ricerca
// ---------------------------------------------------------------------------
// Il 503 segnalato dall'owner NON era un blocco di Subito.it (quel caso risponde
// 200 con {blocked:true}): era la funzione serverless che andava in timeout,
// perché 10 keyword sequenziali × 15s di fetch = fino a ~150s. Ora: 5 keyword,
// 8s per richiesta e un budget parete complessivo di 20s.

/** Timeout per la singola richiesta a Subito.it. */
export const SUBITO_FETCH_TIMEOUT_MS = 8000;
/** Budget parete dell'intera ricerca: nessuna nuova keyword oltre questo tempo. */
export const SUBITO_SEARCH_BUDGET_MS = 20000;
/** Massimo numero di keyword eseguite in una ricerca. */
export const SUBITO_MAX_KEYWORDS = 5;

/**
 * Cerca su Subito.it una keyword alla volta, filtra con le euristiche (più
 * eventuale LLM) e ritorna le lead trovate. Non lancia: un errore di rete per
 * una keyword non ferma le altre. Rispetta un budget di tempo complessivo
 * (SUBITO_SEARCH_BUDGET_MS): taglia la ricerca e ritorna ciò che ha trovato.
 */
export async function searchSubitoLeads(
  keywords: string[],
  opts: { location?: string | null; useLlm?: boolean; instructions?: string | null } = {},
): Promise<SearchOutcome> {
  const perKeyword: KeywordOutcome[] = [];
  const seen = new Set<string>();
  const candidates: DiscoveredLead[] = [];
  let fetched = 0;
  let blocked = false;
  let blockedReason: string | null = null;
  const locFilter = opts.location ? norm(opts.location) : null;

  // "Istruzioni per la ricerca": filtro anti-venditore (funziona senza LLM).
  const instructions = normalizeLeadInstructions(opts.instructions);
  const instrState = instructionState(instructions);
  const dropReasons: Record<string, number> = {};
  let droppedByInstructions = 0;

  const planned = keywords.slice(0, SUBITO_MAX_KEYWORDS);
  const startedAt = Date.now();
  let partial = planned.length < keywords.length;

  // La ricerca web (Tavily) parte in parallelo al giro Subito.it: non allunga
  // la parete. Se fallisce o manca TAVILY_API_KEY ritorna zero lead.
  const webPromise = searchTavilyLeads(planned, {
    location: opts.location ?? null,
    instructions,
  });

  // Una query su Subito.it: fetch, parse, gate di pertinenza + istruzioni.
  const runSubitoQuery = async (
    query: string,
    matchedKeyword: string,
    timeoutMs: number,
    outcome: KeywordOutcome,
  ): Promise<number> => {
    let ads: RawSubitoAd[] | null = null;
    try {
      const res = await fetch(subitoSearchUrl(query), {
        headers: SUBITO_HEADERS,
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });
      outcome.status = res.status;
      const html = await res.text();
      if (!res.ok) {
        const low = html.toLowerCase();
        if (res.status === 403 || res.status === 429 || BLOCK_MARKERS.some((b) => low.includes(b))) {
          blocked = true;
          blockedReason = `Subito.it ha rifiutato la richiesta (HTTP ${res.status}). Usa l'import manuale.`;
        }
        outcome.error = `HTTP ${res.status}`;
      } else if (BLOCK_MARKERS.some((b) => html.toLowerCase().includes(b)) && html.length < 20000) {
        blocked = true;
        blockedReason = "Subito.it ha risposto con una pagina di blocco anti-bot. Usa l'import manuale.";
        outcome.error = "blocked";
      } else {
        ads = parseSubitoHtml(html);
        if (ads === null) outcome.error = "formato pagina non riconosciuto";
      }
    } catch (e) {
      outcome.error = e instanceof Error && e.name === "TimeoutError" ? "timeout" : "errore di rete";
    }
    if (!ads) return 0;
    outcome.parsed += ads.length;
    fetched += ads.length;
    let kept = 0;
    for (const ad of ads) {
      if (seen.has(ad.url)) continue;
      if (locFilter && !norm(ad.location ?? "").includes(locFilter)) continue;
      const cls = classifySubitoAd(ad, matchedKeyword);
      if (cls.keep && process.env.STUDIO_LEADS_DEBUG === "1") {
        console.log("lead keep:", ad.url, "|", cls.reason, "|", ad.title.slice(0, 60));
      }
      if (!cls.keep) continue;
      const ig = instructionGate({ title: ad.title, description: ad.description, url: ad.url }, instrState);
      if (!ig.keep) {
        droppedByInstructions += 1;
        dropReasons[ig.reason] = (dropReasons[ig.reason] ?? 0) + 1;
        if (process.env.STUDIO_LEADS_DEBUG === "1") {
          console.log("lead instructions drop (subito):", ad.url, "|", ig.reason, "|", ad.title.slice(0, 60));
        }
        continue;
      }
      seen.add(ad.url);
      candidates.push({
        source: "subito",
        source_url: ad.url,
        title: ad.title,
        description: ad.description,
        location: ad.location,
        price: ad.price,
        matched_keyword: matchedKeyword,
      });
      outcome.kept += 1;
      kept += 1;
    }
    return kept;
  };

  for (const keyword of planned) {
    // Il timeout di questa keyword non può sforare il budget complessivo.
    const remaining = SUBITO_SEARCH_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 1000) {
      partial = true;
      break;
    }
    const outcome: KeywordOutcome = {
      keyword,
      url: subitoSearchUrl(keyword),
      status: null,
      parsed: 0,
      kept: 0,
    };
    await runSubitoQuery(keyword, keyword, Math.min(SUBITO_FETCH_TIMEOUT_MS, remaining), outcome);
    // Espansione (standard): se la frase non ha dato lead, si provano i termini
    // singoli / le coppie della keyword, dentro lo stesso budget di tempo.
    if (outcome.kept === 0 && !blocked) {
      for (const term of expandKeywordQueries(keyword, opts.location ?? null).slice(0, 2)) {
        const left = SUBITO_SEARCH_BUDGET_MS - (Date.now() - startedAt);
        if (left < 1500) {
          partial = true;
          break;
        }
        outcome.tried = [...(outcome.tried ?? []), term];
        const got = await runSubitoQuery(term, keyword, Math.min(SUBITO_FETCH_TIMEOUT_MS, left), outcome);
        if (got > 0) break;
      }
    }
    perKeyword.push(outcome);
  }

  // Risultati web: stessa lista di lead, dedup per URL contro Subito.
  const web = await webPromise;
  fetched += web.fetched;
  droppedByInstructions += web.instructionsDropped;
  for (const [reason, n] of Object.entries(web.instructionsDropReasons)) {
    dropReasons[reason] = (dropReasons[reason] ?? 0) + n;
  }
  for (const l of web.leads) {
    if (seen.has(l.source_url)) continue;
    seen.add(l.source_url);
    candidates.push(l);
  }

  if (instrState.active) {
    // Riga di log per verificare l'effetto delle istruzioni nei log del server.
    console.log(
      `lead instructions: filtro=${instrState.demandSide ? "attivo" : "solo query"} scartati=${droppedByInstructions}` +
        (Object.keys(dropReasons).length ? ` motivi=${JSON.stringify(dropReasons)}` : ""),
    );
  }

  let leads = candidates;
  let llmUsed = false;
  // LLM opt-in (default OFF): le euristiche sono la fonte di verità, il modello
  // è solo un extra quando esplicitamente richiesto e configurato.
  if (opts.useLlm === true && candidates.length) {
    const verdicts = await refineWithLlm(
      candidates.map((c) => ({
        title: c.title,
        description: c.description,
        location: c.location,
        price: c.price,
        url: c.source_url,
        category: null,
        date: null,
      })),
      instructions,
    );
    if (verdicts) {
      llmUsed = true;
      leads = candidates.filter((_, i) => verdicts[i] === true);
    }
  }

  return {
    blocked,
    blockedReason,
    fetched,
    requestsFound: candidates.length,
    filteredOut: Math.max(0, fetched - leads.length),
    leads,
    perKeyword,
    llmUsed,
    partial,
    keywordsSearched: perKeyword.length,
    elapsedMs: Date.now() - startedAt,
    webUsed: web.used,
    webFetched: web.fetched,
    webKept: web.kept,
    webError: web.used ? null : (web.error ?? null),
    instructionsApplied: instrState.active,
    instructionsDropped: droppedByInstructions,
    instructionsDropReasons: dropReasons,
    // Espansione query + risposta diretta della ricerca web.
    webQueries: web.queriesRun,
    webQueriesCapped: web.queriesCapped,
    webAnswers: web.answers.map((a) => a.answer),
    webRewrittenQueries: web.rewrittenQueries,
    webLlmUsed: web.llmUsed,
    webLlmDropped: web.llmDropped,
  };
}
