// Studio — "Connetti con Meta": OAuth Facebook per collegare in un click la
// Pagina Facebook + l'account Instagram business del titolare.
// Server-only: usato da /api/studio/meta/connect e /api/studio/meta/callback.
//
// Config da env: META_APP_ID e META_APP_SECRET (secret della business).
// Opzionale: META_REDIRECT_URI per forzare il redirect_uri (di default l'origine
// da cui il titolare ha avviato il flusso + /api/studio/meta/callback).
//
// Lo storage è lo stesso del salvataggio manuale: studio_settings key
// "social_connections" (riga per-account), con merge dei campi già presenti
// (waba_id, phone_number_id, username…) così nulla di quanto inserito a mano
// viene perso.
import { randomBytes } from "node:crypto";
import { sql } from "~/db";

export const META_GRAPH = "https://graph.facebook.com/v21.0";
// Scopi validi per Facebook Login. "instagram_manage_messages" NON è
// richiedibile finché l'app non ha il prodotto Instagram con la funzionalità
// di messaggistica approvata: Meta risponde "Invalid Scopes" e blocca il
// dialog. Va aggiunto qui quando la revisione Meta lo abilita.
export const META_SCOPES = [
  "pages_show_list",
  "pages_manage_metadata",
  "pages_read_engagement",
  "instagram_basic",
  "business_management",
];

export interface MetaConfig {
  appId: string;
  appSecret: string;
}

export function metaConfig(): MetaConfig | null {
  const appId = (process.env.META_APP_ID ?? "").trim();
  const appSecret = (process.env.META_APP_SECRET ?? "").trim();
  if (!appId || !appSecret) return null;
  return { appId, appSecret };
}

export const META_CONFIG_MISSING_MESSAGE =
  "Connessione con Meta non ancora attiva: manca la configurazione dell'app Meta " +
  "(META_APP_ID / META_APP_SECRET). Nel frattempo puoi inserire le credenziali a mano " +
  "nelle card qui sotto oppure usare \u201cTi connettiamo noi\u201d.";

const STATE_TTL_MINUTES = 10;

export const META_CANONICAL_ORIGIN = "https://site-phi-six-14.vercel.app";

/**
 * Redirect URI del callback: env META_REDIRECT_URI se impostata, altrimenti il
 * canonical del sito. NON si usa l'origine della richiesta: dietro il proxy
 * l'URL interno del server non è raggiungibile da Facebook, e il redirect_uri
 * deve combaciare con quello registrato nell'app Meta.
 */
export function redirectUriFor(): string {
  const fromEnv = (process.env.META_REDIRECT_URI ?? "").trim();
  if (fromEnv) return fromEnv;
  return `${META_CANONICAL_ORIGIN}/api/studio/meta/callback`;
}

/** Crea uno state monouso legato all'account (validità 10 minuti). */
export async function createMetaState(accountId: string, redirectUri: string): Promise<string> {
  const state = randomBytes(24).toString("hex");
  // Pulizia opportunistica degli state scaduti.
  try {
    await sql`DELETE FROM studio_meta_oauth_states WHERE expires_at <= now()`;
  } catch {
    // best effort
  }
  await sql`
    INSERT INTO studio_meta_oauth_states (state, studio_account_id, redirect_uri, expires_at)
    VALUES (${state}, ${accountId}, ${redirectUri}, now() + (${STATE_TTL_MINUTES} || ' minutes')::interval)
  `;
  return state;
}

/** Consuma lo state (monouso): ritorna account + redirect_uri, o null se invalido/scaduto. */
export async function consumeMetaState(
  state: string,
): Promise<{ accountId: string; redirectUri: string } | null> {
  if (!state) return null;
  try {
    const rows = (await sql`
      DELETE FROM studio_meta_oauth_states
      WHERE state = ${state} AND expires_at > now()
      RETURNING studio_account_id, redirect_uri
    `) as unknown as { studio_account_id: string; redirect_uri: string }[];
    const r = rows[0];
    if (!r) return null;
    return { accountId: r.studio_account_id, redirectUri: r.redirect_uri };
  } catch {
    return null;
  }
}

export function buildAuthUrl(cfg: MetaConfig, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: cfg.appId,
    redirect_uri: redirectUri,
    state,
    response_type: "code",
    scope: META_SCOPES.join(","),
  });
  return `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`;
}

async function graphJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || data.error) {
    const errObj = (data.error ?? {}) as { message?: string; code?: number };
    throw new Error(errObj.message ? `Meta: ${errObj.message}` : `Meta ha risposto ${res.status}`);
  }
  return data;
}

/** Scambia il code con un user access token (poi prova a renderlo long-lived). */
export async function exchangeCodeForToken(
  cfg: MetaConfig,
  redirectUri: string,
  code: string,
): Promise<string> {
  const p = new URLSearchParams({
    client_id: cfg.appId,
    client_secret: cfg.appSecret,
    redirect_uri: redirectUri,
    code,
  });
  const short = await graphJson(`${META_GRAPH}/oauth/access_token?${p.toString()}`);
  const shortToken = String(short.access_token ?? "");
  if (!shortToken) throw new Error("Meta non ha restituito un token di accesso");
  // Long-lived user token (60 giorni): i page token derivati non scadono.
  try {
    const lp = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: cfg.appId,
      client_secret: cfg.appSecret,
      fb_exchange_token: shortToken,
    });
    const long = await graphJson(`${META_GRAPH}/oauth/access_token?${lp.toString()}`);
    const longToken = String(long.access_token ?? "");
    if (longToken) return longToken;
  } catch {
    // fallback: si prosegue col token a breve scadenza
  }
  return shortToken;
}

export interface MetaPage {
  id: string;
  name: string;
  access_token: string;
  instagram_business_account?: { id: string; username?: string };
  connected_instagram_account?: { id: string; username?: string };
}

/** Elenca le Pagine dell'utente (con page access token e account Instagram collegato). */
export async function listPages(userToken: string): Promise<MetaPage[]> {
  const fields =
    "id,name,access_token,instagram_business_account{id,username},connected_instagram_account{id,username}";
  const out: MetaPage[] = [];
  let url: string | null =
    `${META_GRAPH}/me/accounts?${new URLSearchParams({
      fields,
      limit: "100",
      access_token: userToken,
    }).toString()}`;
  for (let i = 0; i < 5 && url; i++) {
    const data = await graphJson(url);
    const items = (data.data ?? []) as MetaPage[];
    out.push(...items);
    const paging = (data.paging ?? {}) as { next?: string };
    url = paging.next ?? null;
  }
  return out;
}

/** Sceglie la Pagina da collegare: preferisce quella con account Instagram business. */
export function pickPage(pages: MetaPage[]): MetaPage | null {
  if (pages.length === 0) return null;
  const withIg = pages.find((p) => p.instagram_business_account?.id || p.connected_instagram_account?.id);
  return withIg ?? pages[0];
}

export interface MetaWhatsAppInfo {
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  verifiedName: string;
}

/**
 * Nome della Pagina Facebook (best effort). Di norma arriva già da
 * me/accounts; questo è il fallback con il page token.
 */
export async function fetchPageName(pageId: string, pageToken: string): Promise<string> {
  if (!pageId || !pageToken) return "";
  try {
    const data = await graphJson(
      `${META_GRAPH}/${pageId}?${new URLSearchParams({ fields: "id,name", access_token: pageToken }).toString()}`,
    );
    return typeof data.name === "string" ? data.name : "";
  } catch {
    return "";
  }
}

/**
 * Account WhatsApp Business collegato alla Pagina + primo numero (best effort).
 * Con gli scope attuali (pages_show_list, business_management, instagram_basic,
 * pages_read_engagement, pages_manage_metadata) Meta NEGA l'accesso al WABA
 * (#100 nonexisting field / #200 permission): in quel caso ritorna null senza
 * errori, così il collegamento Meta resta valido e i campi restano manuali.
 * Diventerà popolato quando l'app avrà whatsapp_business_management approvato.
 */
export async function fetchWhatsAppInfo(
  pageId: string,
  pageToken: string,
): Promise<MetaWhatsAppInfo | null> {
  if (!pageId || !pageToken) return null;
  try {
    const fields =
      "whatsapp_business_account{id,name,phone_numbers{id,display_phone_number,verified_name}}";
    const data = await graphJson(
      `${META_GRAPH}/${pageId}?${new URLSearchParams({ fields, access_token: pageToken }).toString()}`,
    );
    const waba = (data.whatsapp_business_account ?? null) as {
      id?: string;
      name?: string;
      phone_numbers?: { data?: { id?: string; display_phone_number?: string; verified_name?: string }[] };
    } | null;
    if (!waba || !waba.id) return null;
    const phone = waba.phone_numbers?.data?.[0];
    return {
      wabaId: String(waba.id),
      phoneNumberId: phone?.id ? String(phone.id) : "",
      displayPhoneNumber: phone?.display_phone_number ? String(phone.display_phone_number) : "",
      verifiedName: phone?.verified_name ? String(phone.verified_name) : String(waba.name ?? ""),
    };
  } catch {
    // WhatsApp non concesso (o nessun WABA collegato): si degrada senza errori.
    return null;
  }
}

export interface MetaConnectionInput {
  pageId: string;
  pageName: string;
  igId: string;
  igUsername: string;
  pageAccessToken: string;
  appId: string;
  appSecret: string;
  whatsapp?: MetaWhatsAppInfo | null;
}

/**
 * Salva la connessione Meta nello stesso storage del salvataggio manuale
 * (studio_settings / social_connections, riga dell'account), facendo merge con
 * i valori già presenti: waba_id, phone_number_id e username manuali restano.
 */
export async function saveMetaConnection(
  accountId: string,
  input: MetaConnectionInput,
): Promise<void> {
  // Base: riga dell'account se esiste, altrimenti la riga storica globale.
  const own = (await sql`
    SELECT value FROM studio_settings
    WHERE key = 'social_connections' AND studio_account_id = ${accountId}
  `) as unknown as { value: unknown }[];
  let base: Record<string, any> = {};
  if (own[0] && own[0].value && typeof own[0].value === "object") {
    base = own[0].value as Record<string, any>;
  } else {
    const global = (await sql`
      SELECT value FROM studio_settings
      WHERE key = 'social_connections' AND studio_account_id IS NULL
    `) as unknown as { value: unknown }[];
    if (global[0] && global[0].value && typeof global[0].value === "object") {
      base = global[0].value as Record<string, any>;
    }
  }
  const wa = (base.whatsapp ?? {}) as Record<string, unknown>;
  const ig = (base.instagram ?? {}) as Record<string, unknown>;
  const metaWa = input.whatsapp ?? null;
  const prevStr = (o: Record<string, unknown>, k: string) =>
    typeof o[k] === "string" ? (o[k] as string) : "";

  const value = {
    whatsapp: {
      // Campi WhatsApp: usa ciò che Meta concede, altrimenti conserva i valori
      // già presenti (manuali o da un collegamento precedente).
      waba_id: metaWa?.wabaId || prevStr(wa, "waba_id"),
      phone_number_id: metaWa?.phoneNumberId || prevStr(wa, "phone_number_id"),
      display_phone_number: metaWa?.displayPhoneNumber || prevStr(wa, "display_phone_number"),
      verified_name: metaWa?.verifiedName || prevStr(wa, "verified_name"),
      access_token: input.pageAccessToken,
      app_id: input.appId,
      app_secret: input.appSecret,
      page_id: input.pageId,
      page_name: input.pageName || prevStr(wa, "page_name"),
      source: "meta_oauth",
    },
    instagram: {
      username:
        input.igUsername || (typeof ig.username === "string" ? ig.username : ""),
      user_id: input.igId || (typeof ig.user_id === "string" ? ig.user_id : ""),
      access_token: input.pageAccessToken,
      app_id: input.appId,
      app_secret: input.appSecret,
      page_id: input.pageId,
      page_name: input.pageName || prevStr(ig, "page_name"),
      source: "meta_oauth",
    },
  };
  const json = JSON.stringify(value);

  const upd = await sql`
    UPDATE studio_settings SET value = ${json}
    WHERE key = 'social_connections' AND studio_account_id = ${accountId}
    RETURNING key
  `;
  if (!upd[0]) {
    await sql`
      INSERT INTO studio_settings (key, value, studio_account_id)
      VALUES ('social_connections', ${json}, ${accountId})
    `;
  }
}
