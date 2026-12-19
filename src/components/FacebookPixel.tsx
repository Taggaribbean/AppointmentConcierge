import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { loadFacebookPixel, trackPageView } from "~/lib/facebookPixel";

/**
 * FacebookPixel — client-side Meta remarketing pixel.
 *
 * - Mounted once in the root layout (`__root.tsx`), mirrors the existing
 *   AnalyticsTracker pattern.
 * - On first mount (client only) it injects the Meta base snippet + init.
 * - Fires `PageView` on the initial page (handled by loadFacebookPixel timing)
 *   and on every TanStack SPA route change, with a dedupe ref so the exact same
 *   route is never double-counted (hydration / re-renders).
 * - Fires only on trackable public routes (same exclusions as AnalyticsTracker).
 * - Never blocks the UI — everything is fire-and-forget and silently swallowed.
 */
function isTrackable(pathname: string): boolean {
  return (
    pathname.startsWith("/") &&
    !pathname.startsWith("/admin") &&
    !pathname.startsWith("/dashboard") &&
    !pathname.startsWith("/api")
  );
}

export function FacebookPixel() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const lastSent = useRef<string>("");

  useEffect(() => {
    // Client-side only.
    if (typeof window === "undefined") return;
    // Load the base snippet + init the pixel once (idempotent).
    loadFacebookPixel();
    if (!isTrackable(pathname)) return;
    // Dedupe: don't re-send the same path twice in a row (hydration double-mount
    // or re-renders that keep the same pathname).
    if (lastSent.current === pathname) return;
    lastSent.current = pathname;
    trackPageView();
  }, [pathname]);

  return null;
}
