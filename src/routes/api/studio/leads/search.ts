import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import {
  getLeadGenSettings,
  normalizeLeadInstructions,
  requireStudioAccount,
  saveLeadGenSettings,
  searchSubitoLeads,
  subitoSearchUrl,
  SUBITO_MAX_KEYWORDS,
  type DiscoveredLead,
} from "~/lib/studio-leads";
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

/**
 * POST /api/studio/leads/search
 * Body (tutti opzionali): { keywords?: string[], location?: string|null,
 *   instructions?: string|null, useLlm?: boolean }
 * Senza `keywords` usa i criteri salvati. Se `keywords`/`location`/`instructions`
 * sono passati, vengono anche salvati nei criteri dello studio.
 *
 * Esegue la ricerca su Subito.it, filtra acquirenti/venditori e salva le lead
 * nuove (dedup per source_url). Non lancia su blocco anti-bot: ritorna
 * { blocked: true, blockedReason } e il titolare usa l'import manuale.
 */
export const Route = createFileRoute("/api/studio/leads/search")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          let b: Record<string, unknown> = {};
          try {
            b = (await request.json()) as Record<string, unknown>;
          } catch {
            b = {};
          }
          const saved = await getLeadGenSettings(account.id);
          const keywordsInput =
            Array.isArray(b.keywords) && b.keywords.length
              ? (b.keywords as unknown[]).filter((k): k is string => typeof k === "string")
              : saved.keywords;
          const location =
            typeof b.location === "string"
              ? b.location.trim() || null
              : b.location === null
                ? null
                : saved.location;
          // Le istruzioni si salvano insieme ai criteri; se il body non le porta
          // restano quelle già salvate.
          const instructions =
            "instructions" in b ? normalizeLeadInstructions(b.instructions) : saved.instructions;
          if (Array.isArray(b.keywords) || "location" in b || "instructions" in b) {
            await saveLeadGenSettings(account.id, { keywords: keywordsInput, location, instructions });
          }
          const keywords = keywordsInput
            .map((k) => k.trim())
            .filter(Boolean)
            .slice(0, SUBITO_MAX_KEYWORDS);
          if (!keywords.length) return err("Aggiungi almeno una parola chiave di ricerca.");

          // Le euristiche sono la fonte di verità; il filtro LLM si attiva solo
          // con `useLlm: true` esplicito (e con la chiave configurata).
          const outcome = await searchSubitoLeads(keywords, {
            location,
            useLlm: b.useLlm === true,
            instructions,
          });

          const created: Record<string, unknown>[] = [];
          const leads = outcome.leads as DiscoveredLead[];
          // Un solo statement per tutte le lead (jsonb_to_recordset): prima era
          // un INSERT per lead, cioè N round-trip verso Neon dentro la stessa
          // funzione serverless che andava in timeout (il 503 dell'owner).
          if (leads.length) {
            const payload = JSON.stringify(
              leads.map((l) => ({
                source: l.source,
                source_url: l.source_url,
                title: l.title,
                description: l.description,
                location: l.location,
                price: l.price,
                matched_keyword: l.matched_keyword,
              })),
            );
            const rows = (await sql`
              INSERT INTO studio_leads
                (studio_account_id, source, source_url, title, description, location, price, matched_keyword)
              SELECT ${account.id}::uuid, x.source, x.source_url, x.title, x.description,
                     x.location, x.price, x.matched_keyword
              FROM jsonb_to_recordset(${payload}::jsonb) AS x(
                source text, source_url text, title text, description text,
                location text, price text, matched_keyword text
              )
              ON CONFLICT DO NOTHING
              RETURNING id, source, source_url, title, description, location, price,
                        contact_info, status, matched_keyword, created_at, updated_at
            `) as Record<string, unknown>[];
            for (const r of rows) created.push(r);
          }
          const duplicates = leads.length - created.length;

          return Response.json({
            blocked: outcome.blocked,
            blockedReason: outcome.blockedReason,
            llmUsed: outcome.llmUsed,
            fetched: outcome.fetched,
            requestsFound: outcome.requestsFound,
            filteredOut: outcome.filteredOut,
            created: created.length,
            duplicates,
            leads: created,
            perKeyword: outcome.perKeyword,
            // Campi aggiunti (il contratto esistente resta invariato).
            partial: outcome.partial,
            keywordsSearched: outcome.keywordsSearched,
            elapsedMs: outcome.elapsedMs,
            // Ricerca web (Tavily) accanto a Subito.it.
            webUsed: outcome.webUsed,
            webFetched: outcome.webFetched,
            webKept: outcome.webKept,
            webError: outcome.webError,
            // Espansione delle query (frase + termini) e risposta diretta.
            webQueries: outcome.webQueries,
            webQueriesCapped: outcome.webQueriesCapped,
            webAnswers: outcome.webAnswers,
            // Modello: domanda riformulata + filtro buyer sui risultati web.
            webRewrittenQueries: outcome.webRewrittenQueries,
            webLlmUsed: outcome.webLlmUsed,
            webLlmDropped: outcome.webLlmDropped,
            // "Istruzioni per la ricerca": applicate e quanti risultati scartati.
            instructionsApplied: outcome.instructionsApplied,
            instructionsDropped: outcome.instructionsDropped,
            instructionsDropReasons: outcome.instructionsDropReasons,
            searchUrls: keywords
              .slice(0, SUBITO_MAX_KEYWORDS)
              .map((k) => ({ keyword: k, url: subitoSearchUrl(k) })),
          });
        } catch (e) {
          console.error("studio leads search error", e);
          return err("Ricerca non riuscita. Riprova o usa l'import manuale.", 500);
        }
      },
    },
  },
});
