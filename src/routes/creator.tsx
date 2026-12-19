import { createFileRoute, Link } from "@tanstack/react-router";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";
import {
  Navbar,
  Footer,
  Section,
  SectionHeader,
  StepIcon,
  ShieldIcon,
  GlobeIcon,
  ClipboardIcon,
  UsersIcon,
} from "~/components/LandingShared";

export const Route = createFileRoute("/creator")({
  component: CreatorPage,
  head: () => ({
    meta: [
      { title: "Diventa Creator su ElevateHUB – Pubblica e Gestisci i Tuoi Corsi" },
      { name: "description", content: "Pubblica e gestisci i tuoi corsi su ElevateHUB: noi ti diamo la tecnologia, tu porti la tua competenza." },
      { property: "og:title", content: "Diventa Creator su ElevateHUB – Pubblica e Gestisci i Tuoi Corsi" },
      { property: "og:description", content: "Pubblica e gestisci i tuoi corsi su ElevateHUB: noi ti diamo la tecnologia, tu porti la tua competenza." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/creator" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Diventa Creator su ElevateHUB – Pubblica e Gestisci i Tuoi Corsi" },
      { name: "twitter:description", content: "Pubblica e gestisci i tuoi corsi su ElevateHUB: noi ti diamo la tecnologia, tu porti la tua competenza." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/creator" }],
  }),
});


/* ------------------------------------------------------------------ */
/*  Hero                                                              */
/* ------------------------------------------------------------------ */
function CreatorHero() {
  const { t } = useLang();
  return (
    <section className="flex items-center bg-slate-900 pt-16">
      <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-amber-500">
            {t("creator.hero.badge")}
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            {t("creator.hero.title")}
          </h1>
          <p className="mt-6 text-xl leading-relaxed text-gray-300">
            {t("creator.hero.subtitle")}
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              to="/dashboard/creator"
              className="inline-flex items-center justify-center rounded-xl bg-amber-500 px-8 py-4 text-base font-bold text-slate-900 shadow-lg shadow-amber-500/25 transition-all hover:-translate-y-0.5 hover:bg-amber-400 hover:shadow-xl"
            >
              {t("creator.hero.ctaPrimary")}
            </Link>
            <a
              href="#come-funziona"
              className="inline-flex items-center justify-center rounded-xl border-2 border-white/30 px-8 py-4 text-base font-bold text-white transition-all hover:border-white hover:bg-white/10"
            >
              {t("creator.hero.ctaSecondary")}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  What you get (4 cards)                                            */
/* ------------------------------------------------------------------ */
const BENEFITS = [
  { icon: <ClipboardIcon />, titleKey: "creator.benefit1.title", descKey: "creator.benefit1.desc" },
  { icon: <GlobeIcon />, titleKey: "creator.benefit2.title", descKey: "creator.benefit2.desc" },
  { icon: <UsersIcon />, titleKey: "creator.benefit3.title", descKey: "creator.benefit3.desc" },
  { icon: <ShieldIcon />, titleKey: "creator.benefit4.title", descKey: "creator.benefit4.desc" },
];
function BenefitsSection() {
  const { t } = useLang();
  return (
    <Section bg="white">
      <SectionHeader title={t("creator.benefits.title")} subtitle={t("creator.hero.badge")}>
        {t("creator.benefits.subtitle")}
      </SectionHeader>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {BENEFITS.map((b) => (
          <div
            key={b.titleKey}
            className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm transition-shadow hover:shadow-lg"
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100">
              {b.icon}
            </div>
            <h3 className="mb-2 text-lg font-bold text-slate-900">{t(b.titleKey)}</h3>
            <p className="text-sm leading-relaxed text-slate-600">{t(b.descKey)}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  How it works (5 steps)                                            */
/* ------------------------------------------------------------------ */
const STEPS = [
  { titleKey: "creator.step1.title", descKey: "creator.step1.desc" },
  { titleKey: "creator.step2.title", descKey: "creator.step2.desc" },
  { titleKey: "creator.step3.title", descKey: "creator.step3.desc" },
  { titleKey: "creator.step4.title", descKey: "creator.step4.desc" },
  { titleKey: "creator.step5.title", descKey: "creator.step5.desc" },
];
function HowItWorksSection() {
  const { t } = useLang();
  return (
    <Section id="come-funziona" bg="gray">
      <SectionHeader title={t("creator.steps.title")} subtitle={t("creator.hero.badge")}>
        {t("creator.steps.subtitle")}
      </SectionHeader>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
        {STEPS.map((step, i) => (
          <div
            key={step.titleKey}
            className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm transition-shadow hover:shadow-lg"
          >
            <div className="mx-auto mb-4 flex items-center justify-center">
              <StepIcon num={i + 1} />
            </div>
            <h3 className="mb-2 text-lg font-bold text-slate-900">{t(step.titleKey)}</h3>
            <p className="text-sm leading-relaxed text-slate-600">{t(step.descKey)}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Monthly fee (no price — still being finalized)                    */
/* ------------------------------------------------------------------ */
function FeeSection() {
  const { t } = useLang();
  return (
    <Section bg="white">
      <div className="mx-auto max-w-3xl rounded-3xl bg-slate-900 p-10 text-center shadow-xl sm:p-12">
        <h2 className="text-3xl font-extrabold tracking-tight text-white">
          {t("creator.fee.title")}
        </h2>
        <p className="mt-4 text-lg leading-relaxed text-slate-400">{t("creator.fee.desc")}</p>
        <a
          href="/#contact"
          className="mt-8 inline-flex items-center justify-center rounded-xl bg-amber-500 px-8 py-4 text-base font-bold text-slate-900 shadow-lg shadow-amber-500/25 transition-all hover:-translate-y-0.5 hover:bg-amber-400 hover:shadow-xl"
        >
          {t("creator.fee.cta")}
        </a>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Final CTA                                                         */
/* ------------------------------------------------------------------ */
function FinalCta() {
  const { t } = useLang();
  return (
    <section className="bg-slate-50">
      <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 lg:px-8">
        <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          {t("creator.final.title")}
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-slate-600">
          {t("creator.final.desc")}
        </p>
        <Link
          to="/dashboard/creator"
          className="mt-9 inline-flex items-center justify-center rounded-xl bg-amber-500 px-8 py-4 text-base font-bold text-slate-900 shadow-lg shadow-amber-500/25 transition-all hover:-translate-y-0.5 hover:bg-amber-400 hover:shadow-xl"
        >
          {t("creator.final.cta")}
        </Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                              */
/* ------------------------------------------------------------------ */
function CreatorPage() {
  const { t } = useLang();
  return (
    <>
      <SeoMeta path="/creator" title={t("creator.meta.title")} description={t("creator.meta.description")} type="website" />
      <Navbar />
      <CreatorHero />
      <BenefitsSection />
      <HowItWorksSection />
      <FeeSection />
      <FinalCta />
      <Footer />
    </>
  );
}
