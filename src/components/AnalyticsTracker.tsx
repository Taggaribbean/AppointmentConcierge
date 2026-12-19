import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";

/**
 * AnalyticsTracker — anonymous, GDPR-friendly page-view tracking.
 *
 * - Mounted once in the root layout; fires on first mount and on every
 *   client-side route change (pathname from TanStack Router).
 * - visitor_id: anonymous UUID kept in localStorage (`elevate_visitor_id`),
 *   generated with crypto.randomUUID() when absent. NO cookies, NO IP, NO email.
 * - Excludes /admin*, /dashboard*, /api* (admin and internal traffic).
 * - Fire-and-forget: sends POST /api/track, silently swallows every error,
 *   never blocks or delays the UI.
 */
const VISITOR_KEY = "elevate_visitor_id";
const SEND_DELAY_MS = 500; // small debounce to avoid the initial mount rush

function isTrackable(pathname: string): boolean {
  return (
    pathname.startsWith("/") &&
    !pathname.startsWith("/admin") &&
    !pathname.startsWith("/dashboard") &&
    !pathname.startsWith("/api")
  );
}

function getVisitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id || id.length > 64) {
      id = (crypto.randomUUID?.() ?? `v-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    // localStorage unavailable (private mode / blocked) — fall back to an
    // in-memory id so tracking still works for this page view.
    return `v-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export function AnalyticsTracker() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const lastSent = useRef<string>("");
  const referrerRef = useRef<string>("");
  const uaRef = useRef<string>("");

  // Capture referrer + user agent once (client-only).
  if (referrerRef.current === "" && typeof window !== "undefined") {
    referrerRef.current = document.referrer || "";
    uaRef.current = navigator.userAgent || "";
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isTrackable(pathname)) return;
    // Dedupe: don't re-send the same path twice in a row (e.g. hydration
    // double-mounts or re-renders that keep the same pathname).
    if (lastSent.current === pathname) return;
    lastSent.current = pathname;

    const visitorId = getVisitorId();
    const payload = {
      visitor_id: visitorId,
      path: pathname,
      referrer: referrerRef.current,
      user_agent: uaRef.current,
    };

    const timer = setTimeout(() => {
      try {
        fetch("/api/track", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true, // survives page unloads during SPA navigation
        }).catch(() => {
          /* silent — analytics must never break the page */
        });
      } catch {
        /* silent */
      }
    }, SEND_DELAY_MS);

    return () => clearTimeout(timer);
  }, [pathname]);

  return null;
}
