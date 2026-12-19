import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sessionAccount } from "~/lib/studio-accounts";
import { LEGAL_VERSION } from "~/components/studio/legal-docs";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET  /api/studio/legal -> { accepted: { dpa, privacy, clients }, version }
// POST /api/studio/legal -> body { accept: ["dpa","privacy","clients"] }
// Traccia la presa visione dei testi legali (DPA + informative) sulla riga
// studio_accounts. Solo account titolare (sessione Bearer); la chiave admin
// non ha account quindi riceve 401 in entrambi i casi.
const ALLOWED = ["dpa", "privacy", "clients"] as const;

type LegalRow = {
  legal_dpa_at: string | null;
  legal_privacy_at: string | null;
  legal_clients_at: string | null;
  legal_version: string | null;
};

function iso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string") return v;
  return String(v);
}

function toState(row: LegalRow | undefined) {
  return {
    accepted: {
      dpa: iso(row?.legal_dpa_at ?? null),
      privacy: iso(row?.legal_privacy_at ?? null),
      clients: iso(row?.legal_clients_at ?? null),
    },
    version: row?.legal_version ?? null,
  };
}

export const Route = createFileRoute("/api/studio/legal")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) return err("Sessione non valida o scaduta", 401);
        try {
          const rows = (await sql`
            SELECT legal_dpa_at, legal_privacy_at, legal_clients_at, legal_version FROM studio_accounts WHERE id = ${account.id}
          `) as unknown as LegalRow[];
          return Response.json(toState(rows[0]));
        } catch (e) {
          console.error("studio legal GET error", e);
          return err("Unable to load legal state", 500);
        }
      },
      POST: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) return err("Sessione non valida o scaduta", 401);
        let b: Record<string, unknown>;
        try {
          b = await request.json();
        } catch {
          return err("Richiesta non valida");
        }
        const accept = b.accept;
        if (!Array.isArray(accept) || accept.length === 0) {
          return err("Indica almeno un documento da accettare");
        }
        const picked = accept.filter(
          (v): v is (typeof ALLOWED)[number] =>
            typeof v === "string" &&
            (ALLOWED as readonly string[]).includes(v),
        );
        if (picked.length === 0 || picked.length !== accept.length) {
          return err("Documenti non validi: valori ammessi dpa, privacy, clients");
        }
        try {
          // NOTA Neon: niente nomi di colonna interpolati — un UPDATE
          // esplicito per colonna, poi la versione dei testi.
          if (picked.includes("dpa")) {
            await sql`UPDATE studio_accounts SET legal_dpa_at = now() WHERE id = ${account.id}`;
          }
          if (picked.includes("privacy")) {
            await sql`UPDATE studio_accounts SET legal_privacy_at = now() WHERE id = ${account.id}`;
          }
          if (picked.includes("clients")) {
            await sql`UPDATE studio_accounts SET legal_clients_at = now() WHERE id = ${account.id}`;
          }
          await sql`UPDATE studio_accounts SET legal_version = ${LEGAL_VERSION} WHERE id = ${account.id}`;
          const rows = (await sql`
            SELECT legal_dpa_at, legal_privacy_at, legal_clients_at, legal_version FROM studio_accounts WHERE id = ${account.id}
          `) as unknown as LegalRow[];
          return Response.json(toState(rows[0]));
        } catch (e) {
          console.error("studio legal POST error", e);
          return err("Unable to save legal acceptance", 500);
        }
      },
    },
  },
});
