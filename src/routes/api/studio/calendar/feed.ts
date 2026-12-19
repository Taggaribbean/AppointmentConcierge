import { createFileRoute } from "@tanstack/react-router";
import { randomBytes } from "node:crypto";
import { sql } from "~/db";
import { sessionAccount } from "~/lib/studio-accounts";
import { FEED_HOST, ICS_PATH } from "~/lib/calendar-feed";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

function urlsForToken(token: string) {
  const base = `https://${FEED_HOST}${ICS_PATH}?token=${token}`;
  return { url: base, webcal: base.replace(/^https:\/\//, "webcal://") };
}

// Endpoint autenticato (sessione account, non chiave admin — il feed è per
// account): crea/riusa/rigenera/rimuove il feed iCal dello studio.
//   GET    -> { feed: {url, webcal} | null }
//   POST   -> crea (o rigenera con body {regenerate:true}) -> { feed, url }
//   DELETE -> rimuove il feed -> { ok: true }
export const Route = createFileRoute("/api/studio/calendar/feed")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) return err("Unauthorized", 401);
        try {
          const rows = (await sql`
            SELECT token FROM studio_calendar_feeds WHERE studio_account_id = ${account.id} LIMIT 1
          `) as { token: string }[];
          const feed = rows[0] ? urlsForToken(rows[0].token) : null;
          return Response.json({ feed });
        } catch (e) {
          console.error("studio calendar feed GET error", e);
          return err("Unable to load feed", 500);
        }
      },
      POST: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) return err("Unauthorized", 401);
        try {
          let b: { regenerate?: boolean } = {};
          try {
            b = (await request.json()) as { regenerate?: boolean };
          } catch {
            /* body vuoto ok */
          }
          const existing = (await sql`
            SELECT token FROM studio_calendar_feeds WHERE studio_account_id = ${account.id} LIMIT 1
          `) as { token: string }[];
          let token: string;
          if (existing[0] && !b.regenerate) {
            token = existing[0].token;
          } else {
            token = randomBytes(32).toString("hex");
            if (existing[0]) {
              await sql`UPDATE studio_calendar_feeds SET token = ${token} WHERE studio_account_id = ${account.id}`;
            } else {
              await sql`INSERT INTO studio_calendar_feeds (studio_account_id, token) VALUES (${account.id}, ${token})`;
            }
          }
          const feed = urlsForToken(token);
          return Response.json({ feed, url: feed.url });
        } catch (e) {
          console.error("studio calendar feed POST error", e);
          return err("Unable to create feed", 500);
        }
      },
      DELETE: async ({ request }) => {
        const account = await sessionAccount(request);
        if (!account) return err("Unauthorized", 401);
        try {
          await sql`DELETE FROM studio_calendar_feeds WHERE studio_account_id = ${account.id}`;
          return Response.json({ ok: true });
        } catch (e) {
          console.error("studio calendar feed DELETE error", e);
          return err("Unable to delete feed", 500);
        }
      },
    },
  },
});