import { useCallback, useEffect, useState } from "react";

/**
 * Shared PWA install state for Elevate Hub.
 *
 * Every install surface (student dashboard banner, navbar icon, homepage
 * strip, transcription banner) uses this hook so the behaviour is consistent:
 * - only prompts when the browser actually fires `beforeinstallprompt`
 *   (Chrome/Edge/Android/desktop);
 * - never shows anything once the app is installed (standalone mode);
 * - never shows anything on browsers that don't support installation;
 * - exposes `isIOS` so callers can render manual "Add to Home Screen"
 *   instructions on iOS Safari (which never fires `beforeinstallprompt`);
 * - dismissal is persisted per surface via a `localStorage` key.
 *
 * The `beforeinstallprompt` event is also captured at module scope on first
 * import, so it is never missed even if a component mounts after the browser
 * fired it.
 */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/* Module-level capture of the install prompt (client only). */
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedAtLoad: boolean | null = null;
let listenersReady = false;

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari exposes navigator.standalone
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/** True on iOS Safari / iOS WebViews (never fires beforeinstallprompt). */
export function isIOSDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ reports as MacIntel but has a touchscreen.
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

/** True on desktop PCs (Windows/Mac/Linux): fine pointer + wide screen. SSR-safe. */
export function isDesktopDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  // iPads with a mouse report a fine pointer too — they stay on the iOS guide.
  if (isIOSDevice()) return false;
  const finePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: fine)").matches;
  const wideScreen =
    typeof window.innerWidth === "number" && window.innerWidth >= 1024;
  return finePointer && wideScreen;
}

function ensureListeners(): void {
  if (listenersReady || typeof window === "undefined") return;
  listenersReady = true;
  installedAtLoad = isStandalone();
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedAtLoad = true;
  });
}

function readDismissed(key?: string): boolean {
  if (!key || typeof window === "undefined") return false;
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

/**
 * @param dismissKey unique localStorage key for this surface's dismissal
 *   (e.g. "elevate_install_dismiss_student"). Omit to never persist dismissal.
 */
export function usePwaInstall(dismissKey?: string) {
  ensureListeners();

  const [installed, setInstalled] = useState<boolean>(() => installedAtLoad ?? isStandalone());
  const [canPrompt, setCanPrompt] = useState<boolean>(deferredPrompt !== null);
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed(dismissKey));

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      setCanPrompt(true);
    };
    const onInstalled = () => {
      deferredPrompt = null;
      installedAtLoad = true;
      setInstalled(true);
      setCanPrompt(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = useCallback(() => {
    setDismissed(true);
    if (dismissKey) {
      try {
        localStorage.setItem(dismissKey, "1");
      } catch {
        /* storage unavailable — in-memory dismissal only */
      }
    }
  }, [dismissKey]);

  /** Triggers the native install prompt. Resolves with the user's choice. */
  const install = useCallback(async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    const prompt = deferredPrompt;
    if (!prompt) return "unavailable";
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      deferredPrompt = null;
      setCanPrompt(false);
      if (choice.outcome === "accepted") {
        installedAtLoad = true;
        setInstalled(true);
      }
      return choice.outcome;
    } catch {
      return "unavailable";
    }
  }, []);

  return {
    /** True when the browser supports and can currently show the install prompt. */
    canInstall: canPrompt && !installed,
    /** True once the app is running installed (standalone) or was installed. */
    installed,
    /** True on iOS Safari / WebViews (install via "Add to Home Screen" only). */
    isIOS: isIOSDevice(),
    /** True when this surface's dismissal flag is set in localStorage. */
    dismissed,
    dismiss,
    install,
  };
}
