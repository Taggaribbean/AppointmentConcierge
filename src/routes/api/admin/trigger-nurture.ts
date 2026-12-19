import { createFileRoute } from "@tanstack/react-router";
import { queueNurtureSequence, flushDueScheduledEmails } from "~/lib/email-funnel";

const ADMIN_KEY = "elevate-admin-2026";

// POST /api/admin/trigger-nurture
// Headers: x-api-key: elevate-admin-2026
// Body: { email, name? }
// Queues the 3-email nurture sequence for the given address (days 0/3/7).
export const Route = createFileRoute("/api/admin/trigger-nurture")({ server: { handlers: {
  POST: async ({ request }) => {
    if (request.headers.get("x-api-key") !== ADMIN_KEY) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    try {
      const b = await request.json();
      const email = typeof b?.email === "string" ? b.email.trim() : "";
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return Response.json({ error: "A valid email is required" }, { status: 400 });
      }
      const name = typeof b?.name === "string" ? b.name.trim() : undefined;

      // Promote any emails that are already due, then schedule the new sequence.
      const flushed = await flushDueScheduledEmails();
      const result = await queueNurtureSequence(email, name);

      return Response.json({
        ok: true,
        flushed_due: flushed,
        scheduled: result.scheduled,
        message: result.scheduled.length
          ? `Nurture sequence queued for ${email}: ${result.scheduled.join(", ")}`
          : `No new nurture emails queued for ${email} (already scheduled).`,
      }, { status: 200 });
    } catch (e) {
      console.error("trigger-nurture error:", e);
      return Response.json({ error: "Unable to trigger nurture sequence" }, { status: 500 });
    }
  },
} } });
