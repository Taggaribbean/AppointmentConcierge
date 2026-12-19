import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

// POST /api/unsubscribe
// Body: { email }
// One-click unsubscribe (GDPR, owner request 13/08/2026): inserts the address
// into email_opt_outs. From then on, MARKETING email is suppressed for that
// address (sendEmail without `transactional`, and every scheduleEmail funnel
// call); TRANSACTIONAL/functional email (purchased materials, confirmations,
// owner notifications, contact auto-replies) is still always delivered.
// Idempotent: already-opted-out addresses return success.
// Abuse protection: max 5 calls/hour per email (unsubscribe_attempts).
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ATTEMPTS_PER_HOUR = 5;

export const Route = createFileRoute("/api/unsubscribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const b = await request.json();
          const email = typeof b?.email === "string" ? b.email.trim().toLowerCase() : "";
          if (!email || !EMAIL_RE.test(email)) {
            return Response.json({ error: "A valid email is required" }, { status: 400 });
          }
          // Idempotent: already opted out → success without counting an attempt.
          const existing = await sql`SELECT 1 FROM email_opt_outs WHERE lower(email) = lower(${email}) LIMIT 1`;
          if (existing.length > 0) return Response.json({ ok: true, already: true });

          // Rate limit (abuse protection): drop attempts older than 1 hour, then
          // count the remaining ones for this email.
          await sql`DELETE FROM unsubscribe_attempts WHERE lower(email) = lower(${email}) AND attempted_at < now() - interval '1 hour'`;
          const attempts = await sql`SELECT count(*)::int AS n FROM unsubscribe_attempts WHERE lower(email) = lower(${email})`;
          if ((attempts[0]?.n ?? 0) >= MAX_ATTEMPTS_PER_HOUR) {
            return Response.json({ error: "Troppi tentativi, riprova più tardi." }, { status: 429 });
          }
          await sql`INSERT INTO unsubscribe_attempts (email) VALUES (${email})`;
          await sql`INSERT INTO email_opt_outs (email) VALUES (${email}) ON CONFLICT (email) DO NOTHING`;
          return Response.json({ ok: true });
        } catch (error) {
          console.error("unsubscribe error:", error);
          return Response.json({ error: "Unable to unsubscribe" }, { status: 500 });
        }
      },
    },
  },
});
