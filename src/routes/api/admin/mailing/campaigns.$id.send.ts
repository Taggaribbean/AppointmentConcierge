import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sendEmail } from "~/lib/email";

const ADMIN_KEY = "elevate-admin-2026";

export const Route = createFileRoute("/api/admin/mailing/campaigns/$id/send")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          if (request.headers.get("x-api-key") !== ADMIN_KEY)
            return Response.json({ error: "Unauthorized" }, { status: 401 });
          const found = await sql`SELECT * FROM mailing_campaigns WHERE id = ${params.id}`;
          const campaign = found[0];
          if (!campaign) return Response.json({ error: "Campaign not found" }, { status: 404 });
          if (campaign.status === "queued")
            return Response.json({ error: "Campaign already queued" }, { status: 400 });
          const recipients = campaign.list_id
            ? await sql`
                SELECT c.email FROM mailing_contacts c
                JOIN mailing_list_members m ON m.contact_id = c.id
                WHERE m.list_id = ${campaign.list_id}`
            : await sql`SELECT email FROM mailing_contacts`;
          let sent = 0, skipped = 0, errors = 0;
          for (const r of recipients) {
            const res = await sendEmail({
              to: r.email,
              subject: campaign.subject,
              html: campaign.body_html,
              text: campaign.body_text || undefined,
              lang: "it",
            });
            if (res.ok && !res.skipped) sent++;
            else if (res.skipped) skipped++;
            else errors++;
          }
          const total = recipients.length;
          const unsent = skipped + errors;
          const updated = await sql`
            UPDATE mailing_campaigns
            SET status = 'queued', total_count = ${total}, sent_count = ${sent},
                skipped_count = ${unsent}, sent_at = now()
            WHERE id = ${params.id}
            RETURNING *`;
          return Response.json({ campaign: updated[0], total, sent, skipped, errors });
        } catch (e) {
          console.error(e);
          return Response.json({ error: "Unable to send campaign" }, { status: 500 });
        }
      },
    },
  },
});
