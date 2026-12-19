import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { planKeyFor, sessionAccount } from "~/lib/studio-accounts";

// Link Stripe per l'upgrade "Rimuovi la pubblicità" (piano no_ads).
// Valorizzato dalla lead/owner quando crea il payment link reale su Stripe;
// finché resta vuoto il bottone upgrade mostra "Prossimamente".
export const STUDIO_NO_ADS_LINK = "https://buy.stripe.com/aFa9AV75Q42X0gt9Dt7N60o";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET /api/studio/upgrade — { link } se configurato, altrimenti { link: null }.
// POST /api/studio/upgrade — verifica idempotente dell'upgrade: body
// { session_id?, payment_link? }. Se la sessione Checkout risulta pagata (o il
// link corrisponde al piano no_ads), marca studio_settings `plan:<account_id>`
// = "no_ads" (PK (key) intatta, nessun cambio schema). Richiede sessione
// account (la chiave admin non è collegata a un account: 403).
// Senza STRIPE_SECRET_KEY configurata la verifica remota è impossibile:
// in quel caso l'endpoint risponde 501 ("Prossimamente") e NON cambia mai
// il piano da solo.
export const Route = createFileRoute("/api/studio/upgrade")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account && !studioAuth(request)) {
          return err("Unauthorized", 401);
        }
        return Response.json({ link: STUDIO_NO_ADS_LINK || null });
      },
      POST: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) {
          if (studioAuth(request)) {
            return err(
              "L'upgrade richiede l'accesso con email e password del titolare (la chiave admin non è collegata a un account).",
              403,
            );
          }
          return err("Unauthorized", 401);
        }
        if (!process.env.STRIPE_SECRET_KEY || !STUDIO_NO_ADS_LINK) {
          return Response.json(
            {
              error:
                "Upgrade non ancora disponibile: il pagamento per rimuovere la pubblicità sarà attivo a breve.",
              link: null,
            },
            { status: 501 },
          );
        }
        let body: { session_id?: string; payment_link?: string } = {};
        try {
          body = (await request.json()) as { session_id?: string; payment_link?: string };
        } catch {
          /* body vuoto -> verifica mancante */
        }
        const sessionId = String(body.session_id ?? "").trim();
        const link = String(body.payment_link ?? "").trim();
        if (!sessionId && link !== STUDIO_NO_ADS_LINK) {
          return err("Verifica mancante: invia { session_id } di Stripe dopo il pagamento.");
        }
        // Verifica remota: la sessione Checkout deve essere pagata e puntare
        // al payment link del piano no_ads. Idempotente: rieseguire non duplica.
        try {
          const key = process.env.STRIPE_SECRET_KEY as string;
          const auth = `Basic ${Buffer.from(`${key}:`).toString("base64")}`;
          if (sessionId) {
            const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
              headers: { authorization: auth },
            });
            if (!r.ok) return err("Sessione di pagamento non trovata. Riprova dopo aver completato il pagamento.", 402);
            const s = (await r.json()) as { payment_status?: string; payment_link?: string | { url?: string } };
            if (s.payment_status !== "paid") {
              return err("Pagamento non ancora completato. Completa il pagamento e riprova.", 402);
            }
            const used = typeof s.payment_link === "string" ? s.payment_link : (s.payment_link?.url ?? "");
            if (used && used !== STUDIO_NO_ADS_LINK) {
              return err("Questo pagamento non corrisponde al piano senza pubblicità.", 402);
            }
          }
        } catch {
          return err("Verifica del pagamento non riuscita. Riprova tra poco.", 502);
        }
        try {
          const k = planKeyFor(account.id);
          await sql`INSERT INTO studio_settings (key, value, studio_account_id) VALUES (${k}, '"no_ads"', ${account.id}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, studio_account_id = EXCLUDED.studio_account_id`;
        } catch (e) {
          console.error("studio upgrade error", e);
          return err("Impossibile attivare il piano. Riprova tra poco.", 500);
        }
        return Response.json({ ok: true, plan: "no_ads" });
      },
    },
  },
});
