import { createFileRoute } from "@tanstack/react-router";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";
import { Navbar, Footer, Section, StepIcon } from "~/components/LandingShared";

export const Route = createFileRoute("/referral")({
  component: ReferralPage,
  head: () => ({
    meta: [
      { title: "Programma Referral – Guadagna con ElevateHUB" },
      { name: "description", content: "Come funziona il programma referral ElevateHUB: condividi il tuo codice, guadagna il 10% per ogni vendita confermata e offri il 20% di sconto." },
      { property: "og:title", content: "Programma Referral – Guadagna con ElevateHUB" },
      { property: "og:description", content: "Come funziona il programma referral ElevateHUB: condividi il tuo codice, guadagna il 10% per ogni vendita confermata e offri il 20% di sconto." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/referral" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Programma Referral – Guadagna con ElevateHUB" },
      { name: "twitter:description", content: "Come funziona il programma referral ElevateHUB: condividi il tuo codice, guadagna il 10% per ogni vendita confermata e offri il 20% di sconto." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/referral" }],
  }),
});

/* ------------------------------------------------------------------ */
/*  Hero                                                              */
/* ------------------------------------------------------------------ */

function ReferralHero() {
  const { t } = useLang();
  return (
    <section className="flex items-center bg-slate-900 pt-16">
      <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-amber-500">
            {t("refpage.eyebrow")}
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            {t("refpage.title")}
          </h1>
          <p className="mt-6 text-xl leading-relaxed text-gray-300">
            {t("refpage.subtitle")}
          </p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  How it works (3 steps)                                            */
/* ------------------------------------------------------------------ */

const STEPS = [
  { titleKey: "refpage.step1.title", descKey: "refpage.step1.desc" },
  { titleKey: "refpage.step2.title", descKey: "refpage.step2.desc" },
  { titleKey: "refpage.step3.title", descKey: "refpage.step3.desc" },
];

function HowItWorks() {
  const { t } = useLang();
  return (
    <Section bg="gray">
      <h2 className="mb-10 text-center text-3xl font-extrabold text-slate-900">
        {t("refpage.eyebrow")}
      </h2>
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((step, i) => (
          <div
            key={step.titleKey}
            className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm"
          >
            <div className="mx-auto mb-4 flex items-center justify-center">
              <StepIcon num={i + 1} />
            </div>
            <h3 className="mb-2 text-lg font-semibold text-slate-900">{t(step.titleKey)}</h3>
            <p className="leading-relaxed text-slate-600">{t(step.descKey)}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  What the buyer gets (20% off) + referrer reward                    */
/* ------------------------------------------------------------------ */

function BuyerBenefit() {
  const { t } = useLang();
  return (
    <Section bg="white">
      <h2 className="mb-3 text-center text-3xl font-extrabold text-slate-900">
        {t("refpage.buyer.title")}
      </h2>
      <p className="mx-auto mb-10 max-w-2xl text-center leading-relaxed text-slate-600">
        {t("refpage.step3.desc")}
      </p>
      <div className="mx-auto grid max-w-4xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-amber-700">🥈 Silver</p>
          <p className="mt-2 font-medium text-slate-800">{t("refpage.buyer.silver")}</p>
          <p className="mt-3 text-sm text-slate-600">→ €16</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-amber-700">🥉 Bronze</p>
          <p className="mt-2 font-medium text-slate-800">{t("refpage.buyer.bronze")}</p>
          <p className="mt-3 text-sm text-slate-600">→ €6.40</p>
        </div>
        <div className="rounded-2xl border border-violet-200 bg-violet-50 p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-violet-700">💎 Platinum</p>
          <p className="mt-2 font-medium text-slate-800">{t("refpage.buyer.platinum")}</p>
          <p className="mt-3 text-sm text-slate-600">→ €35</p>
        </div>
      </div>

      {/* Buyer benefit highlight (owner request, 12/08): whoever uses a referral code gets 20% off */}
      <p className="mx-auto mt-8 max-w-3xl rounded-2xl border border-amber-300 bg-amber-50 px-6 py-4 text-center text-lg font-bold text-amber-700">
        🎁 {t("referral.refereeBenefit")}
      </p>

      {/* Pending + Gold-excluded note */}
      <div className="mx-auto mt-10 max-w-3xl rounded-2xl border border-slate-200 bg-slate-50 p-6">
        <h3 className="text-lg font-bold text-slate-900">⏳ {t("refpage.pending.title")}</h3>
        <p className="mt-2 leading-relaxed text-slate-600">{t("refpage.pending.desc")}</p>
      </div>

      {/* How payouts work */}
      <div className="mx-auto mt-5 max-w-3xl rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
        <h3 className="text-lg font-bold text-emerald-900">💶 {t("refpage.payout.title")}</h3>
        <p className="mt-2 leading-relaxed text-emerald-800">{t("refpage.payout.desc")}</p>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  CTA                                                                */
/* ------------------------------------------------------------------ */

function Cta() {
  const { t } = useLang();
  return (
    <section className="bg-slate-900">
      <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <h2 className="text-3xl font-extrabold text-white">{t("refpage.cta.title")}</h2>
        <p className="mt-4 text-lg text-gray-300">{t("refpage.cta.desc")}</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <a
            href="/jobs#referral"
            className="rounded-full bg-amber-500 px-8 py-3 font-bold text-slate-900 transition hover:bg-amber-400"
          >
            {t("refpage.cta.btn")}
          </a>
          <a
            href="/dashboard/referral"
            className="rounded-full border border-slate-600 px-8 py-3 font-semibold text-slate-200 transition hover:border-amber-500 hover:text-amber-400"
          >
            {t("refpage.cta.dash")}
          </a>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                              */
/* ------------------------------------------------------------------ */

function ReferralPage() {
  const { t } = useLang();
  return (
    <>
      <SeoMeta path="/referral" title={t("meta.referral.title")} description={t("meta.referral.description")} type="website" />
      <Navbar />
      <ReferralHero />
      <HowItWorks />
      <BuyerBenefit />
      <Cta />
      <Footer />
    </>
  );
}
