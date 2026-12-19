import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

export const Route = createFileRoute("/api/settings")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const rows = await sql`SELECT key, value FROM settings WHERE key IN ('cookie_banner_title', 'cookie_banner_text', 'privacy_consent_title', 'privacy_consent_text', 'cookie_banner_title_it', 'cookie_banner_text_it', 'privacy_consent_title_it', 'privacy_consent_text_it')`;
          const settings: Record<string, string> = {};
          for (const r of rows as any[]) {
            settings[r.key] = r.value;
          }
          return Response.json({ settings });
        } catch {
          return Response.json({ settings: {} });
        }
      },
    },
  },
});
