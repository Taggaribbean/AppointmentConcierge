const COOKIE_NAME = "eh_ab_variant";
const COOKIE_DAYS = 30;

/**
 * Get the current A/B test variant for a visitor.
 * Assigns variant A or B (50/50) if none exists yet.
 * Returns the variant ("A" | "B").
 */
export function getABVariant(): "A" | "B" {
  if (typeof document === "undefined") return "A"; // SSR default

  const existing = getCookie(COOKIE_NAME);
  if (existing === "A" || existing === "B") return existing;

  const variant: "A" | "B" = Math.random() < 0.5 ? "A" : "B";
  setCookie(COOKIE_NAME, variant, COOKIE_DAYS);
  return variant;
}

/**
 * Track an A/B test event by sending it to the server.
 */
export function trackABEvent(action: string, sessionId?: string) {
  if (typeof document === "undefined") return;
  const variant = getABVariant();
  const sid = sessionId || getOrCreateSessionId();
  fetch("/api/ab-test/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ variant, action, session_id: sid }),
  }).catch(() => {});
}

function getOrCreateSessionId(): string {
  const key = "eh_session_id";
  let sid = getCookie(key);
  if (!sid) {
    sid = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
    setCookie(key, sid, 1);
  }
  return sid;
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function setCookie(name: string, value: string, days: number) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${days * 86400}; SameSite=Lax; expires=${expires}`;
}
