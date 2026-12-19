// Server-side email helper — queues emails in the pending_emails table.
// The lead agent processes the queue with the platform sendEmail tool.
// This avoids the Resend domain verification requirement while keeping
// the enrollment flow non-blocking.
//
// GDPR mailing consent (owner request, 13/08/2026):
//  - Before queueing, the recipient is checked against email_opt_outs:
//    opted-out addresses are suppressed (nothing is queued for them) — this
//    applies ONLY to NON-transactional mail (marketing / automation).
//  - TRANSACTIONAL email (functional: purchased materials, order confirmations,
//    access confirmations, admin/owner notifications, contact auto-replies) is
//    ALWAYS queued: opt-out must never strip a paying customer of what they
//    paid for. Pass `transactional: true` for those.
//  - Every queued email gets a one-click unsubscribe footer (HTML + text),
//    pointing to the public /unsubscribe page (IT, EN variant available).

const FROM = "Elevate Hub <elevate-hub-e338c57d@ctomail.io>";
export const SITE_URL = "https://site-phi-six-14.vercel.app";

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Email language for the unsubscribe footer: "it" (default) | "en". */
  lang?: "it" | "en";
  /**
   * Transactional (functional) email — ALWAYS queued, never suppressed by
   * email_opt_outs. Default false = marketing/automation, which IS suppressed
   * for opted-out addresses. Set true for purchased materials, order/access
   * confirmations, owner notifications and contact auto-replies.
   */
  transactional?: boolean;
};

/** True when the address has been opted out of all mailing (one-click unsubscribe). */
export async function isOptedOut(email: string): Promise<boolean> {
  try {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`SELECT 1 FROM email_opt_outs WHERE lower(email) = lower(${email}) LIMIT 1`;
    return rows.length > 0;
  } catch {
    return false; // never block the email path because of a check failure
  }
}

export function unsubscribeUrl(email: string): string {
  return `${SITE_URL}/unsubscribe?email=${encodeURIComponent(email)}`;
}

function unsubscribeFooterHtml(email: string, lang: "it" | "en" = "it"): string {
  const url = unsubscribeUrl(email);
  const label = lang === "en" ? "Unsubscribe in one click" : "Disiscriviti in un clic";
  const intro =
    lang === "en"
      ? "Don't want to receive these emails anymore?"
      : "Non vuoi più ricevere queste email?";
  return `
    <div style="margin-top:24px;padding-top:14px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">
      <p style="margin:0">${intro} <a href="${url}" style="color:#d97706;text-decoration:underline">${label}</a></p>
    </div>`;
}

function unsubscribeFooterText(email: string, lang: "it" | "en" = "it"): string {
  const url = unsubscribeUrl(email);
  if (lang === "en") {
    return `\n\n---\nDon't want to receive these emails anymore? Unsubscribe in one click: ${url}`;
  }
  return `\n\n---\nNon vuoi più ricevere queste email? Disiscriviti in un clic: ${url}`;
}

export async function sendEmail({ to, subject, html, text, lang = "it", transactional = false }: SendEmailInput): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  try {
    // GDPR suppression: never queue MARKETING mail for an opted-out address.
    // Transactional (functional) email is always queued — a paying customer
    // must always receive their materials/confirmations, and the owner must
    // always receive purchase notifications.
    if (!transactional && (await isOptedOut(to))) {
      await logPayload({ to, subject, html, text }, "(suppressed: opted out)");
      return { ok: true, skipped: true };
    }
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(process.env.DATABASE_URL!);
    const bodyHtml = `${html}${unsubscribeFooterHtml(to, lang)}`;
    const bodyText = `${text || ""}${unsubscribeFooterText(to, lang)}`;
    await sql`
      INSERT INTO pending_emails (to_email, subject, html_body, text_body, status)
      VALUES (${to}, ${subject}, ${bodyHtml}, ${bodyText}, 'pending')
    `;
    return { ok: true };
  } catch (e) {
    // Also keep the file log as fallback
    await logPayload({ to, subject, html, text });
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function logPayload(mail: SendEmailInput, note = "") {
  try {
    const { appendFile } = await import("node:fs/promises");
    const line = `[${new Date().toISOString()}] to=${mail.to} subject=${mail.subject} ${note}\n`;
    await appendFile(`${process.cwd()}/.run/emails.log`, line).catch(() => {});
  } catch {
    // ignore logging errors
  }
}
