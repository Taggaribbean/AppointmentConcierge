import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";
import { Navbar, Footer } from "~/components/LandingShared";
import type { PublicJob } from "~/components/LandingShared";

export const Route = createFileRoute("/opportunita")({
  component: OpportunitaPage,
  head: () => ({
    meta: [
      { title: "Opportunità di guadagno online | ElevateHUB" },
      { name: "description", content: "Opportunità verificate di guadagno online: addestramento AI, sondaggi retribuiti, rendite passive. Trova la tua seconda entrata da casa." },
      { property: "og:title", content: "Opportunità di guadagno online | ElevateHUB" },
      { property: "og:description", content: "Opportunità verificate di guadagno online: addestramento AI, sondaggi retribuiti, rendite passive. Trova la tua seconda entrata da casa." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/opportunita" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/uploads/referral-hero.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Opportunità di guadagno online | ElevateHUB" },
      { name: "twitter:description", content: "Opportunità verificate di guadagno online: addestramento AI, sondaggi retribuiti, rendite passive. Trova la tua seconda entrata da casa." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/uploads/referral-hero.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/opportunita" }],
  }),
});

const HERO_IMAGE = "/uploads/referral-hero.png";

const BENEFIT_LIST = ["opp.list.1", "opp.list.2", "opp.list.3", "opp.list.4"];

/** Hero — dark background, /sales style, with the owner's portrait image. */
function Hero() {
  const { t } = useLang();
  return (
    <section className="relative overflow-hidden bg-slate-950 pt-28 pb-16 sm:pb-20">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-amber-500/15 blur-3xl" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div>
          <span className="inline-block rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-amber-400">
            Online Earning
          </span>
          <h1 className="mt-6 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
            {t("opp.hero.title")}
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-slate-300 sm:text-xl">
            {t("opp.hero.subtitle")}
          </p>
          <div className="mt-8">
            <a
              href="#opportunita"
              className="inline-flex items-center justify-center rounded-xl bg-amber-500 px-9 py-4 text-base font-extrabold text-slate-900 shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-amber-400"
            >
              {t("opp.hero.cta")}
            </a>
          </div>
        </div>
        <div className="mx-auto w-full max-w-md">
          <img
            src={HERO_IMAGE}
            alt={t("opp.meta.title")}
            width={896}
            height={1200}
            loading="eager"
            className="w-full rounded-2xl border border-amber-500/30 shadow-2xl shadow-amber-900/40"
          />
        </div>
      </div>
    </section>
  );
}

/** Lista opportunità — legge da GET /api/jobs (automazione admin). */
function OpportunityList() {
  const { t } = useLang();
  const [jobs, setJobs] = useState<PublicJob[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/jobs")
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setJobs(Array.isArray(d.jobs) ? d.jobs : []);
      })
      .catch(() => {
        if (!cancelled) setJobs([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section id="opportunita" className="scroll-mt-20 bg-slate-50 py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {t("opp.section.title")}
          </h2>
        </div>

        <div className="mt-12">
          {jobs === null ? (
            <div className="grid gap-6 sm:grid-cols-2">
              {[1, 2].map((n) => (
                <div key={n} className="h-56 animate-pulse rounded-2xl border border-gray-200 bg-white p-8">
                  <div className="h-6 w-2/3 rounded bg-gray-200" />
                  <div className="mt-5 h-4 w-full rounded bg-gray-100" />
                  <div className="mt-3 h-4 w-5/6 rounded bg-gray-100" />
                  <div className="mt-6 h-10 w-32 rounded bg-amber-100" />
                </div>
              ))}
              <p className="sr-only">{t("opp.loading")}</p>
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center">
              <p className="text-lg font-semibold text-slate-600">{t("opp.empty")}</p>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2">
              {jobs.map((job) => (
                <div key={job.id ?? job.title} className="flex flex-col rounded-2xl border border-gray-200 bg-white p-8 shadow-sm transition-all hover:shadow-md">
                  {job.image_url && (
                    <div className="-mx-8 -mt-8 mb-6 overflow-hidden rounded-t-2xl">
                      <img
                        src={job.image_url}
                        alt={job.title}
                        loading="lazy"
                        className="h-40 w-full object-cover"
                      />
                    </div>
                  )}
                  <p className="mb-1 inline-flex w-fit items-center rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-700">
                    {job.company}
                  </p>
                  <h3 className="mb-2 mt-2 text-xl font-semibold text-slate-900">{job.title}</h3>
                  <p className="mb-4 leading-relaxed text-slate-600">{job.description}</p>
                  {Array.isArray(job.perks) && job.perks.length > 0 && (
                    <div className="mb-6 flex flex-wrap gap-2">
                      {job.perks.map((perk) => (
                        <span key={perk} className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                          {perk}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-auto">
                    <a
                      href={job.referral_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white shadow transition-all hover:-translate-y-0.5 hover:bg-amber-500 hover:text-slate-900"
                    >
                      {t("opp.apply")}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Sezione testo persuasivo (testo esatto owner, formato con titoli/paragrafi). */
function Persuasive() {
  const { t } = useLang();
  return (
    <section className="bg-white py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          {t("opp.benefit.title")}
        </h2>
        <p className="mt-6 text-lg leading-relaxed text-slate-600">{t("opp.benefit.p1")}</p>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">{t("opp.benefit.p2")}</p>

        <ul className="mt-8 space-y-5">
          {BENEFIT_LIST.map((k) => (
            <li key={k} className="flex items-start gap-3">
              <span className="text-2xl leading-none">{k.includes("list.1") ? "🤖" : k.includes("list.2") ? "📊" : k.includes("list.3") ? "💰" : "✨"}</span>
              <h3 className="text-lg font-bold leading-snug text-slate-800">{t(k)}</h3>
            </li>
          ))}
        </ul>

        <div className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-8">
          <h3 className="text-xl font-extrabold text-slate-900">{t("opp.why.title")}</h3>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">{t("opp.why.p")}</p>
        </div>

        <div className="mt-8">
          <h3 className="text-2xl font-extrabold text-slate-900">{t("opp.share.title")}</h3>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">{t("opp.share.p")}</p>
        </div>

        <p className="mt-10 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-base leading-relaxed text-slate-700">
          {t("opp.affiliate.note")}
        </p>

        <div className="mt-10 rounded-2xl border-2 border-amber-400 bg-slate-950 p-8 text-center shadow-lg">
          <p className="text-xl font-extrabold text-white sm:text-2xl">{t("opp.final.cta")}</p>
        </div>
      </div>
    </section>
  );
}

function OpportunitaPage() {
  const { t } = useLang();
  return (
    <>
      <SeoMeta path="/opportunita" title={t("opp.meta.title")} description={t("opp.meta.description")} type="website" image={HERO_IMAGE} />
      <Navbar />
      <main className="min-h-screen bg-white">
        <Hero />
        <OpportunityList />
        <Persuasive />
      </main>
      <Footer />
    </>
  );
}
