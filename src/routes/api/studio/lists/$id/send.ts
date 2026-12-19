import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { sessionAccount } from "~/lib/studio-accounts";
import { sendEmail } from "~/lib/email";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

async function requireAccount(request: Request): Promise<{ id: string } | Response> {
  const account = await sessionAccount(request);
  if (!account) {
    if (studioAuth(request)) {
      return Response.json(
        { error: "Questa operazione richiede l'accesso con email e password del titolare (la chiave admin non \u00e8 collegata a un account)." },
        { status: 403 },
      );
    }
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return account;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// GET  /api/studio/lists/$id/send  -> anteprima destinatari: totale, inviabili, disiscritti
// POST /api/studio/lists/$id/send  -> body {subject, body}: invia l'email ai membri
//                                     della lista meno gli opt-out (email_opt_outs) e
//                                     registra l'invio in studio_email_sends.
export const Route = createFileRoute("/api/studio/lists/$id/send")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const [list] = await sql`
            SELECT id, name FROM studio_lists
            WHERE id = ${params.id} AND studio_account_id = ${account.id} LIMIT 1
          `;
          if (!list) return err("List not found", 404);
          const rows = await sql`
            SELECT (o.email IS NOT NULL) AS opted_out
            FROM studio_list_members m
            LEFT JOIN email_opt_outs o ON lower(o.email) = lower(m.email)
            WHERE m.list_id = ${params.id} AND m.studio_account_id = ${account.id}
          `;
          const total = rows.length;
          const optedOut = rows.filter((r) => r.opted_out).length;
          return Response.json({
            list: { id: list.id, name: list.name },
            total,
            recipients: total - optedOut,
            opted_out: optedOut,
          });
        } catch (e) {
          console.error("studio list send GET error", e);
          return err("Unable to load recipients", 500);
        }
      },
      POST: async ({ request, params }) => {
        const __acc = await requireAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = await request.json().catch(() => ({}));
          const subject = String(b.subject ?? "").trim();
          const body = String(b.body ?? "").trim();
          if (!subject) return err("L'oggetto \u00e8 obbligatorio.");
          if (subject.length > 200) return err("L'oggetto \u00e8 troppo lungo (massimo 200 caratteri).");
          if (!body) return err("Il messaggio \u00e8 obbligatorio.");
          if (body.length > 10000) return err("Il messaggio \u00e8 troppo lungo (massimo 10000 caratteri).");

          const [list] = await sql`
            SELECT id, name FROM studio_lists
            WHERE id = ${params.id} AND studio_account_id = ${account.id} LIMIT 1
          `;
          if (!list) return err("List not found", 404);

          const rows = await sql`
            SELECT m.email, (o.email IS NOT NULL) AS opted_out
            FROM studio_list_members m
            LEFT JOIN email_opt_outs o ON lower(o.email) = lower(m.email)
            WHERE m.list_id = ${params.id} AND m.studio_account_id = ${account.id}
            ORDER BY m.email ASC
          `;
          const total = rows.length;
          const recipients = rows.filter((r) => !r.opted_out);
          const skipped = total - recipients.length;

          const html =
            '<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#0f172a">' +
            esc(body).replace(/\n/g, "<br>") +
            "</div>";

          let sent = 0;
          let errors = 0;
          for (const r of recipients) {
            try {
              const res = await sendEmail({
                to: r.email,
                subject,
                html,
                text: body,
                lang: "it",
              });
              if (res.ok && !res.skipped) sent++;
              else errors++;
            } catch (e) {
              console.error("[studio list send] sendEmail failed", e);
              errors++;
            }
          }

          const [send] = await sql`
            INSERT INTO studio_email_sends
              (studio_account_id, list_id, list_name, subject, total_count, sent_count, skipped_count, error_count)
            VALUES
              (${account.id}, ${list.id}, ${list.name}, ${subject}, ${total}, ${sent}, ${skipped}, ${errors})
            RETURNING id, list_id, list_name, subject, total_count, sent_count, skipped_count, error_count, created_at
          `;
          return Response.json({ send, total, sent, skipped, errors }, { status: 201 });
        } catch (e) {
          console.error("studio list send POST error", e);
          return err("Unable to send email", 500);
        }
      },
    },
  },
});
