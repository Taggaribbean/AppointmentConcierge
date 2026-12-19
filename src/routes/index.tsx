import { createFileRoute, redirect } from "@tanstack/react-router";
import { Fragment, useEffect, useState } from "react";
import { stripHtml } from "~/lib/sanitize-html";
import { useLang, pickField, pickImage } from "~/lib/i18n";
import { usePwaInstall } from "~/lib/usePwaInstall";
import { SeoMeta, SITE_BASE, DEFAULT_OG_IMAGE } from "~/components/SeoMeta";

/** JSON-LD Organization schema for the homepage (ElevateHUB). */
const ORG_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "ElevateHUB",
  url: SITE_BASE,
  logo: `${SITE_BASE}/images/logo.png`,
  description: "ElevateHUB: digital training, AI job board, transcription services and referral programs in one hub.",
  sameAs: [],
};
import {
  Navbar,
  Footer,
  Section,
  SectionHeader,
  StepIcon,
  CheckIcon,
  InstallIcon,
} from "~/components/LandingShared";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/studio", replace: true });
  },
  component: Home,
  head: () => ({
    meta: [
      { title: "ElevateHUB – Impara. Lavora. Guadagna." },
      { name: "description", content: "ElevateHUB: formazione digitale, job board AI, servizi di trascrizione e programmi referral in un unico hub." },
      { property: "og:title", content: "ElevateHUB – Impara. Lavora. Guadagna." },
      { property: "og:description", content: "ElevateHUB: formazione digitale, job board AI, servizi di trascrizione e programmi referral in un unico hub." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: SITE_BASE },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "ElevateHUB – Impara. Lavora. Guadagna." },
      { name: "twitter:description", content: "ElevateHUB: formazione digitale, job board AI, servizi di trascrizione e programmi referral in un unico hub." },
      { name: "twitter:image", content: DEFAULT_OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: SITE_BASE }],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(ORG_LD) }],
  }),
});

/* ------------------------------------------------------------------ */
/*  Types & data                                                      */
/* ------------------------------------------------------------------ */

type DbCourse = {
  id: string;
  slug?: string | null;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  price_cents: number;
  image_url: string;
  title_it?: string;
  subtitle_it?: string;
  description_it?: string;
  title_en?: string;
  subtitle_en?: string;
  description_en?: string;
  image_url_en?: string;
};

type CourseCard = {
  id: string | null;
  slug: string | null;
  title: string;
  desc: string;
  category: string;
  image: string;
};

/* New designer images, mapped by course category (used when the DB has no image). */
const CATEGORY_IMAGES: Record<string, string> = {
  team_building: "/images/course-team-building.png",
  vendita_servizi: "/images/course-sales.png",
  sales: "/images/course-sales.png",
  digital_marketing: "/images/course-marketing.png",
};

/* Static fallback catalogue (used if /api/courses is empty, and to pad the grid to 3 cards). */
const STATIC_COURSES: { category: string; titleKey: string; descKey: string; image: string }[] = [
  { category: "vendita_servizi", titleKey: "static.vendita_servizi.title", descKey: "static.vendita_servizi.desc", image: CATEGORY_IMAGES.vendita_servizi },
  { category: "digital_marketing", titleKey: "static.digital_marketing.title", descKey: "static.digital_marketing.desc", image: CATEGORY_IMAGES.digital_marketing },
];

const TIER_CHIPS = ["🥈 €200", "🥉 €80", "🥇 €50"];

const STATS = [
  { value: "2+", labelKey: "stats.courses" },
  { value: "€200", labelKey: "stats.fullAccess" },
  { value: "8", labelKey: "stats.languages" },
  { value: "24h", labelKey: "stats.turnaround" },
];

const WHY_BULLET_KEYS = ["why_choose.1", "why_choose.2", "why_choose.3", "why_choose.4"];

const STEPS = [
  { titleKey: "how.step1.title", descKey: "how.step1.desc" },
  { titleKey: "how.step2.title", descKey: "how.step2.desc" },
  { titleKey: "how.step3.title", descKey: "how.step3.desc" },
];

/* ------------------------------------------------------------------ */
/*  Hero — bright, image-rich, training-focused                        */
/* ------------------------------------------------------------------ */

function Hero() {
  const { t } = useLang();
  return (
    <section id="hero" className="relative overflow-hidden bg-slate-50 pt-28 sm:pt-32 lg:pt-36">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-amber-200/50 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-1/2 h-72 w-72 rounded-full bg-amber-100/60 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 pb-16 sm:pb-20 lg:grid-cols-2 lg:gap-16 lg:pb-24">
          <div className="relative z-10">
            <h1 className="text-4xl font-black tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              {t("hero.title1")}
              <span className="text-amber-500">{t("hero.titleAccent")}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600 sm:text-xl">
              {t("hero.support")}
            </p>
            <div className="mt-9 flex flex-col gap-4 sm:flex-row">
              <a
                href="/training"
                className="inline-flex items-center justify-center rounded-xl bg-amber-500 px-8 py-4 text-base font-bold text-slate-900 shadow-lg shadow-amber-500/25 transition-all hover:-translate-y-0.5 hover:bg-amber-400 hover:shadow-xl"
              >
                {t("hero.cta1")}
              </a>
              <a
                href="#contact"
                className="inline-flex items-center justify-center rounded-xl border-2 border-slate-900 px-8 py-4 text-base font-bold text-slate-900 transition-all hover:bg-slate-900 hover:text-white"
              >
                {t("hero.cta2")}
              </a>
            </div>
            <ul className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold text-slate-500">
              <li className="flex items-center gap-1.5"><CheckIcon /> {t("hero.chip1")}</li>
              <li className="flex items-center gap-1.5"><CheckIcon /> {t("hero.chip2")}</li>
              <li className="flex items-center gap-1.5"><CheckIcon /> {t("hero.chip3")}</li>
            </ul>
          </div>
          <div className="relative z-10">
            <div className="overflow-hidden rounded-3xl shadow-2xl shadow-slate-300/60 ring-1 ring-slate-200">
              <img
                src="/images/hero.png"
                alt={t("hero.imgAlt")}
                width={1280}
                height={800}
                className="h-auto w-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Thin dark stats strip                                              */
/* ------------------------------------------------------------------ */

function StatsStrip() {
  const { t } = useLang();
  return (
    <section className="bg-[#0D0D0D] py-10">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 sm:px-6 lg:grid-cols-4 lg:px-8">
        {STATS.map((s) => (
          <div key={s.labelKey} className="text-center">
            <p className="text-3xl font-black tracking-tight text-white sm:text-4xl">{s.value}</p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-gray-400 sm:text-sm">
              {t(s.labelKey)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Featured courses                                                   */
/* ------------------------------------------------------------------ */

function buildCourseCards(dbCourses: DbCourse[], t: (key: string) => string, lang: "it" | "en"): CourseCard[] {
  const cards: CourseCard[] = dbCourses.map((c) => ({
    id: c.id,
    slug: c.slug ?? null,
    title: pickField(lang, c.title, c.title_it, c.title_en),
    category: c.category,
    desc:
      pickField(lang, c.subtitle, c.subtitle_it, c.subtitle_en) ||
      stripHtml(pickField(lang, c.description, c.description_it, c.description_en) || "").slice(0, 140) + "…",
    image: pickImage(lang, c.image_url, c.image_url_en) || CATEGORY_IMAGES[c.category] || CATEGORY_IMAGES.digital_marketing,
  }));
  return cards;
}

function FeaturedCourses({ cards }: { cards: CourseCard[] | null }) {
  const { t } = useLang();
  return (
    <Section id="courses" bg="white">
      <SectionHeader title={t("featured.title")} subtitle={t("featured.subtitle")}>
        {t("featured.desc")}
      </SectionHeader>
      {cards === null ? (
        <div className="grid gap-8 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="grid gap-8 md:grid-cols-3">
          {cards.map((c) => (
            <a
              key={c.id ?? c.category}
              href={c.slug ? `/courses/${c.slug}` : c.id ? `/courses/${c.id}` : "/training"}
              className="group overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                <img
                  src={c.image}
                  alt={c.title}
                  loading="lazy"
                  className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-6">
                <h3 className="text-lg font-black tracking-tight text-slate-900">{c.title}</h3>
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">{c.desc}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {TIER_CHIPS.map((chip) => (
                    <span
                      key={chip}
                      className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 ring-1 ring-amber-200"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
                <p className="mt-5 inline-flex items-center gap-1 text-sm font-bold text-amber-600 transition-colors group-hover:text-amber-500">
                  {t("featured.viewCourse")} <span className="transition-transform group-hover:translate-x-1">→</span>
                </p>
              </div>
            </a>
          ))}
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Why choose us                                                      */
/* ------------------------------------------------------------------ */

function WhyChooseUs() {
  const { t } = useLang();
  return (
    <Section id="why-us" bg="gray">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div className="order-2 lg:order-1">
          <div className="overflow-hidden rounded-3xl shadow-xl shadow-slate-200/60 ring-1 ring-slate-200">
            <img
              src="/images/why-us.png"
              alt={t("why.imgAlt")}
              loading="lazy"
              className="h-auto w-full object-cover"
            />
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-amber-500">{t("why.title")}</p>
          <h2 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            {t("why.heading")}
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">
            {t("why.desc")}
          </p>
          <ul className="mt-8 space-y-3">
            {WHY_BULLET_KEYS.map((key) => (
              <li
                key={key}
                className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100">
                  <CheckIcon />
                </span>
                <span className="font-semibold text-slate-800">{t(key)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  How it works                                                       */
/* ------------------------------------------------------------------ */

function HowItWorks() {
  const { t } = useLang();
  return (
    <Section id="how-it-works" bg="gray">
      <SectionHeader title={t("how.title")} subtitle={t("how.subtitle")}>
        {t("how.desc")}
      </SectionHeader>
      <div className="grid gap-8 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <div
            key={s.titleKey}
            className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm transition-shadow hover:shadow-lg"
          >
            <StepIcon num={i + 1} />
            <h3 className="mt-6 text-xl font-black tracking-tight text-slate-900">{t(s.titleKey)}</h3>
            <p className="mt-3 leading-relaxed text-slate-600">{t(s.descKey)}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Contact Us                                                         */
/* ------------------------------------------------------------------ */

const CONTACT_CATEGORIES = ["contact.catCourses", "contact.catJobs", "contact.catPartnerships", "contact.catReferrals"];
const CONTACT_TOPICS = ["contact.optCourses", "contact.optJobs", "contact.optPartnerships", "contact.optReferrals", "contact.optOther"];

function ContactSection() {
  const { t } = useLang();
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  // GDPR (13/08/2026): marketing consent — explicit opt-in, NEVER pre-checked.
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [error, setError] = useState("");

  const update = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((current) => ({ ...current, [field]: e.target.value }));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatus("submitting");
    setError("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, marketingConsent }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("contact.errorSend"));
      setForm({ name: "", email: "", subject: "", message: "" });
      setMarketingConsent(false);
      setStatus("success");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("contact.errorSend"));
      setStatus("error");
    }
  };

  return (
    <Section id="contact" bg="white">
      <SectionHeader title={t("contact.title")} subtitle={t("contact.subtitle")}>
        {t("contact.desc")}
      </SectionHeader>
      <div className="mx-auto grid max-w-4xl gap-8 lg:grid-cols-5">
        <div className="lg:col-span-2"><div className="rounded-2xl bg-slate-900 p-8 text-white">
          <h3 className="mb-6 text-xl font-semibold">{t("contact.infoTitle")}</h3>
          <div className="mb-6"><p className="mb-1 text-sm text-gray-400">{t("contact.emailLabel")}</p><a href="mailto:thebeautycircle@libero.it" className="text-lg font-medium text-amber-400 transition-colors hover:text-amber-300">thebeautycircle@libero.it</a></div>
          <div><p className="mb-2 text-sm text-gray-400">{t("contact.categoriesLabel")}</p><div className="flex flex-wrap gap-2">{CONTACT_CATEGORIES.map((key) => <span key={key} className="rounded-full border border-gray-600 px-3 py-1 text-sm text-gray-300">{t(key)}</span>)}</div></div>
        </div></div>
        <div className="lg:col-span-3">
          <form onSubmit={submit} className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
            <div className="mb-5 grid gap-5 sm:grid-cols-2">
              <div><label htmlFor="name" className="mb-1.5 block text-sm font-medium text-slate-700">{t("contact.name")}</label><input required value={form.name} onChange={update("name")} id="name" type="text" placeholder={t("contact.namePlaceholder")} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-slate-900 placeholder-gray-400 transition-colors focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20" /></div>
              <div><label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">{t("contact.email")}</label><input required value={form.email} onChange={update("email")} id="email" type="email" placeholder={t("contact.emailPlaceholder")} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-slate-900 placeholder-gray-400 transition-colors focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20" /></div>
            </div>
            <div className="mb-5"><label htmlFor="subject" className="mb-1.5 block text-sm font-medium text-slate-700">{t("contact.subject")}</label><select required value={form.subject} onChange={update("subject")} id="subject" className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-slate-900 transition-colors focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"><option value="" disabled>{t("contact.selectTopic")}</option>{CONTACT_TOPICS.map((key, i) => <option key={key} value={["courses", "jobs", "partnerships", "referrals", "other"][i]}>{t(key)}</option>)}</select></div>
            <div className="mb-6"><label htmlFor="message" className="mb-1.5 block text-sm font-medium text-slate-700">{t("contact.message")}</label><textarea required value={form.message} onChange={update("message")} id="message" rows={4} placeholder={t("contact.messagePlaceholder")} className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-slate-900 placeholder-gray-400 transition-colors focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20" /></div>
            {/* GDPR (13/08/2026): marketing consent — explicit opt-in, NEVER pre-checked.
                Functional reply emails are sent regardless; this consent only governs
                commercial communications and is stored on the message (admin view). */}
            <label className="mb-6 flex items-start gap-2.5 text-sm text-slate-600">
              <input type="checkbox" checked={marketingConsent} onChange={(e) => setMarketingConsent(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-amber-500" />
              <span>
                {t("contact.marketing")}{" "}
                <a href="/privacy" className="font-medium text-amber-600 underline underline-offset-2 hover:text-amber-700">{t("contact.privacyLink")}</a>
              </span>
            </label>
            <button disabled={status === "submitting"} type="submit" className="w-full rounded-lg bg-amber-500 px-6 py-3 text-base font-semibold text-slate-900 shadow transition-all hover:bg-amber-400 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">{status === "submitting" ? t("contact.sending") : t("contact.send")}</button>
            {status === "success" && <p role="status" className="mt-4 text-sm font-medium text-green-600">{t("contact.success")}</p>}
            {status === "error" && <p role="alert" className="mt-4 text-sm font-medium text-red-600">{error}</p>}
          </form>
          <p className="mt-4 text-center text-sm text-slate-500 lg:text-left">{t("contact.respond")}</p>
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Home (main page)                                                   */
/* ------------------------------------------------------------------ */

/**
 * Slim, dismissible install strip shown below the navbar. Visible whenever the
 * app is NOT installed, regardless of whether the browser supports installation
 * (beforeinstallprompt) — on iOS it shows the manual "Add to Home Screen" hint,
 * on other non-prompting browsers a short desktop hint. Dismissal is in-memory
 * for the current page session only (no localStorage key), so the owner sees
 * the strip again on every visit unless the app is installed.
 */
function InstallStrip() {
  const { t } = useLang();
  // No dismiss key on purpose: dismissal is per page session, not persisted —
  // a persisted localStorage dismissal was what hid the strip for the owner.
  const { canInstall, installed, isIOS, dismissed, dismiss, install } = usePwaInstall();
  if (installed || dismissed) return null;
  return (
    /* mt-16 clears the fixed navbar (top-0, ~64px) so the strip is not covered by it (owner, 12/08) */
    <section className="mt-16 border-t border-amber-500/20 bg-slate-900">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 py-8 sm:flex-row sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-2xl">
            📲
          </span>
          <div>
            <h2 className="text-lg font-bold text-white">{t("install.home.title")}</h2>
            <p className="mt-0.5 text-sm text-slate-400">
              {t("install.home.desc")}
              {isIOS && !canInstall ? (
                <span className="mt-1 block text-xs text-slate-500">{t("install.app.fallback.ios")}</span>
              ) : !canInstall ? (
                <span className="mt-1 block text-xs text-slate-500">{t("install.app.fallback.desktop")}</span>
              ) : null}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {canInstall && (
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-900 transition-colors hover:bg-amber-400"
            >
              <InstallIcon />
              {t("install.home.btn")}
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            className="rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-400 transition-colors hover:text-white"
          >
            {t("install.home.dismiss")}
          </button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  AppointmentConcierge band (between stats and featured courses)       */
/* ------------------------------------------------------------------ */
function AppointmentConciergeBand() {
  const { lang } = useLang();
  const copy = lang === "en"
    ? {
        badge: "For beauty & wellness studios",
        title: "AppointmentConcierge",
        tagline:
          "The AI assistant that answers your studio's clients on WhatsApp and Instagram, builds the client database and keeps the calendar in order \u2014 so you never miss a request while you work.",
        bullets: [
          "Answers and books appointments via chat \u2014 try it in the demo now",
          "Automatic client database with custom fields",
          "Calendar with reminders and .ics invite for clients",
          "Privacy & GDPR compliant, DPA included",
        ],
        cta: "Sign up free \u2192",
      }
    : {
        badge: "Per studi di bellezza ed estetica",
        title: "AppointmentConcierge",
        tagline:
          "L'assistente AI che risponde ai clienti del tuo studio su WhatsApp e Instagram, costruisce l'anagrafica e tiene in ordine il calendario \u2014 cos\u00ec non perdi pi\u00f9 una richiesta mentre lavori.",
        bullets: [
          "Risponde e fissa appuntamenti via chat \u2014 provala subito nella demo",
          "Anagrafica clienti automatica, con campi personalizzati",
          "Calendario con promemoria e invito .ics al cliente",
          "Privacy e GDPR a norma, con DPA inclusa",
        ],
        cta: "Registrati gratis \u2192",
      };
  return (
    <section className="bg-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-amber-500 via-amber-400 to-yellow-300 p-8 shadow-xl sm:p-12">
          <p className="inline-block rounded-full bg-slate-900/90 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-amber-400">
            {copy.badge}
          </p>
          <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            {copy.title}
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-800">
            {copy.tagline}
          </p>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {copy.bullets.map((b) => (
              <li
                key={b}
                className="flex items-start gap-3 rounded-xl bg-slate-900/90 p-4 text-sm font-semibold text-white shadow-sm"
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500">
                  <CheckIcon />
                </span>
                {b}
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <a
              href="/studio"
              className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-8 py-4 text-base font-bold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:bg-slate-800"
            >
              {copy.cta}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
/* ------------------------------------------------------------------ */
/*  Creator SaaS band (bottom of home, before footer)                  */
/* ------------------------------------------------------------------ */
const CREATOR_STEPS = [
  { titleKey: "creator.step1.title", descKey: "creator.step1.desc" },
  { titleKey: "creator.step2.title", descKey: "creator.step2.desc" },
  { titleKey: "creator.step3.title", descKey: "creator.step3.desc" },
  { titleKey: "creator.step4.title", descKey: "creator.step4.desc" },
  { titleKey: "creator.step5.title", descKey: "creator.step5.desc" },
];
function CreatorBand() {
  const { t } = useLang();
  return (
    <section className="bg-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {t("home.creator.title")}
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-slate-400">
            {t("home.creator.subtitle")}
          </p>
        </div>
        <div className="mt-12 flex flex-col items-stretch gap-8 lg:flex-row lg:items-start lg:gap-0">
          {CREATOR_STEPS.map((step, i) => (
            <Fragment key={step.titleKey}>
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className="hidden shrink-0 self-center pb-8 text-2xl font-bold text-amber-500 lg:block"
                >
                  →
                </span>
              )}
              <div className="flex flex-1 flex-col items-center text-center lg:px-4">
                <StepIcon num={i + 1} />
                <h3 className="mt-4 text-base font-bold text-white">{t(step.titleKey)}</h3>
                <p className="mt-1.5 max-w-[16rem] text-sm leading-relaxed text-slate-400">
                  {t(step.descKey)}
                </p>
              </div>
            </Fragment>
          ))}
        </div>
        <div className="mt-12 text-center">
          <a
            href="/creator"
            className="inline-flex items-center justify-center rounded-xl bg-amber-500 px-8 py-4 text-base font-bold text-slate-900 shadow-lg shadow-amber-500/25 transition-all hover:-translate-y-0.5 hover:bg-amber-400 hover:shadow-xl"
          >
            {t("home.creator.cta")}
          </a>
        </div>
      </div>
    </section>
  );
}
/* ------------------------------------------------------------------ */
/*  Home (main page)                                                   */
/* ------------------------------------------------------------------ */
function Home() {
  const { t, lang } = useLang();
  const [cards, setCards] = useState<CourseCard[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let db: DbCourse[] = [];
      try {
        const r = await fetch("/api/courses");
        const d = await r.json();
        db = Array.isArray(d.courses) ? d.courses : [];
      } catch {
        db = [];
      }
      if (cancelled) return;
      const finalCards = db.length ? buildCourseCards(db, t, lang) : STATIC_COURSES.map((s) => ({ id: null, slug: null, category: s.category, title: t(s.titleKey), desc: t(s.descKey), image: s.image }));
      setCards(finalCards);

    })();
    return () => {
      cancelled = true;
    };
  }, [lang]);

  return (
    <>
      <SeoMeta path="/" title={t("meta.home.title")} description={t("meta.home.description")} type="website" jsonLd={ORG_LD} />
      <Navbar />
      <InstallStrip />
      <Hero />
      <StatsStrip />
      <AppointmentConciergeBand />
      <FeaturedCourses cards={cards} />
      <WhyChooseUs />
      <HowItWorks />
      <CreatorBand />
      <ContactSection />
      <Footer />
    </>
  );
}
