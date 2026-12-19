import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";
import { Navbar, Footer } from "~/components/LandingShared";
import { DONATION_LINK } from "~/lib/payments";

export const Route = createFileRoute("/pittore")({
  component: PittorePage,
  head: () => ({
    meta: [
      { title: "Nerio Vela – Opere e Arte" },
      { name: "description", content: "Le opere del pittore Nerio Vela: originali, stampe su tela e poster disponibili all'acquisto." },
      { property: "og:title", content: "Nerio Vela – Opere e Arte" },
      { property: "og:description", content: "Le opere del pittore Nerio Vela: originali, stampe su tela e poster disponibili all'acquisto." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/pittore" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Nerio Vela – Opere e Arte" },
      { name: "twitter:description", content: "Le opere del pittore Nerio Vela: originali, stampe su tela e poster disponibili all'acquisto." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/pittore" }],
  }),
});

type PublicPainting = {
  id: string; title: string; description: string | null; image_url: string | null;
  price_original_cents: number | null; price_canvas_cents: number | null; price_poster_cents: number | null;
  pa_link: string | null; canvas_link: string | null; poster_link: string | null;
  delivery_time: string | null;
};

function fmtEuro(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  return `€${(cents / 100).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
// Strip the trailing "0" from integer euro values for cleaner display (e.g. €200).
function fmtPrice(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  const v = cents / 100;
  return `€${Number.isInteger(v) ? v : v.toFixed(2)}`;
}

function Hero() {
  const { t } = useLang();
  return (
    <section className="relative overflow-hidden bg-slate-950 pt-28 pb-20">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[46rem] -translate-x-1/2 rounded-full bg-amber-500/15 blur-3xl" />
      <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-amber-400">{t("pittore.hero.eyebrow")}</p>
        <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
          {t("pittore.hero.title")}
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-300 sm:text-xl">
          {t("pittore.hero.subtitle")}
        </p>
      </div>
    </section>
  );
}

function Gallery() {
  const { t } = useLang();
  const [paintings, setPaintings] = useState<PublicPainting[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/paintings")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setPaintings(Array.isArray(d.paintings) ? d.paintings : []);
      })
      .catch(() => {
        if (!cancelled) setPaintings([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const buyButton = (labelKey: string, link: string | null | undefined) => {
    const label = t(labelKey);
    if (link && link.trim()) {
      return (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-900 transition-all hover:-translate-y-0.5 hover:bg-amber-400"
        >
          {label}
        </a>
      );
    }
    return (
      <span className="inline-block w-full cursor-not-allowed rounded-lg border border-dashed border-gray-400 px-4 py-2.5 text-sm font-semibold text-slate-400">
        {t("pittore.comingSoon")}
      </span>
    );
  };

  return (
    <section className="bg-slate-50 py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {t("pittore.gallery.title")}
          </h2>
          <p className="mt-4 text-lg text-slate-600">{t("pittore.gallery.subtitle")}</p>
        </div>
        {paintings === null ? (
          <p className="py-16 text-center text-slate-500">{t("pittore.gallery.loading")}</p>
        ) : paintings.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center text-lg text-slate-600">
            {t("pittore.gallery.empty")}
          </p>
        ) : (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {paintings.map((p) => (
              <div key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-all hover:shadow-lg">
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.title} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-4xl">🖼️</div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-xl font-bold text-slate-900">{p.title}</h3>
                  {p.description && <p className="mt-2 line-clamp-3 leading-relaxed text-slate-600">{p.description}</p>}
                  <div className="mt-4 space-y-2 border-t border-gray-100 pt-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t("pittore.price.original")}</span>
                      <span className="font-bold text-slate-900">{fmtPrice(p.price_original_cents)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t("pittore.price.canvas")}</span>
                      <span className="font-bold text-slate-900">{fmtPrice(p.price_canvas_cents)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t("pittore.price.poster")}</span>
                      <span className="font-bold text-slate-900">{fmtPrice(p.price_poster_cents)}</span>
                    </div>
                  </div>
                  {p.delivery_time && (
                    <p className="mt-3 text-xs text-slate-400">🕑 {p.delivery_time}</p>
                  )}
                  <div className="mt-5 grid gap-2">
                    {buyButton("pittore.buyOriginal", p.pa_link)}
                    {buyButton("pittore.buyCanvas", p.canvas_link)}
                    {buyButton("pittore.buyPoster", p.poster_link)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Support() {
  const { t } = useLang();
  return (
    <section className="bg-slate-950 py-24">
      <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
        <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          {t("pittore.support.title")}
        </h2>
        <p className="mt-6 text-lg leading-relaxed text-slate-300">{t("pittore.support.text")}</p>
        {DONATION_LINK && DONATION_LINK.trim() ? (
          <a
            href={DONATION_LINK}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-10 inline-flex items-center justify-center rounded-xl bg-amber-500 px-10 py-4 text-base font-extrabold text-slate-900 shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-amber-400"
          >
            {t("pittore.support.cta")}
          </a>
        ) : null}
      </div>
    </section>
  );
}

function PittorePage() {
  const { t } = useLang();
  return (
    <>
      <SeoMeta path="/pittore" title={t("pittore.meta.title")} description={t("pittore.meta.description")} type="website" />
      <Navbar />
      <main className="min-h-screen bg-slate-50">
        <Hero />
        <Gallery />
        <Support />
      </main>
      <Footer />
    </>
  );
}
