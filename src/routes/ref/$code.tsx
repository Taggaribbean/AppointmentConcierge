import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/ref/$code")({
  component: RefPage,
});

function RefPage() {
  const { code } = Route.useParams();

  useEffect(() => {
    // Record click via API
    fetch("/api/referral/click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    }).catch(() => {});

    // Set cookie and redirect
    document.cookie = `ref_code=${encodeURIComponent(code)}; path=/; max-age=2592000; SameSite=Lax`;

    const timer = setTimeout(() => {
      window.location.href = "/";
    }, 200);

    return () => clearTimeout(timer);
  }, [code]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900">
      <div className="text-center">
        <p className="text-2xl font-bold text-white">
          Elevate<span className="text-amber-500">Hub</span>
        </p>
        <div className="mt-6 flex justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
        </div>
        <p className="mt-4 text-gray-300">Redirecting you...</p>
      </div>
    </div>
  );
}
