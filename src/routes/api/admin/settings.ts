import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

const ADMIN_KEY = "elevate-admin-2026";
const auth = (r: Request) => r.headers.get("x-api-key") === ADMIN_KEY;
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

export const Route = createFileRoute("/api/admin/settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!auth(request)) return err("Unauthorized", 401);
        try {
          const rows = await sql`SELECT key, value FROM settings`;
          const settings: Record<string, string> = {};
          for (const r of rows as any[]) {
            settings[r.key] = r.value;
          }
          return Response.json({ settings });
        } catch {
          return err("Unable to load settings", 500);
        }
      },
      PUT: async ({ request }) => {
        if (!auth(request)) return err("Unauthorized", 401);
        try {
          const body = await request.json();
          const entries = Object.entries(body) as [string, string][];
          for (const [key, value] of entries) {
            if (typeof value !== "string") continue;
            await sql`INSERT INTO settings (key, value) VALUES (${key}, ${value}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
          }
          return Response.json({ success: true });
        } catch {
          return err("Unable to save settings", 500);
        }
      },
    },
  },
});
