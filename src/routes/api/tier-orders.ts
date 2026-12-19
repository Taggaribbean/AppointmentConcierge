import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { bronzePaymentLink, goldPaymentLink, platinumPaymentLink, BRONZE_REFERRAL_LINK, BRONZE_17_LINK } from "~/lib/payments";
// POST /api/tier-orders
// Body: { email, courseId, tier, phone?, referralCode? } where tier ∈ { 'bronze', 'gold', 'platinum' }
// Creates a tier order (Bronze = Self-Study PDF pack, Gold = 1h Consultation,
// Platinum = in-person/remote course) with status 'pending' and returns the
// Stripe payment link so the client can redirect the buyer. The materials /
// consultation / planning email is NOT sent here: it is queued by
// POST /api/tier-orders/verify only after the buyer confirms their payment on
// the course page (see ./tier-orders/verify.ts).
export const SITE_URL = "https://site-phi-six-14.vercel.app";
// Emails are read outside the browser, so relative /uploads/… URLs would not
// resolve in email clients. Make every link absolute before it goes into an
// email (html hrefs and plain-text lines).
export function absoluteUrl(u: string): string {
  if (u.startsWith("/")) return SITE_URL + u;
  return u;
}
export function pdfListHtml(pdfUrls: string[]): string {
  if (!pdfUrls.length) return "";
  const items = pdfUrls
    .map((u) => {
      const abs = absoluteUrl(u);
      const base = abs.split("/").pop() || u;
      return `<li style="margin:8px 0"><a href="${abs}" style="color:#b45309;font-weight:600">📄 ${base}</a></li>`;
    })
    .join("");
  return `
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:16px 0">
      <p style="margin:0 0 8px;font-weight:bold;color:#0f172a">📚 I tuoi PDF del corso</p>
      <ul style="margin:0;padding-left:20px;color:#334155;font-size:14px;line-height:1.6">${items}</ul>
    </div>`;
}
export function bronzeEmailHtml(courseTitle: string, pdfUrls: string[], courseUrl?: string): string {
  const pdfs = pdfListHtml(pdfUrls);
  const fallback = pdfUrls.length
    ? ""
    : `<p style="color:#475569;font-size:14px">I materiali in PDF verranno inviati anche in allegato nella prossima email.</p>`;
  // Link to the course page on the portal (if known) so buyers can deepen the
  // course or ask for more support. Falls back to the contact page otherwise.
  const courseBox = courseUrl ? `
      <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0 0 8px;font-weight:bold;color:#0f172a">📘 Vuoi approfondire il corso sul portale?</p>
        <p style="margin:0 0 10px;color:#334155;font-size:14px;line-height:1.6">Approfondisci <span style="font-weight:600">${courseTitle}</span> sul nostro sito: scopri i contenuti del corso, i moduli e come fare il corso completo sul portale.</p>
        <a href="${courseUrl}" style="background:#1d4ed8;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Vai al corso sul portale</a>
      </div>` : "";
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">
      <h2 style="color:#0f172a">I tuoi PDF del corso <span style="color:#b45309">${courseTitle}</span> 🥉</h2>
      <p>Grazie per aver acquistato il pacchetto PDF Self-Study! Ecco i materiali del corso:</p>
      ${pdfs}
      ${fallback}
      <div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0 0 8px;font-weight:bold;color:#0f172a">🗂️ Ordine di studio consigliato</p>
        <ol style="margin:0;padding-left:20px;color:#334155;font-size:14px;line-height:1.7">
          <li>Scarica tutti i PDF e salvali in una cartella dedicata.</li>
          <li>Studia i materiali in ordine numerico: i concetti si costruiscono passo dopo passo.</li>
          <li>Prendi appunti e applica subito ciò che impari alla tua attività.</li>
        </ol>
      </div>
      <p style="color:#475569;font-size:14px">Studio autonomo, al tuo ritmo: hai accesso illimitato ai materiali.</p>
      ${courseBox}
      <p style="margin:24px 0"><a href="${SITE_URL}/#contact" style="background:#f59e0b;color:#0f172a;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Serve aiuto? Contattaci</a></p>
      <p style="color:#475569;font-size:14px">Se hai domande sui contenuti, rispondi a questa email: ti aiutiamo volentieri.</p>
      <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
      <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">
        <p style="margin:0">Elevate<span style="color:#b45309">Hub</span> · Impara. Lavora. Guadagna.</p>
      </div>
    </div>`;
}
export function bronzeEmailText(courseTitle: string, pdfUrls: string[], courseUrl?: string): string {
  const courseLine = courseUrl ? `\nVuoi approfondire il corso sul portale? Approfondisci ${courseTitle} e scopri come fare il corso completo: ${courseUrl}\n` : "";
  return `I tuoi PDF del corso ${courseTitle} — Elevate Hub
Grazie per aver acquistato il pacchetto PDF Self-Study! Ecco i materiali del corso:
PDF disponibili:
${pdfUrls.map((u, i) => `${i + 1}. ${absoluteUrl(u)}`).join("\n") || "- Nessun PDF ancora caricato: verranno inviati nella prossima email."}
Ordine di studio consigliato:
1. Scarica tutti i PDF e salvali in una cartella dedicata.
2. Studia i materiali in ordine numerico: i concetti si costruiscono passo dopo passo.
3. Prendi appunti e applica subito ciò che impari alla tua attività.
Studio autonomo, al tuo ritmo: hai accesso illimitato ai materiali.
${courseLine}Serve aiuto? Contattaci: ${SITE_URL}/#contact
— Il Team Elevate Hub`;
}
export function goldEmailHtml(courseTitle: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">
      <h2 style="color:#0f172a">La tua consulenza — Elevate Hub 🥇</h2>
      <p>Grazie per aver prenotato una consulenza one-to-one su <span style="color:#b45309">${courseTitle}</span>!</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0 0 8px;font-weight:bold;color:#0f172a">📅 Informazioni sulla prenotazione</p>
        <ul style="margin:0;padding-left:20px;color:#334155;font-size:14px;line-height:1.7">
          <li>Sessioni dedicata di <strong>1 ora</strong> con un nostro esperto.</li>
          <li>Risposte alle tue domande e guida personalizzata.</li>
          <li>Ti contatteremo <strong>entro 24 ore</strong> per fissare la data e l'ora della sessione.</li>
        </ul>
      </div>
      <p style="color:#475569;font-size:14px">Se dalla consulenza nasce un progetto, riceverai un <strong>preventivo su misura</strong> via email.</p>
      <p style="color:#475569;font-size:14px">Non vediamo l'ora di lavorare con te!</p>
      <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
      <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">
        <p style="margin:0">Elevate<span style="color:#b45309">Hub</span> · Impara. Lavora. Guadagna.</p>
      </div>
    </div>`;
}
export function goldEmailText(courseTitle: string): string {
  return `La tua consulenza — Elevate Hub
Grazie per aver prenotato una consulenza one-to-one su ${courseTitle}!
Informazioni sulla prenotazione:
- Sessione dedicata di 1 ora con un nostro esperto.
- Risposte alle tue domande e guida personalizzata.
- Ti contatteremo entro 24 ore per fissare la data e l'ora della sessione.
Se dalla consulenza nasce un progetto, riceverai un preventivo su misura via email.
— Il Team Elevate Hub`;
}
export function platinumEmailHtml(courseTitle: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">
      <h2 style="color:#0f172a">Il tuo corso <span style="color:#b45309">${courseTitle}</span> — Platinum 💎</h2>
      <p>Grazie per aver scelto il corso <strong>Platinum</strong> di Elevate Hub!</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0 0 8px;font-weight:bold;color:#0f172a">📅 Pianifichiamo insieme la tua formazione</p>
        <ul style="margin:0;padding-left:20px;color:#334155;font-size:14px;line-height:1.7">
          <li>Il nostro team ti contatterà <strong>entro 24-48 ore</strong> per organizzare la tua esperienza.</li>
          <li>Potrai scegliere data e <strong>modalità: in presenza a Torino</strong> oppure <strong>completamente da remoto</strong>.</li>
          <li>Percorso con <strong>pianificazione personalizzata</strong>, pensato sui tuoi obiettivi.</li>
        </ul>
      </div>
      <p style="color:#475569;font-size:14px">Per qualsiasi domanda, rispondi a questa email: ti aiutiamo volentieri.</p>
      <p style="color:#475569;font-size:14px">Non vediamo l'ora di lavorare con te!</p>
      <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
      <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">
        <p style="margin:0">Elevate<span style="color:#b45309">Hub</span> · Impara. Lavora. Guadagna.</p>
      </div>
    </div>`;
}
export function platinumEmailText(courseTitle: string): string {
  return `Il tuo corso Platinum ${courseTitle} — Elevate Hub
Grazie per aver scelto il corso Platinum di Elevate Hub!
Pianifichiamo insieme la tua formazione:
- Il nostro team ti contatterà entro 24-48 ore per organizzare la tua esperienza.
- Potrai scegliere data e modalità: in presenza a Torino oppure completamente da remoto.
- Percorso con pianificazione personalizzata, pensato sui tuoi obiettivi.
Per qualsiasi domanda, rispondi a questa email: ti aiutiamo volentieri.
— Il Team Elevate Hub`;
}
export function parsePdfUrls(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((u): u is string => typeof u === "string" && u.length > 0);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((u): u is string => typeof u === "string" && u.length > 0);
    } catch {
      /* not JSON — fall through */
    }
  }
  return [];
}
export const Route = createFileRoute("/api/tier-orders")({ server: { handlers: {
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const email = typeof b?.email === "string" ? b.email.trim().toLowerCase() : "";
      const courseId = typeof b?.courseId === "string" ? b.courseId.trim() : "";
      const tier = typeof b?.tier === "string" ? b.tier.toLowerCase() : "";
      const phone = typeof b?.phone === "string" ? b.phone.trim() : "";
      if (!email || !courseId || !tier) {
        return Response.json({ error: "Email, courseId e tier sono obbligatori" }, { status: 400 });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return Response.json({ error: "Email non valida" }, { status: 400 });
      }
      if (tier !== "bronze" && tier !== "gold" && tier !== "platinum") {
        return Response.json({ error: "Tier non valido: usa 'bronze', 'gold' o 'platinum'" }, { status: 400 });
      }
      // Platinum is an in-person/remote course: the phone number is required so
      // the team can contact the buyer to schedule the training (date + modality).
      if (tier === "platinum" && !phone) {
        return Response.json({ error: "Il numero di telefono è obbligatorio per il tier Platinum" }, { status: 400 });
      }
      const referralCode = typeof b?.referralCode === "string" ? b.referralCode.trim().toUpperCase() : "";
      // Inline migration: referral_code column on tier_orders (see 013_referral_discounts.sql)
      await sql`ALTER TABLE tier_orders ADD COLUMN IF NOT EXISTS referral_code TEXT NOT NULL DEFAULT ''`;
      // Inline migration: phone column on tier_orders (see 017_tier_orders_phone.sql)
      await sql`ALTER TABLE tier_orders ADD COLUMN IF NOT EXISTS phone text`;
      // A valid referral code unlocks the discounted link: Bronze €64, Platinum
      // €350. Referral discounts never apply to Gold; invalid/empty → full link.
      // ELEVATE17 is a standalone PROMO (not a referral): it unlocks the Bronze
      // €17 link but never credits a referrer's 10% reward.
      const ELEVATE17 = "ELEVATE17";
      const promoApplied = tier === "bronze" && referralCode === ELEVATE17;
      let referralApplied = false;
      if ((tier === "bronze" || tier === "platinum") && referralCode && !promoApplied) {
        const found = await sql`SELECT 1 FROM referrals WHERE code = ${referralCode} LIMIT 1`;
        if (found.length) referralApplied = true;
      }
      const courses = await sql`SELECT id, title, pdf_urls, pdf_urls_it, pdf_url FROM courses WHERE id=${courseId} AND is_active=true`;
      if (!courses.length) return Response.json({ error: "Corso non trovato o non attivo" }, { status: 404 });
      const paymentLink = tier === "bronze"
        ? (promoApplied
            ? BRONZE_17_LINK
            : referralApplied ? BRONZE_REFERRAL_LINK : bronzePaymentLink())
        : tier === "platinum"
          ? platinumPaymentLink(referralCode, referralApplied)
          : goldPaymentLink();
      const rows = await sql`
        INSERT INTO tier_orders (email, course_id, tier, phone, stripe_payment_link, status, referral_code)
        VALUES (${email}, ${courseId}, ${tier}, ${phone}, ${paymentLink}, 'pending', ${referralApplied || promoApplied ? referralCode : ""})
        RETURNING id, email, course_id, tier, phone, stripe_payment_link, status, referral_code, created_at
      `;
      // NOTE: the referrer is NOT credited here — the reward (10% of the
      // discounted price: Bronze €6.40, Platinum €35) is credited by
      // POST /api/tier-orders/verify only when the order flips pending → paid,
      // so earnings are never attributed at order creation (see verify.ts).
      const order = rows[0];
      // NOTE: no email is sent here anymore. The Bronze PDF pack / Gold
      // consultation / Platinum planning email is queued by
      // POST /api/tier-orders/verify once the buyer confirms their payment on
      // the course page (see verify.ts).
      return Response.json({
        order,
        payment_link: paymentLink,
        referral_applied: referralApplied,
        promo_applied: promoApplied,
        message: tier === "bronze"
          ? "Ordine creato! Completa il pagamento, poi torna sulla pagina del corso e clicca su 'Ho pagato — inviami i materiali' per ricevere i PDF."
          : tier === "platinum"
            ? "Ordine registrato! Completa il pagamento, poi torna sulla pagina del corso e clicca su 'Ho pagato — pianifica il mio corso' per ricevere la conferma e la pianificazione."
            : "Prenotazione registrata! Completa il pagamento, poi torna sulla pagina del corso e clicca su 'Ho pagato — attiva la consulenza'.",
      }, { status: 201 });
    } catch {
      return Response.json({ error: "Impossibile creare l'ordine" }, { status: 500 });
    }
  },
} } });
