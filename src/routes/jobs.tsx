import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "~/lib/auth";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";
import {
  Navbar,
  Footer,
  Section,
  SectionHeader,
  CheckIcon,
  StepIcon,
  ApplyModal,
  FALLBACK_JOBS,
  useReferralSummary,
  type PublicJob,
} from "~/components/LandingShared";

export const Route = createFileRoute("/jobs")({
  component: JobsPage,
  head: () => ({
    meta: [
      { title: "Lavoro e Programma Referral | ElevateHUB" },
      { name: "description", content: "Programma referral ElevateHUB: guadagna il 10% su ogni vendita confermata che hai segnalato e offri ai tuoi amici il 20% di sconto." },
      { property: "og:title", content: "Lavoro e Programma Referral | ElevateHUB" },
      { property: "og:description", content: "Programma referral ElevateHUB: guadagna il 10% su ogni vendita confermata che hai segnalato e offri ai tuoi amici il 20% di sconto." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/jobs" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Lavoro e Programma Referral | ElevateHUB" },
      { name: "twitter:description", content: "Programma referral ElevateHUB: guadagna il 10% su ogni vendita confermata che hai segnalato e offri ai tuoi amici il 20% di sconto." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/jobs" }],
  }),
});

const BENEFIT_KEYS = ["jobs.benefit.1", "jobs.benefit.2", "jobs.benefit.3", "jobs.benefit.4"];

const REFERRAL_STEP_KEYS = [
  { titleKey: "referral.step1.title", descKey: "referral.step1.desc" },
  { titleKey: "referral.step2.title", descKey: "referral.step2.desc" },
  { titleKey: "referral.step3.title", descKey: "referral.step3.desc" },
  { titleKey: "referral.step4.title", descKey: "referral.step4.desc" },
];

/* ------------------------------------------------------------------ */
/*  Hero                                                              */
/* ------------------------------------------------------------------ */

function JobsHero() {
  const { t } = useLang();
  return (
    <section className="flex items-center bg-slate-900 pt-16">
      <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-amber-500">
            {t("jobs.hero.badge")}
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            {t("jobs.hero.title")}
          </h1>
          <p className="mt-6 text-xl leading-relaxed text-gray-300">
            {t("jobs.hero.para")}
          </p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  AI Training Job Board (with Apply modal)                          */
/*  NOTE: temporarily hidden from the page (owner request, 12/08).    */
/*  The component is kept in place so restoring is trivial:           */
/*  just uncomment <JobsSection /> in JobsPage below.                 */
/* ------------------------------------------------------------------ */

function JobsSection() {
  const { t } = useLang();
  const [jobs, setJobs] = useState<PublicJob[] | null>(null);
  const [applyJob, setApplyJob] = useState<PublicJob | null>(null);

  useEffect(() => {
    fetch("/api/jobs")
      .then((r) => r.json())
      .then((d) => setJobs(Array.isArray(d.jobs) && d.jobs.length ? d.jobs : FALLBACK_JOBS))
      .catch(() => setJobs(FALLBACK_JOBS));
  }, []);

  const displayedJobs = jobs ?? FALLBACK_JOBS;

  return (
    <Section bg="gray">

      <div className="grid gap-6 sm:grid-cols-2">
        {jobs === null
          ? [1, 2, 3, 4].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-2xl border border-gray-200 bg-white p-8">
                <div className="h-6 w-2/3 rounded bg-gray-200" />
                <div className="mt-5 h-4 w-full rounded bg-gray-100" />
                <div className="mt-3 h-4 w-5/6 rounded bg-gray-100" />
              </div>
            ))
          : displayedJobs.map((job) => (
              <div key={job.id ?? job.title} className="flex flex-col rounded-2xl border border-gray-200 bg-white p-8 shadow-sm transition-all hover:shadow-md">
                <p className="mb-1 text-sm font-medium text-amber-600">{job.company}</p>
                <h3 className="mb-2 text-xl font-semibold text-slate-900">{job.title}</h3>
                <p className="mb-4 leading-relaxed text-slate-600">{job.description}</p>
                <div className="mb-6 flex flex-wrap gap-2">
                  {job.perks.map((perk) => (
                    <span key={perk} className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                      {perk}
                    </span>
                  ))}
                </div>
                <div className="mt-auto flex gap-3">
                  <button
                    onClick={() => setApplyJob(job)}
                    className="inline-flex rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-500 hover:text-slate-900"
                  >
                    {t("jobs.applyNow")}
                  </button>
                  <a
                    href={job.referral_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-slate-900 hover:text-slate-900"
                  >
                    {t("jobs.externalLink")}
                  </a>
                </div>
              </div>
            ))}
      </div>
      <p className="mt-5 text-center text-sm text-slate-500">{t("jobs.updated")}</p>

      <div className="mt-16 rounded-2xl border border-amber-200 bg-amber-50 px-8 py-10 sm:px-12">
        <h3 className="mb-6 text-center text-2xl font-bold text-slate-900">
          {t("jobs.benefitsTitle")}
        </h3>
        <div className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-2">
          {BENEFIT_KEYS.map((key) => (
            <div key={key} className="flex items-start gap-3">
              <CheckIcon />
              <span className="font-medium text-slate-700">{t(key)}</span>
            </div>
          ))}
        </div>
      </div>

      {applyJob && <ApplyModal job={applyJob} onClose={() => setApplyJob(null)} />}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Referral Program (with code entry form + logged-in stats)         */
/* ------------------------------------------------------------------ */

function ReferralSection() {
  const { user } = useAuth();
  const { t } = useLang();
  const summary = useReferralSummary(user?.email ?? null);
  const [refCode, setRefCode] = useState("");
  const [refStatus, setRefStatus] = useState<"idle" | "checking" | "valid" | "invalid">("idle");
  const [refError, setRefError] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [generateStatus, setGenerateStatus] = useState<"idle" | "generating" | "showing" | "error">("idle");
  const [copied, setCopied] = useState(false);

  const generateReferralCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!ownerEmail.trim()) return;
    setGenerateStatus("generating"); setRefError(""); setCopied(false);
    try {
      const r = await fetch("/api/referral/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: ownerEmail.trim() }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || t("referral.generateError"));
      setGeneratedCode(d.code); setGenerateStatus("showing");
    } catch (err) { setRefError(err instanceof Error ? err.message : t("referral.generateError")); setGenerateStatus("error"); }
  };

  const copyCode = async () => {
    if (!generatedCode) return;
    await navigator.clipboard.writeText(generatedCode); setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const applyReferralCode = async () => {
    if (!refCode.trim()) return;
    setRefStatus("checking");
    setRefError("");
    try {
      const r = await fetch(`/api/referral/stats?code=${encodeURIComponent(refCode.trim())}`);
      const d = await r.json();
      if (r.ok && d.code) {
        document.cookie = `ref_code=${encodeURIComponent(refCode.trim())}; path=/; max-age=2592000; SameSite=Lax`;
        setRefStatus("valid");
      } else {
        setRefStatus("invalid");
        setRefError(t("referral.notFound"));
      }
    } catch {
      setRefStatus("invalid");
      setRefError(t("referral.unableVerify"));
    }
  };

  return (
    <Section id="referral" bg="white">
      <SectionHeader title={t("referral.title")} subtitle={t("referral.subtitle")}>
        {t("referral.desc")}
      </SectionHeader>

      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {REFERRAL_STEP_KEYS.map((step, i) => (
          <div key={step.titleKey} className="text-center">
            <div className="mx-auto mb-4 flex items-center justify-center">
              <StepIcon num={i + 1} />
            </div>
            <h3 className="mb-2 text-lg font-semibold text-slate-900">{t(step.titleKey)}</h3>
            <p className="leading-relaxed text-slate-600">{t(step.descKey)}</p>
          </div>
        ))}
      </div>

      {/* Generate-your-code box moved above the reward box (owner request, 12/08) */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white px-8 py-8 shadow-sm">
        <h3 className="mb-2 text-center text-xl font-bold text-slate-900">{t("referral.generateTitle")}</h3>
        <p className="mb-6 text-center text-slate-600">{t("referral.generateDesc")}</p>
        <form onSubmit={generateReferralCode} className="mx-auto flex max-w-md flex-col gap-3 sm:flex-row">
          <input required type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="you@example.com" className="flex-1 rounded-lg border border-gray-300 px-4 py-3 text-slate-900 placeholder-gray-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20" />
          <button type="submit" disabled={generateStatus === "generating"} className="rounded-lg bg-amber-500 px-6 py-3 font-semibold text-slate-900 hover:bg-amber-400 disabled:opacity-50">{generateStatus === "generating" ? t("referral.generating") : t("referral.generateBtn")}</button>
        </form>
        {generateStatus === "showing" && <div className="mx-auto mt-6 max-w-md rounded-xl bg-amber-50 p-5 text-center">
          <div className="flex items-center justify-center gap-3"><code className="text-xl font-bold tracking-wider text-slate-900">{generatedCode}</code><button type="button" onClick={copyCode} className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-sm font-semibold text-amber-700 hover:bg-amber-100">{copied ? t("referral.copied") : t("referral.copy")}</button></div>
          <p className="mt-3 break-all text-sm text-slate-600">https://site-phi-six-14.vercel.app/ref/{generatedCode}</p>
        </div>}
        {generateStatus === "error" && <p className="mt-4 text-center text-sm text-red-600">{refError}</p>}
      </div>

      {/* Referrer reward — 10% of each discounted purchase (owner rule) */}
      <div className="mx-auto mt-12 max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 px-8 py-8 text-center">
        <h3 className="text-xl font-bold text-slate-900">{t("referral.rewardTitle")}</h3>
        <p className="mt-3 leading-relaxed text-slate-700">{t("referral.rewardDesc")}</p>
        {/* Buyer benefit highlight (owner request, 12/08): the person using the code gets 20% off too */}
        <p className="mt-3 text-lg font-bold text-amber-700">🎁 {t("referral.refereeBenefit")}</p>
        <a href="/referral" className="mt-5 inline-block font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-600">
          {t("referral.howItWorks")} →
        </a>
      </div>

      <div className="mt-12 rounded-2xl bg-slate-900 px-8 py-8 text-center">
        <p className="text-lg leading-relaxed text-gray-300">
          {t("referral.trackDesc")}
        </p>
      </div>

      {/* Referral code entry form */}
      <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 px-8 py-8">
        <h3 className="mb-2 text-center text-xl font-bold text-slate-900">
          {t("referral.haveCode")}
        </h3>
        <p className="mb-6 text-center text-slate-600">
          {t("referral.enterCode")}
        </p>
        <div className="mx-auto flex max-w-md flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={refCode}
            onChange={(e) => { setRefCode(e.target.value); setRefStatus("idle"); setRefError(""); }}
            placeholder={t("referral.placeholder")}
            className="flex-1 rounded-lg border border-gray-300 px-4 py-3 text-slate-900 placeholder-gray-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
          <button
            onClick={applyReferralCode}
            disabled={refStatus === "checking" || !refCode.trim()}
            className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white hover:bg-amber-500 hover:text-slate-900 disabled:opacity-50"
          >
            {refStatus === "checking" ? t("referral.checking") : t("referral.apply")}
          </button>
        </div>
        {refStatus === "valid" && (
          <p className="mt-4 text-center font-medium text-green-700">
            {t("referral.valid")}
          </p>
        )}
        {refStatus === "invalid" && refError && (
          <p className="mt-4 text-center text-sm text-red-600">{refError}</p>
        )}
      </div>

      {/* Logged-in referral stats */}
      {user && summary && (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white px-8 py-8 shadow-sm">
          <h3 className="mb-6 text-center text-xl font-bold text-slate-900">{t("referral.yourStats")}</h3>
          <div className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
              <p className="text-2xl font-bold text-slate-900">{summary.total}</p>
              <p className="text-sm text-slate-500">{t("referral.totalRef")}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
              <p className="text-2xl font-bold text-slate-900">{summary.total_clicks}</p>
              <p className="text-sm text-slate-500">{t("referral.totalClicks")}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
              <p className="text-2xl font-bold text-slate-900">{summary.total_conversions}</p>
              <p className="text-sm text-slate-500">{t("referral.conversions")}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
              <p className="text-2xl font-bold text-slate-900">&euro;{summary.total_earnings.toFixed(2)}</p>
              <p className="text-sm text-slate-500">{t("referral.earnings")}</p>
            </div>
          </div>
          <p className="mt-4 text-center text-xs font-semibold uppercase tracking-wide text-amber-600">
            ⏳ {t("referral.earningsPending")}
          </p>
          <p className="mt-2 text-center text-sm text-slate-500">
            {t("referral.manageCodes")}{" "}
            <a href="/dashboard/referral" className="font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-600">{t("referral.dashboardLink")}</a>.
          </p>
        </div>
      )}

    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                              */
/* ------------------------------------------------------------------ */

function JobsPage() {
  const { t } = useLang();
  return (
    <>
      <SeoMeta path="/jobs" title={t("meta.jobs.title")} description={t("meta.jobs.description")} type="website" />
      <Navbar />
      {/* Single H1 for /jobs: the dark hero band is hidden on purpose (owner, 12/08),
          so the page heading is provided screen-reader-visible only. */}
      <h1 className="sr-only">{t("jobs.hero.title")}</h1>
      {/* Dark hero band temporarily hidden (owner request, 12/08) — the page
          opens directly with the referral section, as intended. Restore by
          uncommenting <JobsHero /> below (the component definition above is
          kept in place, same pattern as the hidden <JobsSection />). */}
      {/* <JobsHero /> */}
      {/* job board temporarily hidden (owner, 12/08) — referral section stays.
          Restore the job board by uncommenting the line below. */}
      {/* <JobsSection /> */}
      <ReferralSection />
      <Footer />
    </>
  );
}
