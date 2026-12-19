import { createFileRoute } from "@tanstack/react-router";
import { deleteSession } from "~/lib/studio-accounts";

// POST /api/studio/logout — revoca la sessione del token Bearer, se presente.
// Risponde sempre 200 (idempotente).
export const Route = createFileRoute("/api/studio/logout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const h = request.headers.get("authorization") ?? "";
        const m = /^Bearer\s+(\S+)$/i.exec(h.trim());
        if (m) {
          try {
            await deleteSession(m[1]);
          } catch {
            // idempotente: token già assente o DB non raggiungibile
          }
        }
        return Response.json({ ok: true });
      },
    },
  },
});
