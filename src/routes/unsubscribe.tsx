import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";

// /unsubscribe — one-click unsubscribe page (GDPR, owner request 13/08/2026).
// Every email footer links here as /unsubscribe?email=xxx; the page calls
// POST /api/unsubscribe automatically on mount, so a single click on the link
// in the email is enough to be removed from all mailing. Also works without a
// query param: the visitor enters their address and clicks the button.
export const Route = createFileRoute("/unsubscribe")({
  component: Unsubscribe,
  head: () => ({
    meta: [
      { title: "Disiscriviti | ElevateHUB" },
      { name: "description", content: "Disiscriviti dalle email di marketing di ElevateHUB e smetti di ricevere la newsletter e i messaggi promozionali." },
      { property: "og:title", content: "Disiscriviti | ElevateHUB" },
      { property: "og:description", content: "Disiscriviti dalle email di marketing di ElevateHUB e smetti di ricevere la newsletter e i messaggi promozionali." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/unsubscribe" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Disiscriviti | ElevateHUB" },
      { name: "twitter:description", content: "Disiscriviti dalle email di marketing di ElevateHUB e smetti di ricevere la newsletter e i messaggi promozionali." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/unsubscribe" }],
  }),
});

type Status = "unsubscribing" | "done" | "error";

function Unsubscribe() {
  const { t } = useLang();
  return (
    <>
      <SeoMeta path="/unsubscribe" title={t("meta.unsubscribe.title")} description={t("meta.unsubscribe.description")} type="website" />
    </>
  );
}
function UnsubscribeInner() {
  const { t } = useLang();
  const search = (typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams());
  const emailParam = (search.get("email") || "").trim();
  const [email, setEmail] = useState(emailParam);
  const [status, setStatus] = useState<Status>(emailParam ? "unsubscribing" : "done");
  const [error, setError] = useState("");
  const ranRef = useRef(false);

  const doUnsubscribe = async (address: string) => {
    setStatus("unsubscribing");
    setError("");
    try {
      const r = await fetch("/api/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: address }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || t("unsub.error"));
      setStatus("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("unsub.error"));
      setStatus("error");
    }
  };

  // One click from the email link: auto-unsubscribe on mount.
  useEffect(() => {
    if (ranRef.current) return;
    if (emailParam) {
      ranRef.current = true;
      void doUnsubscribe(emailParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailParam]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!email) return;
    ranRef.current = true;
    void doUnsubscribe(email.trim());
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <a href="/" className="text-2xl font-bold text-slate-900">
          Elevate<span className="text-amber-500">Hub</span>
        </a>

        {status === "unsubscribing" && (
          <div className="mt-10 text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-amber-200 border-t-amber-500" />
            <h1 className="mt-6 text-2xl font-bold text-slate-900">{t("unsub.title")}</h1>
            <p className="mt-3 text-slate-500">{t("unsub.unsubscribing")}</p>
            {emailParam && <p className="mt-2 break-all text-sm text-slate-400">{emailParam}</p>}
          </div>
        )}

        {status === "done" && (
          <div className="mt-10">
            <p className="text-4xl">✅</p>
            <h1 className="mt-4 text-2xl font-bold text-slate-900">{t("unsub.done")}</h1>
            <p className="mt-3 leading-relaxed text-slate-500">{t("unsub.doneDesc")}</p>
            {emailParam && <p className="mt-2 break-all text-sm text-slate-400">{emailParam}</p>}
            <div className="mt-8">
              <Link
                to="/"
                className="inline-block w-full rounded-xl bg-amber-500 px-5 py-3 text-center font-bold text-slate-900 transition hover:bg-amber-400"
              >
                {t("unsub.back")}
              </Link>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="mt-10">
            <p className="text-4xl">⚠️</p>
            <h1 className="mt-4 text-2xl font-bold text-slate-900">{t("unsub.error")}</h1>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-sm font-semibold text-slate-700">
                {t("unsub.emailLabel")}
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-amber-500"
                />
              </label>
              <button type="submit" className="w-full rounded-xl bg-amber-500 px-5 py-3 font-bold text-slate-900 transition hover:bg-amber-400">
                {t("unsub.submit")}
              </button>
            </form>
            <div className="mt-6 text-center">
              <Link to="/" className="text-sm font-medium text-slate-500 underline underline-offset-2 hover:text-slate-700">
                {t("unsub.back")}
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
