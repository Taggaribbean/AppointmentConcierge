import { createFileRoute, Link } from "@tanstack/react-router";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";
export const Route = createFileRoute("/privacy")({
  component: Privacy,
  head: () => ({
    meta: [
      { title: "Privacy Policy | ElevateHUB" },
      { name: "description", content: "Privacy policy di ElevateHUB: quali dati raccogliamo, come li usiamo e i tuoi diritti ai sensi del GDPR." },
      { property: "og:title", content: "Privacy Policy | ElevateHUB" },
      { property: "og:description", content: "Privacy policy di ElevateHUB: quali dati raccogliamo, come li usiamo e i tuoi diritti ai sensi del GDPR." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/privacy" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Privacy Policy | ElevateHUB" },
      { name: "twitter:description", content: "Privacy policy di ElevateHUB: quali dati raccogliamo, come li usiamo e i tuoi diritti ai sensi del GDPR." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/privacy" }],
  }),
});

function Privacy() {
  const { t } = useLang();
  return (
    <SeoMeta path="/privacy" title={t("meta.privacy.title")} description={t("meta.privacy.description")} type="website" />
  );
}
function PrivacyBody() {
  const { t } = useLang();
  const sections = [
    { title: t("privacy.s1.title"), body: t("privacy.s1.body") },
    { title: t("privacy.s2.title"), body: t("privacy.s2.body") },
    { title: t("privacy.s3.title"), body: t("privacy.s3.body") },
    { title: t("privacy.s4.title"), body: t("privacy.s4.body") },
    { title: t("privacy.s5.title"), body: t("privacy.s5.body") },
    { title: t("privacy.s6.title"), body: t("privacy.s6.body") },
  ];
  return (
    <main className="min-h-screen bg-slate-50">
      <section className="bg-slate-900 py-16">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold text-white">{t("privacy.title")}</h1>
          <p className="mt-4 text-lg text-gray-300">{t("privacy.subtitle")}</p>
        </div>
      </section>
      <section className="py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="prose prose-slate max-w-none space-y-6">
            {sections.map((s) => (
              <div key={s.title} className="rounded-2xl bg-white p-8 shadow-sm">
                <h2 className="text-2xl font-bold text-slate-900">{s.title}</h2>
                <p className="mt-4 text-slate-600 leading-relaxed">{s.body}</p>
              </div>
            ))}
            <div className="text-center">
              <Link to="/" className="inline-block rounded-lg bg-amber-500 px-6 py-3 font-bold text-slate-900 hover:bg-amber-400 transition-colors">
                {t("privacy.back")}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
