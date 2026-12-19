/**
 * facebookPixel.ts — Facebook Pixel (Meta) remarketing base setup.
 *
 * - Single source of truth for the Pixel ID (easy to find/change).
 * - `loadFacebookPixel()` injects the standard Meta base snippet exactly once
 *   (idempotent) and eagerly queues events fired before the network script loads.
 * - Exposes small fire-and-forget wrappers used by the app:
 *     trackPageView()       — fires a `PageView` (one per route, see component)
 *     trackViewContent(...) — fires the course `ViewContent` event
 * - Grayed-safe in SSR: every function no-ops when `window` is undefined, so
 *   importing this module never breaks server rendering.
 *
 * The React companion component is `src/components/FacebookPixel.tsx`, mounted
 * in the root layout; it loads the snippet and fires PageView on every SPA route
 * change, mirroring the existing AnalyticsTracker pattern.
 */

export const FB_PIXEL_ID = "2154894291726283";

type FbqFn = (command: string, ...args: any[]) => void;

/** meta-pixel defined helper (queue + call method, same shape as Meta's snippet). */
declare global {
  interface Window {
    fbq?: FbqFn & { callMethod?: (...args: any[]) => void; queue?: any[] };
    _fbq?: any;
  }
}

let loaded = false;

/** Inject Meta's base snippet + init once. Safe to call multiple times. */
export function loadFacebookPixel(): void {
  if (typeof window === "undefined") return;
  if (loaded) return;
  loaded = true;

  const w = window as any;
  const doc = document;

  // fbq function that queues calls until the network script is ready.
  const fbq = function (this: any) {
    if (w.fbq?.callMethod) {
      w.fbq.callMethod.apply(w.fbq, arguments);
    } else if (w._fbq) {
      w._fbq.queue.push(arguments);
    }
  } as FbqFn;
  if (!w._fbq) w._fbq = fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  w.fbq = fbq;

  const script = doc.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  const first = doc.getElementsByTagName("script")[0];
  if (first?.parentNode) first.parentNode.insertBefore(script, first);

  w._fbq.push(["init", FB_PIXEL_ID]);
  // NOTE: the first PageView is fired by the app's route tracker (see component),
  // not here, so we don't double-count the initial page.
}

/** Safe wrapper around window.fbq(track, ...) — no-ops if pixel never loaded. */
export function trackFbq(eventName: string, params?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const w = window as any;
  if (!w.fbq) return;
  try {
    w.fbq("track", eventName, params ?? {});
  } catch {
    /* analytics must never break the page */
  }
}

/** Fires a `PageView` event. */
export function trackPageView(): void {
  trackFbq("PageView");
}

/** Fires the course `ViewContent` event used for remarketing audiences. */
export function trackViewContent(courseId: string, title: string, priceEuros: number): void {
  trackFbq("ViewContent", {
    content_type: "course",
    content_name: title,
    content_ids: [courseId],
    value: priceEuros,
    currency: "EUR",
  });
}
