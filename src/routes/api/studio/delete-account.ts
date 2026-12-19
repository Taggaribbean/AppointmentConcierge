import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { studioAuth } from "~/lib/studio-auth";
import { sessionAccount } from "~/lib/studio-accounts";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// DELETE /api/studio/delete-account — cancellazione totale (GDPR, diritto alla
// cancellazione): elimina OGNI dato dell'account titolare e chiude l'account.
// Richiede una SESSIONE account (email+password): la chiave admin non è
// collegata a un account e risponde 403. Body { confirm: "<email>" } deve
// corrispondere all'email dell'account.
//
// Ordine di cancellazione: righe con studio_account_id (cascade copre figli via
// FK, con WHERE esplicito per sicurezza), feed iCal, richieste connessione,
// infine studio_accounts — le FK ON DELETE CASCADE chiudono sessioni e tutto
// ciò che resta legato all'account.
export const Route = createFileRoute("/api/studio/delete-account")({
  server: {
    handlers: {
      DELETE: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) {
          if (studioAuth(request)) {
            return err(
              "La cancellazione richiede l'accesso con email e password del titolare (la chiave admin non è collegata a un account).",
              403,
            );
          }
          return err("Unauthorized", 401);
        }
        let body: { confirm?: string } = {};
        try {
          body = (await request.json()) as { confirm?: string };
        } catch {
          /* body vuoto -> conferma mancante */
        }
        const confirm = String(body.confirm ?? "").trim().toLowerCase();
        if (!confirm) return err("Conferma obbligatoria: invia { confirm: \"<email>\" }.");
        if (confirm !== account.email.toLowerCase()) {
          return err("L'email di conferma non corrisponde all'account. Cancellazione annullata.", 403);
        }
        try {
          const id = account.id;

          // Tabelle con studio_account_id (032): cascade copre i figli, il WHERE
          // esplicito rende l'intenzione inequivocabile.
          await sql`DELETE FROM studio_messages WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_approvals WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_conversations WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_list_members WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_lists WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_custom_fields WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_appointments WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_clients WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_services WHERE studio_account_id = ${id}`;
          // Settings: la 032 aggiunge lo scope per account; l'upsert esistente
          // (chiave admin/global) non tocca queste righe per-account.
          await sql`DELETE FROM studio_settings WHERE studio_account_id = ${id}`;

          // Legate all'account via FK CASCADE dalla 030/031.
          await sql`DELETE FROM studio_calendar_feeds WHERE studio_account_id = ${id}`;
          await sql`DELETE FROM studio_connect_requests WHERE studio_account_id = ${id}`;

          // L'account: cascade su studio_sessions e ogni FK restante.
          await sql`DELETE FROM studio_accounts WHERE id = ${id}`;

          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio delete-account error", e);
          return err("Unable to delete account", 500);
        }
      },
    },
  },
});
