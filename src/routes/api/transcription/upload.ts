import { createFileRoute } from "@tanstack/react-router";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { sql as database } from "~/db";
import { publicBaseUrl } from "~/lib/transcription";

const MAX_SIZE = 100 * 1024 * 1024; // 100 MB

// Allowed audio types. MediaRecorder produces audio/webm (or audio/mp4 on
// Safari); uploads may also be mp3/wav/m4a/ogg.
const EXT_BY_MIME: Record<string, string> = {
  "audio/webm": "webm",
  "video/webm": "webm",
  "audio/ogg": "ogg",
  "application/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/mp4": "m4a",
  "video/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "m4a",
  "audio/aiff": "aiff",
  "audio/x-aiff": "aiff",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
};
const ALLOWED_EXT = new Set(["webm", "mp3", "wav", "m4a", "ogg", "aac", "aiff", "flac", "mp4"]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Route = createFileRoute("/api/transcription/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const data = await request.formData();
          const file = data.get("file");
          const email = String(data.get("email") || "").trim().toLowerCase();
          if (!(file instanceof File)) return Response.json({ error: "A valid audio file is required" }, { status: 400 });
          if (!email || !emailPattern.test(email)) return Response.json({ error: "A valid email is required" }, { status: 400 });
          if (file.size === 0) return Response.json({ error: "The audio file is empty" }, { status: 400 });
          if (file.size > MAX_SIZE) return Response.json({ error: "File is too large (maximum 100MB)" }, { status: 413 });

          const mime = (file.type || "").toLowerCase();
          let ext = EXT_BY_MIME[mime];
          if (!ext) {
            const original = file.name.toLowerCase();
            ext = original.split(".").pop() || "";
          }
          if (!ALLOWED_EXT.has(ext)) {
            return Response.json({ error: `File type not supported (${mime || "unknown"}) — use MP3, WAV, M4A, WebM or OGG` }, { status: 400 });
          }

          const filename = `${crypto.randomUUID()}.${ext}`;
          const directory = join(process.cwd(), "public", "uploads");
          await mkdir(directory, { recursive: true });
          await writeFile(join(directory, filename), Buffer.from(await file.arrayBuffer()));

          const fileUrl = `/uploads/${filename}`;
          const name = String(data.get("name") || "").trim().slice(0, 120) || null;
          const language = String(data.get("language") || "english").trim();
          const turnaroundTime = String(data.get("turnaround_time") || "5_days").trim();
          const textFormat = String(data.get("text_format") || "clean_verbatim").trim();
          const speakers = String(data.get("speakers") || "1_or_2").trim();
          const comment = String(data.get("comment") || "").trim().slice(0, 500) || null;

          // Optional linkage to a logged-in user: use the user_id sent by the
          // client, or derive it from the email if a matching account exists.
          const query = database();
          const requestedUserId = String(data.get("user_id") || "").trim();
          let userId: string | null = requestedUserId || null;
          if (!userId) {
            const users = await query`SELECT id FROM users WHERE lower(email) = lower(${email}) LIMIT 1`;
            if (users.length) userId = String(users[0].id);
          }

          const rows = await query`
            INSERT INTO transcription_orders
              (customer_email, customer_name, file_url, language, turnaround_time, text_format, number_of_speakers, comment, status, user_id)
            VALUES
              (${email}, ${name}, ${fileUrl}, ${language}, ${turnaroundTime}, ${textFormat}, ${speakers}, ${comment}, 'quoted', ${userId ?? null})
            RETURNING id, status, created_at`;

          return Response.json({
            order_id: rows[0].id,
            status: rows[0].status,
            file_url: fileUrl,
            public_url: `${publicBaseUrl()}${fileUrl}`,
            created_at: rows[0].created_at,
          });
        } catch (error) {
          console.error("Transcription upload error", error);
          return Response.json({ error: error instanceof Error ? error.message : "Unable to upload audio" }, { status: 500 });
        }
      },
    },
  },
});
