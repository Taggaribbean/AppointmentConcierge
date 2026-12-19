import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { hashPassword, publicAccount } from "~/lib/studio-accounts";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/studio/register — crea un account titolare (email+password).
// Body: { first_name, last_name, email, phone?, studio_name, password,
//         password_confirm, privacy, terms, marketing? }
export const Route = createFileRoute("/api/studio/register")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let b: Record<string, unknown>;
        try {
          b = await request.json();
        } catch {
          return err("Richiesta non valida");
        }
        const firstName = String(b.first_name ?? "").trim();
        const lastName = String(b.last_name ?? "").trim();
        const email = String(b.email ?? "").trim().toLowerCase();
        const phone = String(b.phone ?? "").trim();
        const studioName = String(b.studio_name ?? "").trim();
        const password = String(b.password ?? "");
        const passwordConfirm = String(b.password_confirm ?? "");
        const privacy = b.privacy === true;
        const terms = b.terms === true;
        const marketing = b.marketing === true;

        if (!firstName) return err("Il nome è obbligatorio");
        if (!lastName) return err("Il cognome è obbligatorio");
        if (!email || !EMAIL_RE.test(email)) return err("Inserisci un indirizzo email valido");
        if (!studioName) return err("Il nome del centro è obbligatorio");
        if (password.length < 8) return err("La password deve avere almeno 8 caratteri");
        if (password !== passwordConfirm) return err("Le due password non coincidono");
        if (!privacy) return err("Devi accettare l'informativa privacy per registrarti");
        if (!terms) return err("Devi accettare i termini e condizioni per registrarti");

        try {
          const existing = (await sql`SELECT id FROM studio_accounts WHERE email = ${email}`) as unknown[];
          if (existing.length > 0) {
            return Response.json({ error: "Questa email è già registrata. Accedi con email e password." }, { status: 409 });
          }
          const passwordHash = await hashPassword(password);
          const rows = (await sql`
            INSERT INTO studio_accounts
              (email, password_hash, first_name, last_name, phone, studio_name,
               privacy_consent, terms_consent, marketing_consent)
            VALUES (${email}, ${passwordHash}, ${firstName}, ${lastName},
                    ${phone === "" ? null : phone}, ${studioName},
                    ${privacy}, ${terms}, ${marketing})
            RETURNING id, email, first_name, last_name, phone, studio_name
          `) as unknown as Parameters<typeof publicAccount>[0][];
          return Response.json({ ok: true, account: publicAccount(rows[0]) });
        } catch (e) {
          console.error("studio register error", e);
          return err("Impossibile creare l'account. Riprova più tardi.", 500);
        }
      },
    },
  },
});
