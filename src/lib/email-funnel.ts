// Automated email funnel for Elevate Hub (in italiano).
//  - sendWelcomeEmail:      queued immediately (day 0, first login/signup)
//  - queueNurtureSequence:  schedules 3 nurture emails (days 0/3/7)
//  - schedulePostPurchaseFollowUp: schedules a follow-up 1 day after activation
//  - flushDueScheduledEmails: moves due scheduled emails into the pending_emails
//    queue (called from API handlers; the lead agent processes that queue).
//
// ALL of these are MARKETING / automation emails, never transactional:
//  - they are suppressed for addresses in email_opt_outs (checked here in
//    scheduleEmail — and again explicitly in queueNurtureSequence — before any
//    row is scheduled), and
//  - when flushDueScheduledEmails promotes them via sendEmail(), the default
//    (non-transactional) path keeps suppressing opted-out addresses.
// Functional mail (materials, confirmations, admin notifications) goes through
// sendEmail({ transactional: true }) directly — see src/lib/email.ts.
//
// The existing pending_emails queue system is NOT modified: scheduling lives in a
// separate `scheduled_emails` table and emails only enter pending_emails when due.

import { sql } from "~/db";
import { sendEmail, isOptedOut } from "~/lib/email";

export const SITE_URL = "https://site-phi-six-14.vercel.app";
export const FROM_NAME = "Elevate Hub";

/* ----------------------------- shared layout ----------------------------- */

function shell(inner: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">
      ${inner}
      <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">
        <p style="margin:0">Elevate<span style="color:#b45309">Hub</span> · Impara. Lavora. Guadagna.</p>
        <p style="margin:4px 0 0"><a href="${SITE_URL}" style="color:#94a3b8">${SITE_URL}</a></p>
      </div>
    </div>`;
}

function cta(href: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${href}" style="background:#f59e0b;color:#0f172a;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">${label}</a></p>`;
}

function firstName(email: string, name?: string): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed.split(/\s+/)[0];
  const local = email.split("@")[0] || "";
  return local || "amico";
}

/* ----------------------------- 2a. welcome ----------------------------- */

export async function sendWelcomeEmail(email: string, name?: string): Promise<{ ok: boolean; error?: string }> {
  const first = firstName(email, name);
  const html = shell(`
    <h2 style="color:#0f172a">Benvenuto su Elevate Hub, ${first}! 🚀</h2>
    <p>Grazie per esserti unito a noi: siamo felici di averti con noi. Elevate Hub è la tua unica destinazione per
    crescere professionalmente nell'economia digitale, tutto in un unico posto:</p>
    <ul style="color:#334155;font-size:15px;line-height:1.7;padding-left:20px">
      <li><strong>🎓 Digital Training Center</strong> — corsi B2B pratici su team building, vendita di servizi online e digital marketing.</li>
      <li><strong>💼 AI Job Board</strong> — trova il tuo prossimo ruolo nelle migliori aziende AI e trasforma la tua rete in guadagni.</li>
      <li><strong>🎙️ Transcription Services</strong> — registra o carica audio e ottieni trascrizioni professionali in tempi rapidi.</li>
    </ul>
    ${cta(`${SITE_URL}/dashboard`, "Vai alla tua dashboard")}
    <p style="color:#475569;font-size:14px">Pronto a iniziare? Sfoglia i nostri corsi e scegli dove vuoi crescere per primo:</p>
    ${cta(`${SITE_URL}/training`, "Sfoglia i corsi")}
    <p style="color:#475569;font-size:14px">Se hai bisogno di aiuto, rispondi semplicemente a questa email: leggiamo tutto.</p>
    <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
  `);
  const text = `Benvenuto su Elevate Hub, ${first}! 🚀\n\nGrazie per esserti unito a noi: siamo felici di averti con noi. Elevate Hub è la tua unica destinazione per crescere professionalmente nell'economia digitale:\n\n🎓 Digital Training Center — corsi B2B su team building, vendita di servizi online e digital marketing.\n💼 AI Job Board — trova il tuo prossimo ruolo nelle migliori aziende AI e trasforma la tua rete in guadagni.\n🎙️ Transcription Services — registra o carica audio e ottieni trascrizioni professionali in tempi rapidi.\n\nVai alla tua dashboard: ${SITE_URL}/dashboard\nSfoglia i corsi: ${SITE_URL}/training\n\n— Il Team Elevate Hub`;
  return sendEmail({ to: email, subject: `Benvenuto su Elevate Hub, ${first}! 🚀`, html, text });
}

/* ------------------------- scheduling primitives ------------------------- */

type ScheduledMail = {
  toEmail: string;
  name?: string;
  kind: string;
  sendAt: Date;
  subject: string;
  html: string;
  text: string;
};

export async function scheduleEmail(mail: ScheduledMail): Promise<boolean> {
  try {
    // GDPR suppression: never schedule marketing/funnel mail for an opted-out
    // address (this funnel is never transactional — see header comment).
    if (await isOptedOut(mail.toEmail)) return false;
    await sql`
      INSERT INTO scheduled_emails (to_email, name, kind, send_at, subject, html_body, text_body, status)
      VALUES (${mail.toEmail}, ${mail.name || ""}, ${mail.kind}, ${mail.sendAt.toISOString()}, ${mail.subject}, ${mail.html}, ${mail.text}, 'scheduled')
    `;
    return true;
  } catch (e) {
    console.error("scheduleEmail failed:", e);
    return false;
  }
}

/** True when this email still has an unsent scheduled row of the same kind. */
async function alreadyScheduled(toEmail: string, kind: string): Promise<boolean> {
  try {
    const rows = await sql`
      SELECT id FROM scheduled_emails
      WHERE lower(to_email) = lower(${toEmail}) AND kind = ${kind} AND status = 'scheduled'
      LIMIT 1
    `;
    return rows.length > 0;
  } catch {
    return false;
  }
}

/** Move due scheduled emails into the pending_emails queue. Safe to call often. */
export async function flushDueScheduledEmails(): Promise<number> {
  let flushed = 0;
  try {
    const due = await sql`
      SELECT id, to_email, name, kind, subject, html_body, text_body, send_at
      FROM scheduled_emails
      WHERE status = 'scheduled' AND send_at <= now()
      ORDER BY send_at ASC
    `;
    for (const m of due as any[]) {
      const res = await sendEmail({
        to: m.to_email,
        subject: m.subject,
        html: m.html_body,
        text: m.text_body,
      });
      if (res.ok) {
        await sql`UPDATE scheduled_emails SET status = 'queued' WHERE id = ${m.id}`;
        flushed += 1;
      }
    }
  } catch (e) {
    console.error("flushDueScheduledEmails failed:", e);
  }
  return flushed;
}

/* --------------------------- 2b. nurture (3) --------------------------- */

export async function queueNurtureSequence(email: string, name?: string): Promise<{ ok: boolean; scheduled: string[] }> {
  // GDPR: nurture emails are marketing — only for addresses that gave marketing consent.
  // Registered users without consent are skipped; unregistered addresses are allowed
  // (explicit admin request, e.g. a warm list).
  try {
    // Explicit opt-out check BEFORE scheduling (in addition to the one inside
    // scheduleEmail): opted-out addresses are never scheduled at all.
    if (await isOptedOut(email)) {
      return { ok: true, scheduled: [] };
    }
    const users = await sql`SELECT marketing_consent FROM users WHERE lower(email) = lower(${email}) LIMIT 1`;
    if (users.length > 0 && users[0].marketing_consent === false) {
      return { ok: true, scheduled: [] };
    }
  } catch {
    // if the consent/opt-out check fails, fall through to scheduling (opt-out check still applies inside scheduleEmail)
  }
  const first = firstName(email, name);
  const kinds = ["nurture-1", "nurture-2", "nurture-3"] as const;
  const dayOffsets = [0, 3, 7] as const;
  const scheduled: string[] = [];

  const mails: { kind: (typeof kinds)[number]; subject: string; html: string; text: string }[] = [
    {
      kind: "nurture-1",
      subject: "Inizia a imparare oggi — Elevate Hub",
      html: shell(`
        <h2 style="color:#0f172a">Ciao ${first}, pronto a fare un salto di livello? 🎓</h2>
        <p>Il tuo primo passo su Elevate Hub: scegli un corso e inizia a crescere. Il nostro Digital Training Center
        è pensato per team e professionisti che vogliono competenze digitali pratiche e concrete:</p>
        <ul style="color:#334155;font-size:15px;line-height:1.7;padding-left:20px">
          <li><strong>Team Building per il successo</strong> — crea, guida e mantieni un grande team.</li>
          <li><strong>La Guida Definitiva alle Vendite nella Multicanalità</strong> — fatti trovare da chi ti cerca e trasforma i clienti in fan.</li>
          <li><strong>Digital Marketing</strong> — SEO, social media, content strategy e advertising.</li>
        </ul>
        ${cta(`${SITE_URL}/training`, "Sfoglia i corsi")}
        <p style="color:#475569;font-size:14px">Ogni corso include esercizi pratici che puoi applicare già dalla stessa giornata.</p>
        <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
      `),
      text: `Ciao ${first}, pronto a fare un salto di livello? 🎓\n\nScegli un corso e inizia a crescere:\n- Team Building per il successo\n- La Guida Definitiva alle Vendite nella Multicanalità\n- Digital Marketing (SEO, social media, content strategy, advertising)\n\nSfoglia i corsi: ${SITE_URL}/training\n\n— Il Team Elevate Hub`,
    },
    {
      kind: "nurture-2",
      subject: "Trova il tuo prossimo lavoro nell'AI — Elevate Hub",
      html: shell(`
        <h2 style="color:#0f172a">Il tuo prossimo ruolo è a un clic di distanza 💼</h2>
        <p>Lo sapevi che Elevate Hub gestisce anche un AI Job Board? Selezioniamo ruoli remoti con le migliori aziende
        AI — molti non richiedono esperienza precedente nel settore:</p>
        <ul style="color:#334155;font-size:15px;line-height:1.7;padding-left:20px">
          <li>Ruoli AI training &amp; data, completamente remoti</li>
          <li>Retribuzioni competitive e orari flessibili</li>
          <li>Nuove posizioni aggiunte regolarmente</li>
        </ul>
        ${cta(`${SITE_URL}/jobs`, "Vedi le offerte")}
        <p style="color:#475569;font-size:14px">Conosci qualcuno che potrebbe essere perfetto? Condividi il tuo link di referral
        e guadagna premi quando vengono assunti.</p>
        <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
      `),
      text: `Il tuo prossimo ruolo è a un clic di distanza 💼\n\nIl nostro AI Job Board seleziona ruoli remoti con le migliori aziende AI — molti non richiedono esperienza precedente. Retribuzioni competitive e orari flessibili.\n\nVedi le offerte: ${SITE_URL}/jobs\n\n— Il Team Elevate Hub`,
    },
    {
      kind: "nurture-3",
      subject: "Trascrivi, guadagna, cresci — Elevate Hub",
      html: shell(`
        <h2 style="color:#0f172a">Un unico hub. Tre modi per crescere. 🎙️</h2>
        <p>Ecco il resto di ciò che ti aspetta su Elevate Hub:</p>
        <p style="color:#334155;font-size:15px"><strong>🎙️ Transcription Services</strong> — registra l'audio dal browser o carica un
        file; ricevi trascrizioni professionali in appena 24 ore.</p>
        <p style="color:#334155;font-size:15px"><strong>💬 Programma Referral</strong> — consiglia Elevate Hub alla tua rete e guadagna
        premi per ogni persona assunta o iscritta ai corsi grazie a te.</p>
        ${cta(`${SITE_URL}/transcription`, "Prova la trascrizione")}
        <p style="color:#475569;font-size:14px">Formazione, lavoro, trascrizioni e referral: tutto in un unico hub, tutto pensato
        per aiutarti a imparare, lavorare e guadagnare.</p>
        <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
      `),
      text: `Un unico hub. Tre modi per crescere. 🎙️\n\n🎙️ Transcription Services — registra o carica audio, ricevi trascrizioni professionali in appena 24 ore.\n💬 Programma Referral — consiglia Elevate Hub e guadagna premi per ogni persona assunta o iscritta grazie a te.\n\nProva la trascrizione: ${SITE_URL}/transcription\n\n— Il Team Elevate Hub`,
    },
  ];

  for (let i = 0; i < mails.length; i++) {
    const m = mails[i];
    const kind = m.kind;
    if (await alreadyScheduled(email, kind)) continue;
    const sendAt = new Date(Date.now() + dayOffsets[i] * 24 * 60 * 60 * 1000);
    const ok = await scheduleEmail({ toEmail: email, name, kind, sendAt, subject: m.subject, html: m.html, text: m.text });
    if (ok) scheduled.push(kind);
  }
  return { ok: true, scheduled };
}

/* ----------------------- 2c. post-purchase follow-up ----------------------- */

export async function schedulePostPurchaseFollowUp(email: string, courseName: string): Promise<boolean> {
  const kind = `post-purchase:${email.toLowerCase()}:${courseName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`;
  if (await alreadyScheduled(email, kind)) return true;
  const subject = `Come sta andando il corso? ${courseName} — Elevate Hub`;
  const html = shell(`
    <h2 style="color:#0f172a">Come sta andando ${courseName}? 🚀</h2>
    <p>È passato un giorno dall'attivazione del tuo corso: speriamo ti stia piacendo!</p>
    <ul style="color:#334155;font-size:15px;line-height:1.7;padding-left:20px">
      <li><strong>Inizia dal modulo 1</strong> — anche solo 15 minuti oggi creano slancio.</li>
      <li><strong>Prendi appunti e metti in pratica</strong> — è il modo più rapido per far tua la materia.</li>
      <li><strong>Segui i tuoi progressi</strong> — la tua dashboard mostra ogni modulo e lezione.</li>
    </ul>
    ${cta(`${SITE_URL}/dashboard/student`, "Vai alla tua dashboard")}
    <p style="color:#475569;font-size:14px">Hai domande sul materiale? Rispondi a questa email e ti indicheremo la strada giusta.</p>
    <p style="color:#475569;font-size:14px">Continua così: ce la puoi fare!</p>
    <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
  `);
  const text = `Come sta andando ${courseName}? 🚀\n\nÈ passato un giorno dall'attivazione del tuo corso: speriamo ti stia piacendo!\n\n- Inizia dal modulo 1 — anche solo 15 minuti oggi creano slancio.\n- Prendi appunti e metti in pratica — è il modo più rapido per far tua la materia.\n- Segui i tuoi progressi — la tua dashboard mostra ogni modulo e lezione.\n\nVai alla tua dashboard: ${SITE_URL}/dashboard/student\n\nContinua così: ce la puoi fare!\n\n— Il Team Elevate Hub`;
  return scheduleEmail({ toEmail: email, kind, sendAt: new Date(Date.now() + 24 * 60 * 60 * 1000), subject, html, text });
}
