import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { sessionAccount } from "~/lib/studio-accounts";
import { sendEmail } from "~/lib/email";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// POST /api/studio/dev-note — "Note per lo sviluppatore": il titolare invia
// suggerimenti/necessita'. Richiede una SESSIONE account (email+password):
// la chiave admin non e' collegata a un account e risponde 403.
// La riga in studio_dev_requests e' il record durevole; l'email all'inbox
// del business e' solo una notifica (se fallisce, si logga e si risponde
// comunque 201).
function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const Route = createFileRoute("/api/studio/dev-note")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) {
          if (studioAuth(request)) {
            return err(
              "La segnalazione richiede l'accesso con email e password del titolare (la chiave admin non \u00e8 collegata a un account).",
              403,
            );
          }
          return err("Unauthorized", 401);
        }
        let data: { note?: unknown };
        try {
          data = (await request.json()) as { note?: unknown };
        } catch {
          return err("La richiesta non pu\u00f2 essere vuota.", 400);
        }
        const note = typeof data.note === "string" ? data.note.trim() : "";
        if (!note) return err("La richiesta non pu\u00f2 essere vuota.", 400);
        if (note.length > 2000)
          return err("La richiesta \u00e8 troppo lunga (massimo 2000 caratteri).", 400);
        await sql`INSERT INTO studio_dev_requests (studio_account_id, note) VALUES (${account.id}, ${note}) RETURNING id`;
        const fullName = [account.first_name, account.last_name].filter(Boolean).join(" ");
        const when = new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" });
        const subject = "Nuova nota dallo studio \u0022" + account.studio_name + "\u0022 \u2014 per lo sviluppatore";
        const html =
          "<p><strong>Studio:</strong> " + esc(account.studio_name ?? "") + "<br>" +
          "<strong>Titolare:</strong> " + esc(fullName) + " (" + esc(account.email ?? "") + ")<br>" +
          "<strong>Data:</strong> " + esc(when) + "</p>" +
          "<hr><p>" + esc(note).replace(/\n/g, "<br>") + "</p>";
        try {
          await sendEmail({
            to: "elevate-hub-e338c57d@ctomail.io",
            subject,
            html,
            transactional: true,
          });
        } catch (e) {
          console.error("[dev-note] sendEmail failed:", e);
        }
        return Response.json({ ok: true }, { status: 201 });
      },
    },
  },
});
