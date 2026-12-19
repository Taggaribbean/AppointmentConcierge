import { createFileRoute } from "@tanstack/react-router";
import { sql as database } from "~/db";

export const Route = createFileRoute("/api/transcription/callback")({
  server: { handlers: {
    POST: async ({ request }) => {
      try {
        const form = await request.formData();
        const gotranscriptId = Number(form.get("order_id"));
        const transcriptionUrl = String(form.get("transcription_url") || "");
        if (!gotranscriptId || !transcriptionUrl) return new Response("ok", { status: 200 });
        const query = database();
        await query`UPDATE transcription_orders SET transcription_url = ${transcriptionUrl}, status = 'completed', callback_received_at = now() WHERE gotranscript_order_id = ${gotranscriptId}`;
      } catch (error) { console.error("Transcription callback error", error); }
      return new Response("ok", { status: 200, headers: { "Content-Type": "text/plain" } });
    },
  }},
});
