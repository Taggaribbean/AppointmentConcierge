import { createFileRoute } from "@tanstack/react-router";
import { getLeadGenSettings, requireStudioAccount, saveLeadGenSettings } from "~/lib/studio-leads";
const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET /api/studio/leads/settings -> criteri di ricerca dello studio
// PUT /api/studio/leads/settings -> body { keywords: string[], location: string|null }
export const Route = createFileRoute("/api/studio/leads/settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const settings = await getLeadGenSettings(account.id);
          return Response.json({ settings });
        } catch (e) {
          console.error("studio leads settings GET error", e);
          return err("Unable to load lead settings", 500);
        }
      },
      PUT: async ({ request }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };
        try {
          const b = (await request.json()) as Record<string, unknown>;
          const keywords = (Array.isArray(b.keywords) ? b.keywords : []).filter(
            (k): k is string => typeof k === "string",
          );
          const location = typeof b.location === "string" ? b.location.trim() || null : null;
          const settings = await saveLeadGenSettings(account.id, { keywords, location });
          return Response.json({ ok: true, settings });
        } catch (e) {
          console.error("studio leads settings PUT error", e);
          return err("Unable to save lead settings", 500);
        }
      },
    },
  },
});
