import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useAuth } from "~/lib/auth";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";
export const Route = createFileRoute("/login")({
  component: Login,
  head: () => ({
    meta: [
      { title: "Accedi | ElevateHUB" },
      { name: "description", content: "Accedi a ElevateHUB con la tua email – nessuna password, link magico per accedere ai tuoi corsi e alla dashboard." },
      { property: "og:title", content: "Accedi | ElevateHUB" },
      { property: "og:description", content: "Accedi a ElevateHUB con la tua email – nessuna password, link magico per accedere ai tuoi corsi e alla dashboard." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/login" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Accedi | ElevateHUB" },
      { name: "twitter:description", content: "Accedi a ElevateHUB con la tua email – nessuna password, link magico per accedere ai tuoi corsi e alla dashboard." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/login" }],
  }),
});

function Login() {
  const { sendMagicLink } = useAuth();
  const { t } = useLang();
  return (
    <>
      <SeoMeta path="/login" title={t("meta.login.title")} description={t("meta.login.description")} type="website" />
    </>
  );
}
function LoginInner() {
  const { sendMagicLink } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email) return;
    await sendMagicLink(email, marketingConsent);
    setSent(true);
    setTimeout(() => void navigate({ to: "/dashboard" }), 500);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <a href="/" className="text-2xl font-bold text-slate-900">
          Elevate<span className="text-amber-500">Hub</span>
        </a>
        <p className="mt-10 text-sm font-semibold uppercase tracking-widest text-amber-500">
          {t("login.brandTag")}
        </p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">{t("login.welcome")}</h1>
        <p className="mt-3 text-slate-500">{t("login.subtitle")}</p>
        <form onSubmit={submit} className="mt-8 space-y-4">
          <label className="block text-sm font-semibold text-slate-700">
            {t("login.emailLabel")}
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("login.emailPlaceholder")}
              className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-amber-500"
            />
          </label>
          {/* GDPR: marketing consent is an explicit, never pre-checked opt-in.
              Functional emails (access, course materials, course follow-up) are
              sent regardless; marketing emails only with this consent. */}
          <label className="flex items-start gap-2.5 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={marketingConsent}
              onChange={(e) => setMarketingConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-amber-500"
            />
            <span>
              {t("login.marketing")}{" "}
              <a href="/privacy" className="font-medium text-amber-600 underline underline-offset-2 hover:text-amber-700">
                {t("login.privacyLink")}
              </a>
            </span>
          </label>
          <button className="w-full rounded-xl bg-amber-500 px-5 py-3 font-bold text-white transition hover:bg-amber-600">
            {sent ? t("login.sent") : t("login.send")}
          </button>
        </form>
      </div>
    </main>
  );
}
