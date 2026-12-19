import { createFileRoute } from "@tanstack/react-router";
import {
  META_CONFIG_MISSING_MESSAGE,
  consumeMetaState,
  exchangeCodeForToken,
  fetchPageName,
  fetchWhatsAppInfo,
  listPages,
  metaConfig,
  pickPage,
  saveMetaConnection,
} from "~/lib/studio-meta";

// GET /api/studio/meta/callback — ritorno dal dialog OAuth di Facebook.
// Non ha l'header Authorization (è una navigazione del browser): l'account si
// ricava dallo state monouso creato da /api/studio/meta/connect. Scambia il
// code, elenca le Pagine dell'utente con l'account Instagram business
// collegato e salva page id + IG id + page access token nello storage del
// salvataggio manuale (studio_settings / social_connections). Poi riporta il
// titolare nella tab Connessioni con l'esito (?meta=connected | ?meta=error).
function backToStudio(redirectUri: string, params: Record<string, string>): Response {
  let origin = "https://site-phi-six-14.vercel.app";
  try {
    origin = new URL(redirectUri).origin;
  } catch {
    // resta il canonical
  }
  const q = new URLSearchParams({ tab: "connections", ...params });
  return new Response(null, {
    status: 302,
    headers: { location: `${origin}/studio?${q.toString()}`, "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/studio/meta/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const state = (url.searchParams.get("state") ?? "").trim();
        const code = (url.searchParams.get("code") ?? "").trim();
        const oauthError = (url.searchParams.get("error") ?? "").trim();
        const oauthErrorDesc = (url.searchParams.get("error_description") ?? "").trim();

        // Lo state identifica account e redirect_uri (ed è monouso).
        const st = await consumeMetaState(state);
        if (!st) {
          return backToStudio("https://site-phi-six-14.vercel.app", {
            meta: "error",
            reason: "Sessione di connessione scaduta o non valida. Riprova a cliccare \u201cConnetti con Meta\u201d.",
          });
        }
        const { accountId, redirectUri } = st;

        if (oauthError) {
          return backToStudio(redirectUri, {
            meta: "error",
            reason:
              oauthError === "access_denied"
                ? "Accesso a Meta annullato. Puoi riprovare quando vuoi."
                : `Meta ha rifiutato l'accesso: ${oauthErrorDesc || oauthError}`,
          });
        }
        if (!code) {
          return backToStudio(redirectUri, {
            meta: "error",
            reason: "Meta non ha restituito il codice di autorizzazione. Riprova.",
          });
        }

        const cfg = metaConfig();
        if (!cfg) {
          return backToStudio(redirectUri, { meta: "error", reason: META_CONFIG_MISSING_MESSAGE });
        }

        try {
          const userToken = await exchangeCodeForToken(cfg, redirectUri, code);
          const pages = await listPages(userToken);
          const page = pickPage(pages);
          if (!page) {
            return backToStudio(redirectUri, {
              meta: "error",
              reason:
                "Nessuna Pagina Facebook trovata su questo account. Serve una Pagina collegata al profilo Instagram (o puoi usare \u201cTi connettiamo noi\u201d).",
            });
          }
          const ig =
            page.instagram_business_account?.id
              ? page.instagram_business_account
              : page.connected_instagram_account;
          if (!page.access_token) {
            return backToStudio(redirectUri, {
              meta: "error",
              reason:
                "Meta non ha fornito il token della Pagina. Verifica di essere amministratore della Pagina e riprova.",
            });
          }
          // Nome Pagina: di norma già in page.name; fallback con il page token.
          const pageName = page.name || (await fetchPageName(page.id, page.access_token));
          // Account WhatsApp Business + numero: best effort, null se Meta non
          // concede l'accesso (scope attuali) — il collegamento resta valido.
          const whatsapp = await fetchWhatsAppInfo(page.id, page.access_token);
          await saveMetaConnection(accountId, {
            pageId: page.id,
            pageName,
            igId: ig?.id ?? "",
            igUsername: ig?.username ?? "",
            pageAccessToken: page.access_token,
            appId: cfg.appId,
            appSecret: cfg.appSecret,
            whatsapp,
          });
          return backToStudio(redirectUri, {
            meta: "connected",
            page: pageName,
          });
        } catch (e) {
          console.error("studio meta callback error", e);
          const msg = e instanceof Error ? e.message : "";
          return backToStudio(redirectUri, {
            meta: "error",
            reason: `Connessione con Meta non riuscita${msg ? `: ${msg}` : ""}. Riprova o inserisci le credenziali a mano.`,
          });
        }
      },
    },
  },
});
