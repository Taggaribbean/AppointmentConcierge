const ENDPOINT = "https://gotranscript.com/api/v4/transcriptions";
/** Public origin of this site. GoTranscript must be able to reach the callback
 *  and the audio file URLs, so we can't use localhost — the preview proxy masks
 *  the host header. Override with PUBLIC_BASE_URL when deploying elsewhere. */
export function publicBaseUrl() {
  return process.env.PUBLIC_BASE_URL ?? "https://site-phi-six-14.vercel.app";
}

export type TranscriptionInput = {
  file_url: string; language: string; turnaround_time?: string; text_format?: string;
  speakers?: string; comment?: string; callback_url?: string; mode?: "test" | "live";
};

export function isTestMode() {
  const key = process.env.GOTRANSCRIPT_API_KEY;
  return !key || key.startsWith("test_");
}

export async function createTranscription(input: TranscriptionInput) {
  const key = process.env.GOTRANSCRIPT_API_KEY;
  if (!key) throw new Error("GOTRANSCRIPT_API_KEY is not configured");
  const mode = isTestMode() ? "test" : (input.mode ?? "test");
  const params = new URLSearchParams({ api_token: key, url: input.file_url, language: input.language, mode });
  if (input.turnaround_time) params.set("turnaround_time", input.turnaround_time);
  if (input.text_format) params.set("text_format", input.text_format);
  if (input.speakers) params.set("number_of_speakers", input.speakers);
  if (input.comment) params.set("comment", input.comment);
  if (input.callback_url) params.set("callback_url", input.callback_url);
  const response = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: params });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || data?.error || `GoTranscript returned ${response.status}`);
  return data;
}
