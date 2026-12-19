import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import appCss from "~/styles/app.css?url";
import { AuthProvider } from "~/lib/auth";
import { LanguageProvider } from "~/lib/i18n";
import PrivacyConsent from "~/components/PrivacyConsent";
import CookieBanner from "~/components/CookieBanner";
import { AnalyticsTracker } from "~/components/AnalyticsTracker";
import { FacebookPixel } from "~/components/FacebookPixel";
import { useEffect } from "react";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Elevate Hub – Learn. Work. Earn." },
      { name: "description", content: "Elevate Hub: digital training, AI job board, transcription services and referral programs in one hub." },
      // Open Graph
      { property: "og:title", content: "Elevate Hub – Learn. Work. Earn." },
      { property: "og:description", content: "Elevate Hub: digital training, AI job board, transcription services and referral programs in one hub." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app" },
      { property: "og:site_name", content: "Elevate Hub" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      // Twitter Card
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Elevate Hub – Learn. Work. Earn." },
      { name: "twitter:description", content: "Elevate Hub: digital training, AI job board, transcription services and referral programs in one hub." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "theme-color", content: "#f59e0b" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "ElevateHub" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.json" },
      { rel: "icon", href: "/images/logo.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/images/logo.png" },
    ],
  }),
  notFoundComponent: () => <div>Page not found</div>,
  errorComponent: ({ error }) => (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900 text-2xl font-black text-amber-500">
        EH
      </div>
      <h1 className="mt-6 text-2xl font-bold text-slate-900">
        Elevate<span className="text-amber-500">Hub</span>
      </h1>
      <p className="mt-3 max-w-md text-slate-600">
        Si è verificato un errore durante il caricamento di questa pagina.
        <br />
        Something went wrong while loading this page.
      </p>
      {error instanceof Error && error.message ? (
        <p className="mt-2 max-w-md truncate rounded-lg bg-slate-100 px-3 py-1 text-xs text-slate-400">{error.message}</p>
      ) : null}
      <button
        onClick={() => window.location.reload()}
        className="mt-6 rounded-xl bg-amber-500 px-6 py-3 font-bold text-slate-900 hover:bg-amber-600"
      >
        Ricarica / Reload
      </button>
    </div>
  ),
  component: RootComponent,
});

function RootComponent() {
  // Register the service worker for PWA install + offline support (client-side only).
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.error("Service worker registration failed", err);
      });
    }
  }, []);

  return (
    <RootDocument>
      <LanguageProvider>
        <AuthProvider>
          <PrivacyConsent />
          <CookieBanner />
          <AnalyticsTracker />
          <FacebookPixel />
          <Outlet />
        </AuthProvider>
      </LanguageProvider>
    </RootDocument>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
