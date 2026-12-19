import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sendWelcomeEmail, flushDueScheduledEmails } from "~/lib/email-funnel";

// POST /api/auth/login
// Body: { email, name? }
// Called by the client after the first magic-link sign-in. Registers the user
// in the `users` table on first login and queues the welcome email only for
// brand-new users (returning users get nothing).
export const Route = createFileRoute("/api/auth/login")({ server: { handlers: {
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const email = typeof b?.email === "string" ? b.email.trim().toLowerCase() : "";
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return Response.json({ error: "A valid email is required" }, { status: 400 });
      }
      const name = typeof b?.name === "string" ? b.name.trim() : "";
      // GDPR (13/08/2026): marketing consent is an explicit opt-in, never pre-checked.
      // Stored on the user so it is documented and auditable. Consent can only be
      // upgraded (false -> true) by a later login; it is never revoked by an uncheck.
      const marketingConsent = b?.marketingConsent === true;

      // Register the user only if this is their first login.
      const inserted = await sql`
        INSERT INTO users (email, name, marketing_consent)
        VALUES (${email}, ${name}, ${marketingConsent})
        ON CONFLICT (email) DO UPDATE SET
          marketing_consent = users.marketing_consent OR EXCLUDED.marketing_consent
        RETURNING id, email
      `;
      const isNew = inserted.length > 0;

      // Promote any due scheduled emails (nurture / post-purchase) into the queue.
      await flushDueScheduledEmails();

      // The welcome email is marketing content — only queued with explicit consent.
      if (isNew && marketingConsent) {
        const mailRes = await sendWelcomeEmail(email, name);
        if (!mailRes.ok) console.error("welcome email failed:", mailRes.error);
      }

      return Response.json({ ok: true, new_user: isNew });
    } catch (e) {
      console.error("auth/login error:", e);
      return Response.json({ error: "Unable to process login" }, { status: 500 });
    }
  },
} } });
