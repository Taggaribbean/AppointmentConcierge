import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sendEmail } from "~/lib/email";
const ADMIN_INBOX = "elevate-hub-e338c57d@ctomail.io";
const SITE_URL = "https://site-phi-six-14.vercel.app";
function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
function adminNotificationHtml(name: string, email: string, subject: string, message: string, createdAt: string) {
  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <p style="font-size:18px;font-weight:bold;color:#0f172a;">Nuovo messaggio da ${esc(name)}</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;color:#334155;">
        <tr><td style="padding:8px 0;font-weight:bold;width:110px;">Nome:</td><td>${esc(name)}</td></tr>
        <tr><td style="padding:8px 0;font-weight:bold;">Email:</td><td><a href="mailto:${esc(email)}" style="color:#d97706;">${esc(email)}</a></td></tr>
        <tr><td style="padding:8px 0;font-weight:bold;">Oggetto:</td><td>${esc(subject)}</td></tr>
        <tr><td style="padding:8px 0;font-weight:bold;">Data:</td><td>${esc(createdAt)}</td></tr>
        <tr><td style="padding:8px 0;font-weight:bold;vertical-align:top;">Messaggio:</td><td style="white-space:pre-wrap;">${esc(message)}</td></tr>
      </table>
      <p style="margin-top:20px;font-size:14px;">
        <a href="${SITE_URL}/admin/messages" style="display:inline-block;background:#f59e0b;color:#0f172a;font-weight:bold;padding:10px 18px;border-radius:8px;text-decoration:none;">Apri nell'admin</a>
      </p>
      <p style="font-size:12px;color:#94a3b8;">Elevate Hub — ${SITE_URL}/admin/messages</p>
    </div>
  `;
}
function clientAutoReplyHtml(name: string, subject: string, message: string) {
  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <p style="font-size:18px;font-weight:bold;color:#0f172a;">Ciao ${esc(name)},</p>
      <p style="font-size:15px;color:#334155;">Abbiamo ricevuto il tuo messaggio e ti risponderemo entro 24 ore lavorative.</p>
      <div style="margin:20px 0;padding:16px;background:#f8fafc;border-left:4px solid #f59e0b;border-radius:8px;font-size:13px;color:#475569;">
        <p style="margin:0 0 6px;"><strong>Oggetto:</strong> ${esc(subject)}</p>
        <p style="margin:0;white-space:pre-wrap;"><strong>Messaggio:</strong> ${esc(message)}</p>
      </div>
      <p style="font-size:15px;color:#334155;">Il Team Elevate Hub</p>
      <p style="margin-top:16px;font-size:13px;">
        <a href="${SITE_URL}" style="color:#d97706;text-decoration:none;">${SITE_URL}</a>
      </p>
    </div>
  `;
}
export const Route = createFileRoute("/api/contact")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const name = typeof body?.name === "string" ? body.name.trim() : "";
          const email = typeof body?.email === "string" ? body.email.trim() : "";
          const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
          const message = typeof body?.message === "string" ? body.message.trim() : "";
          if (!name || !email || !subject || !message) {
            return Response.json({ error: "Nome, email, oggetto e messaggio sono obbligatori" }, { status: 400 });
          }
          // GDPR (13/08/2026): explicit, never pre-checked marketing consent.
          const marketingConsent = body?.marketingConsent === true;
          const rows = await sql`
            INSERT INTO contact_messages (name, email, subject, message, marketing_consent)
            VALUES (${name}, ${email}, ${subject}, ${message}, ${marketingConsent})
            RETURNING id, created_at
          `;
          const createdAt = rows[0]?.created_at
            ? new Date(rows[0].created_at as string).toLocaleString("it-IT", { timeZone: "Europe/Rome" })
            : new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" });
          // Queue transactional emails (non-blocking for the form response — sendEmail
          // never throws; failures are logged by the helper). Both messages are
          // functional (owner notification + auto-reply to the request), so they
          // are transactional: always delivered, never suppressed by opt-out.
          await Promise.allSettled([
            sendEmail({
              to: ADMIN_INBOX,
              subject: `Nuovo messaggio da ${name} — Contatto Elevate Hub`,
              html: adminNotificationHtml(name, email, subject, message, createdAt),
              transactional: true,
            }),
            sendEmail({
              to: email,
              subject: `Grazie per averci contattato, ${name}! — Elevate Hub`,
              html: clientAutoReplyHtml(name, subject, message),
              transactional: true,
            }),
          ]);
          return Response.json({ success: true }, { status: 201 });
        } catch (error) {
          console.error("Contact message error", error);
          return Response.json({ error: "Impossibile inviare il messaggio" }, { status: 500 });
        }
      },
    },
  },
});
