import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useLang, pickField, pickImage } from "~/lib/i18n";
import { stripHtml } from "~/lib/sanitize-html";
import { SeoMeta } from "~/components/SeoMeta";
import { Navbar, Footer, CheckIcon } from "~/components/LandingShared";
import { SalesCheckout } from "~/components/SalesCheckout";
import { trackViewContent } from "~/lib/facebookPixel";

export const Route = createFileRoute("/sales")({
  component: SalesPage,
  head: () => ({
    meta: [
      { title: "Corso Vendita Multicanale | ElevateHUB" },
      { name: "description", content: "Il corso completo per vendere beni e servizi su più canali: 5 volumi più contenuti extra, dalla creazione del brand alla prima vendita online." },
      { property: "og:title", content: "Corso Vendita Multicanale | ElevateHUB" },
      { property: "og:description", content: "Il corso completo per vendere beni e servizi su più canali: 5 volumi più contenuti extra, dalla creazione del brand alla prima vendita online." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/sales" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Corso Vendita Multicanale | ElevateHUB" },
      { name: "twitter:description", content: "Il corso completo per vendere beni e servizi su più canali: 5 volumi più contenuti extra, dalla creazione del brand alla prima vendita online." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/sales" }],
  }),
});

/** Corso Vendite — slug `corso-vendite-multicanalita` (id recuperato dal DB). */
const SALES_COURSE_ID = "22f1a88c-4095-4a04-9bb9-8a63efc036c6";

type Course = {
  id: string;
  slug: string;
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

type Review = {
  id: string;
  student_name: string;
  rating: number;
  text: string;
  created_at?: string;
};

const PROBLEMS = [
  { key: "sales.problem.p1", icon: "🔥" },
  { key: "sales.problem.p2", icon: "📉" },
  { key: "sales.problem.p3", icon: "🧩" },
];

const MODULES = [
  { n: "01", title: "sales.m1.title", b: ["sales.m1.b1", "sales.m1.b2"] },
  { n: "02", title: "sales.m2.title", b: ["sales.m2.b1", "sales.m2.b2"] },
  { n: "03", title: "sales.m3.title", b: ["sales.m3.b1", "sales.m3.b2"] },
  { n: "04", title: "sales.m4.title", b: ["sales.m4.b1", "sales.m4.b2"] },
  { n: "05", title: "sales.m5.title", b: ["sales.m5.b1", "sales.m5.b2"] },
  { n: "06", title: "sales.m6.title", b: ["sales.m6.b1", "sales.m6.b2"] },
  { n: "07", title: "sales.m7.title", b: ["sales.m7.b1", "sales.m7.b2"] },
  { n: "08", title: "sales.m8.title", b: ["sales.m8.b1", "sales.m8.b2"] },
];

const HOW = [
  { title: "sales.how.1.title", p: "sales.how.1.p" },
  { title: "sales.how.2.title", p: "sales.how.2.p" },
  { title: "sales.how.3.title", p: "sales.how.3.p" },
  { title: "sales.how.4.title", p: "sales.how.4.p" },
];

const FAQS = [
  { q: "sales.faq.1.q", a: "sales.faq.1.a" },
  { q: "sales.faq.2.q", a: "sales.faq.2.a" },
  { q: "sales.faq.3.q", a: "sales.faq.3.a" },
  { q: "sales.faq.4.q", a: "sales.faq.4.a" },
  { q: "sales.faq.5.q", a: "sales.faq.5.a" },
];

function Star({ filled }: { filled: boolean }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" className={`h-4 w-4 ${filled ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"}`}>
      <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.07 3.29a1 1 0 0 0 .95.69h3.46c.97 0 1.37 1.24.59 1.81l-2.8 2.03a1 1 0 0 0-.36 1.12l1.07 3.29c.3.92-.76 1.69-1.54 1.12l-2.8-2.03a1 1 0 0 0-1.18 0l-2.8 2.03c-.78.57-1.84-.2-1.54-1.12l1.07-3.29a1 1 0 0 0-.36-1.12L2.98 8.72c-.78-.57-.38-1.81.59-1.81h3.46a1 1 0 0 0 .95-.69l1.07-3.29Z" />
    </svg>
  );
}

/** Copertina corso con fallback: se manca o non si carica mostra un quadratino con "?". */
function Cover({ cover, alt, imgClass }: { cover: string; alt: string; imgClass?: string }) {
  const [err, setErr] = useState(false);
  if (!cover || err) {
    return (
      <div
        className="flex w-full items-center justify-center rounded-2xl border-2 border-dashed border-amber-500/50 bg-slate-900"
        style={{ aspectRatio: "1 / 1" }}
      >
        <span className="text-6xl font-black text-amber-400">?</span>
      </div>
    );
  }
  return <img src={cover} alt={alt} onError={() => setErr(true)} className={imgClass} />;
}

function Hero({ course }: { course: Course | null }) {
  const { t, lang } = useLang();
  const sub = course ? pickField(lang, course.subtitle, course.subtitle_it, course.subtitle_en) : "";
  const cover = "/uploads/FOTOxSALES.png";
  return (
    <section className="relative overflow-hidden bg-slate-950 pt-28 pb-20">
      {/* subtle amber glow */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-amber-500/15 blur-3xl" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div>
          <span className="inline-block rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-amber-400">
            {t("sales.hero.badge")}
          </span>
          <h1 className="mt-6 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            {t("sales.hero.title")}
          </h1>
          {sub && <p className="mt-6 text-xl leading-relaxed text-slate-300">{sub}</p>}
        </div>
        {cover && (
          <div className="mx-auto w-full max-w-md lg:max-w-none">
            <Cover
              cover={cover}
              alt={t("sales.meta.title")}
              imgClass="w-full rounded-2xl border border-amber-500/30 shadow-2xl shadow-amber-900/40"
            />
            <p className="mt-4 text-center text-sm font-semibold text-amber-400/90">
              8 moduli · 5 volumi + contenuti extra · accesso immediato
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function Problems() {
  const { t } = useLang();
  return (
    <section className="bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          {/* CTA moved up from the Hero: sits ABOVE the problem title, styled for the white section */}
          <a
            href="#pricing"
            className="inline-flex items-center justify-center rounded-xl bg-amber-500 px-9 py-4 text-base font-extrabold text-slate-900 shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-amber-400"
          >
            {t("sales.hero.cta")}
          </a>
          <ul className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {["sales.hero.check.1", "sales.hero.check.2", "sales.hero.check.3"].map((k) => (
              <li key={k} className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                <CheckIcon />
                <span>{t(k)}</span>
              </li>
            ))}
          </ul>
          <h2 className="mt-10 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{t("sales.problem.title")}</h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PROBLEMS.map((p) => (
            <div key={p.key} className="rounded-2xl border border-slate-200 bg-slate-50 p-8 shadow-sm transition hover:border-amber-300 hover:shadow-md">
              <span className="text-4xl">{p.icon}</span>
              <p className="mt-4 text-base leading-relaxed text-slate-600">{t(p.key)}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-10 max-w-2xl text-center text-lg font-semibold text-slate-700">
          <span className="text-amber-600">{t("sales.problem.cta")}</span>
        </p>
      </div>
    </section>
  );
}

function LearnAgenda() {
  const { t } = useLang();
  return (
    <section className="bg-slate-950 py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{t("sales.learn.title")}</h2>
        </div>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map((m) => (
            <div key={m.n} className="group flex flex-col rounded-2xl border border-slate-800 bg-slate-900 p-6 transition hover:border-amber-500/60 hover:bg-slate-900/80">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-sm font-black text-amber-400">
                {m.n}
              </span>
              <h3 className="mt-4 text-base font-bold leading-snug text-white">{t(m.title)}</h3>
              <ul className="mt-4 space-y-2.5">
                {m.b.map((bk) => (
                  <li key={bk} className="flex items-start gap-2 text-sm leading-relaxed text-slate-400">
                    <CheckIcon />
                    <span>{t(bk)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SocialProof({ reviews }: { reviews: Review[] | null }) {
  const { t } = useLang();
  const shown = (reviews ?? []).slice(0, 3);
  return (
    <section className="bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{t("sales.social.title")}</h2>
          <p className="mt-4 text-lg text-slate-500">{t("sales.social.sub")}</p>
        </div>
        {shown.length > 0 && (
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {shown.map((r) => (
              <figure key={r.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-7 shadow-sm">
                <div className="flex gap-0.5">
                  {[1, 2, 3, 4, 5].map((i) => <Star key={i} filled={i <= r.rating} />)}
                </div>
                <blockquote className="mt-4 text-sm leading-relaxed text-slate-600">“{r.text}”</blockquote>
                <figcaption className="mt-5 font-bold text-slate-900">{r.student_name}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Method({ course }: { course: Course | null }) {
  const { t, lang } = useLang();
  const cover = course ? pickImage(lang, course.image_url, course.image_url_en) : "";
  return (
    <section className="bg-slate-50 py-20">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        {cover && (
          <div className="order-2 mx-auto w-full max-w-md lg:order-1 lg:max-w-none">
            <Cover
              cover={cover}
              alt={t("sales.method.title")}
              imgClass="w-full rounded-2xl border-2 border-amber-400/40 shadow-xl"
            />
          </div>
        )}
        <div className="order-1 lg:order-2">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{t("sales.method.title")}</h2>
          <p className="mt-6 text-lg leading-relaxed text-slate-600">{t("sales.method.p1")}</p>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">{t("sales.method.p2")}</p>
          <a href="#pricing" className="mt-8 inline-block rounded-xl bg-slate-900 px-8 py-3.5 text-base font-bold text-white shadow transition hover:bg-slate-800">
            {t("sales.hero.cta")}
          </a>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const { t } = useLang();
  return (
    <section className="bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{t("sales.how.title")}</h2>
        </div>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {HOW.map((h, i) => (
            <div key={h.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-7 shadow-sm">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-amber-500 text-base font-black text-slate-900">
                {i + 1}
              </span>
              <h3 className="mt-5 text-lg font-bold text-slate-900">{t(h.title)}</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{t(h.p)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const { t } = useLang();
  return (
    <section className="bg-slate-50 py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <h2 className="text-center text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{t("sales.faq.title")}</h2>
        <div className="mt-10 space-y-4">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-2xl border border-slate-200 bg-white shadow-sm open:border-amber-400">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-base font-bold text-slate-900 [&::-webkit-details-marker]:hidden">
                {t(f.q)}
                <span className="shrink-0 text-amber-500 transition-transform group-open:rotate-45">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                </span>
              </summary>
              <p className="px-6 pb-5 text-sm leading-relaxed text-slate-600">{t(f.a)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  const { t } = useLang();
  return (
    <section className="relative overflow-hidden bg-slate-950 py-20">
      <div className="pointer-events-none absolute bottom-0 left-1/2 h-72 w-[40rem] -translate-x-1/2 rounded-full bg-amber-500/15 blur-3xl" />
      <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
        <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">{t("sales.final.title")}</h2>
        <p className="mt-5 text-xl text-slate-300">{t("sales.final.sub")}</p>
        <a
          href="#pricing"
          className="mt-9 inline-flex items-center justify-center rounded-xl bg-amber-500 px-10 py-4 text-lg font-extrabold text-slate-900 shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-amber-400"
        >
          {t("sales.hero.cta")}
        </a>
        <p className="mt-5 text-sm font-semibold text-slate-400">✓ {t("sales.hero.check.3")}</p>
      </div>
    </section>
  );
}

function SalesPage() {
  const { t, lang } = useLang();
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<Review[] | null>(null);

  useEffect(() => {
    fetch(`/api/courses/${SALES_COURSE_ID}`)
      .then((r) => r.json())
      .then((d) => { setCourse(d.course || null); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetch(`/api/courses/${SALES_COURSE_ID}/reviews`)
      .then((r) => r.json())
      .then((d) => setReviews(Array.isArray(d.reviews) ? d.reviews : []))
      .catch(() => setReviews([]));
  }, []);

  // Meta Pixel ViewContent: once per visit (deduped via ref, same as course page).
  const viewContentTracked = useRef<string>("");
  useEffect(() => {
    if (!course) return;
    if (viewContentTracked.current === course.id) return;
    viewContentTracked.current = course.id;
    const ct = pickField(lang, course.title, course.title_it, course.title_en);
    trackViewContent(course.id, ct, course.price_cents / 100);
  }, [course?.id, lang]);

  const cTitle = course ? pickField(lang, course.title, course.title_it, course.title_en) : t("sales.meta.title");
  const cDesc = course ? pickField(lang, course.description, course.description_it, course.description_en) : "";
  const metaDesc = course
    ? pickField(lang, course.subtitle, course.subtitle_it, course.subtitle_en) ||
      (cDesc ? stripHtml(cDesc).replace(/\s+/g, " ").trim().slice(0, 155) : t("sales.meta.description"))
    : t("sales.meta.description");

  const jsonLd = course
    ? {
        "@context": "https://schema.org",
        "@type": "Course",
        name: cTitle,
        description: metaDesc,
        url: "https://site-phi-six-14.vercel.app/sales",
        provider: { "@type": "Organization", name: "ElevateHUB", url: "https://site-phi-six-14.vercel.app" },
        offers: { "@type": "Offer", price: course.price_cents / 100, priceCurrency: "EUR", url: "https://site-phi-six-14.vercel.app/sales" },
      }
    : null;

  return (
    <>
      <SeoMeta path="/sales" title={t("sales.meta.title")} description={metaDesc} type="website" image={course ? pickImage(lang, course.image_url, course.image_url_en) || undefined : undefined} jsonLd={jsonLd} />
      <Navbar />
      <main className="min-h-screen bg-white">
        <Hero course={course} />
        <Problems />
        <LearnAgenda />
        <SocialProof reviews={reviews} />
        <Method course={course} />
        <HowItWorks />
        {/* Purchase — 4 tiers, Reused SalesCheckout (same logic/API as course page) */}
        <section id="pricing" className="bg-white py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            {!loading && course ? (
              <SalesCheckout course={course} hideTierNotes />
            ) : (
              <div className="flex justify-center py-20">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
              </div>
            )}
          </div>
        </section>
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}