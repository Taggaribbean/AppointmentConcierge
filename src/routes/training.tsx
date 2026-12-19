import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { stripHtml } from "~/lib/sanitize-html";
import { useLang, pickField, pickImage } from "~/lib/i18n";
import { useAuth } from "~/lib/auth";
import { SeoMeta } from "~/components/SeoMeta";
import {
  Navbar,
  Footer,
  Section,
  CheckIcon,
} from "~/components/LandingShared";

export const Route = createFileRoute("/training")({
  component: TrainingPage,
  head: () => ({
    meta: [
      { title: "Corsi Online e Formazione Professionale | ElevateHUB" },
      { name: "description", content: "Scopri i corsi online B2B di ElevateHUB: extension ciglia, team building e vendita multicanale, con tier Silver, Bronze e Gold." },
      { property: "og:title", content: "Corsi Online e Formazione Professionale | ElevateHUB" },
      { property: "og:description", content: "Scopri i corsi online B2B di ElevateHUB: extension ciglia, team building e vendita multicanale, con tier Silver, Bronze e Gold." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/training" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Corsi Online e Formazione Professionale | ElevateHUB" },
      { name: "twitter:description", content: "Scopri i corsi online B2B di ElevateHUB: extension ciglia, team building e vendita multicanale, con tier Silver, Bronze e Gold." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/training" }],
  }),
});

/* Static fallback catalogue (shown while /api/courses loads or is empty). */
const FALLBACK_COURSES = [
  { titleKey: "static.vendita_servizi.title", descKey: "static.vendita_servizi.desc" },
  { titleKey: "static.digital_marketing.title", descKey: "static.digital_marketing.desc" },
];

const WHY_CHOOSE_KEYS = ["why_choose.1", "why_choose.2", "why_choose.3", "why_choose.4", "why_choose.5", "why_choose.6"];

/* ------------------------------------------------------------------ */
/*  Hero                                                              */
/* ------------------------------------------------------------------ */

function TrainingHero() {
  const { t } = useLang();
  return (
    <section className="flex items-center bg-slate-900 pt-16">
      <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-amber-500">
            {t("training.hero.badge")}
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            {t("training.hero.title")}
          </h1>
          <p className="mt-6 text-xl leading-relaxed text-gray-300">
            {t("training.hero.para")}
          </p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Digital Training Center — courses + why choose us                 */
/* ------------------------------------------------------------------ */

type ApiCourse = {
  id?: string;
  slug?: string | null;
  title: string;
  subtitle?: string;
  description?: string;
  title_it?: string;
  subtitle_it?: string;
  description_it?: string;
  title_en?: string;
  subtitle_en?: string;
  description_en?: string;
  image_url?: string;
  image_url_en?: string;
  category?: string;
  desc?: string;
};

function TrainingSection() {
  const { user } = useAuth();
  const { t, lang } = useLang();
  const [courses, setCourses] = useState<ApiCourse[] | null>(null);
  useEffect(() => {
    fetch('/api/courses')
      .then(r => r.json())
      .then(d => { if (d.courses?.length) setCourses(d.courses); else setCourses(FALLBACK_COURSES as unknown as ApiCourse[]); })
      .catch(() => setCourses(FALLBACK_COURSES as unknown as ApiCourse[]));
  }, [lang]);

  const shown = courses ?? (FALLBACK_COURSES as unknown as ApiCourse[]);

  return (
    <Section bg="white">

      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((course, i) => {
          const title = (course as any).titleKey
            ? t((course as any).titleKey)
            : pickField(lang, course.title, course.title_it, course.title_en);
          const desc = (course as any).titleKey
            ? t((course as any).descKey)
            : stripHtml(pickField(lang, course.description, course.description_it, course.description_en) || course.desc || "").slice(0, 400);
          const key = course.id ?? `fallback-${i}`;
          return course.id ? (
            <div
              key={key}
              className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-all hover:shadow-md hover:border-amber-300 hover:-translate-y-0.5"
            >
              <Link to="/courses/$courseId" params={{ courseId: course.slug || course.id }} className="block">
                <div className="aspect-video w-full overflow-hidden rounded-t-2xl bg-gradient-to-br from-slate-800 via-slate-700 to-amber-600">{pickImage(lang, course.image_url, course.image_url_en) ? <img src={pickImage(lang, course.image_url, course.image_url_en)} alt={title} className="h-full w-full object-contain" /> : <div className="h-full w-full bg-gradient-to-br from-slate-800 to-amber-500" />}</div>
              </Link>
              <div className="flex flex-1 flex-col p-8">
              <Link to="/courses/$courseId" params={{ courseId: course.slug || course.id }} className="block">
              <div className="mb-4 inline-flex rounded-xl bg-amber-50 p-3">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-amber-500"
                >
                  <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                  <path d="M6 12v5c0 2 3 4 6 4s6-2 6-4v-5" />
                </svg>
              </div>
              <h3 className="mb-3 text-xl font-semibold text-slate-900">
                {title}
              </h3>
              <p className="line-clamp-8 leading-relaxed text-slate-600">{desc}</p>
              </Link>
              <div className="mt-5 border-t border-gray-100 pt-4">
                {user ? (
                  <Link to="/dashboard/student" className="block w-full rounded-lg bg-slate-900 px-4 py-2.5 text-center text-sm font-bold text-white transition hover:bg-slate-800">{t("training.viewCourse")}</Link>
                ) : (
                  <Link to="/courses/$courseId" params={{ courseId: course.slug || course.id }} className="block w-full rounded-lg bg-amber-500 px-4 py-2.5 text-center text-sm font-bold text-slate-900 transition hover:bg-amber-400">{t("training.enroll")}</Link>
                )}
              </div>
              </div>
            </div>
          ) : (
            <div
              key={key}
              className="group rounded-2xl border border-gray-200 bg-white p-8 shadow-sm transition-all hover:shadow-md"
            >
              <div className="mb-4 inline-flex rounded-xl bg-amber-50 p-3">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-amber-500"
                >
                  <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                  <path d="M6 12v5c0 2 3 4 6 4s6-2 6-4v-5" />
                </svg>
              </div>
              <h3 className="mb-3 text-xl font-semibold text-slate-900">
                {title}
              </h3>
              <p className="leading-relaxed text-slate-600">{desc}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-16 rounded-2xl bg-slate-900 px-8 py-12 sm:px-12">
        <h3 className="mb-8 text-center text-2xl font-bold text-white">
          {t("training.whyTitle")}
        </h3>
        <div className="mx-auto grid max-w-4xl gap-4 sm:grid-cols-2">
          {WHY_CHOOSE_KEYS.map((key) => (
            <div key={key} className="flex items-start gap-3">
              <CheckIcon />
              <span className="text-gray-300">{t(key)}</span>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                              */
/* ------------------------------------------------------------------ */

function TrainingPage() {
  const { t } = useLang();
  return (
    <>
      <SeoMeta path="/training" title={t("meta.training.title")} description={t("meta.training.description")} type="website" />
      <Navbar />
      <TrainingHero />
      <TrainingSection />
      <Footer />
    </>
  );
}
