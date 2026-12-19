import { Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useLang, LanguageSwitcher } from "~/lib/i18n";
import { usePwaInstall } from "~/lib/usePwaInstall";

/** Compact install icon (download arrow in a tray). */
export const InstallIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

/**
 * Small install button shown in the navbar on public pages. Visible only when
 * the browser can actually install the PWA (beforeinstallprompt fired) and the
 * app is not already installed. Hidden otherwise — never clutters the navbar.
 */
export function InstallNavButton() {
  const { t } = useLang();
  const { canInstall, install } = usePwaInstall();
  if (!canInstall) return null;
  return (
    <button
      type="button"
      onClick={() => void install()}
      aria-label={t("install.nav.label")}
      title={t("install.nav.label")}
      className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-amber-500 hover:bg-amber-50 hover:text-amber-600"
    >
      <InstallIcon />
      <span className="hidden lg:inline">{t("install.nav.label")}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Icons (inline SVG)                                                */
/* ------------------------------------------------------------------ */

export const MenuIcon = () => (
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
  >
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </svg>
);

export const CloseIcon = () => (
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
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const CheckIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 text-amber-500"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export const StepIcon = ({ num }: { num: number }) => (
  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xl font-bold text-white shadow-lg">
    {num}
  </span>
);

export const ShieldIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 text-amber-500"
  >
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

export const GlobeIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 text-amber-500"
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

export const ClipboardIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 text-amber-500"
  >
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
  </svg>
);

export const UsersIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 text-amber-500"
  >
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

/* ------------------------------------------------------------------ */
/*  Navigation (shared across landing pages)                          */
/* ------------------------------------------------------------------ */

export const NAV_ITEMS = [
  { key: "nav.training", href: "/training" },
  // nav.jobs ("Lavoro") removed from the navbar on owner's request (12/08) —
  // the referral program is still reachable via /referral and the training page.
  { key: "nav.referral", href: "/referral" },
  { key: "nav.transcription", href: "/transcription" },
  { key: "nav.contact", href: "/#contact" },
] as const;

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { t } = useLang();

  return (
    <nav className="fixed top-0 z-50 w-full border-b border-gray-200/60 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <a href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900">
          <img src="/images/logo.png" alt="Elevate Hub logo" className="h-9 w-9 rounded-lg object-contain" />
          Elevate<span className="text-amber-500">Hub</span>
        </a>

        <div className="hidden items-center gap-7 md:flex">
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href} className="text-sm font-medium text-slate-600 transition-colors hover:text-amber-500">
              {t(item.key)}
            </a>
          ))}
          <div className="ml-1 flex items-center gap-2 border-l border-gray-200 pl-5">
            <LanguageSwitcher />
            <InstallNavButton />
            <Link to="/login" className="rounded-full border border-amber-500 px-4 py-2 text-sm font-semibold text-amber-600 transition hover:bg-amber-50">{t("nav.login")}</Link>
            <Link to="/admin" className="rounded-full bg-slate-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">{t("nav.admin")}</Link>
          </div>
        </div>

        <button
          className="rounded-md p-2 text-slate-600 hover:bg-gray-100 md:hidden"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>

      {open && (
        <div className="border-t border-gray-200 bg-white px-4 pb-4 pt-2 md:hidden">
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href} onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-amber-50 hover:text-amber-500">
              {t(item.key)}
            </a>
          ))}
          <div className="mt-2 flex items-center gap-3 border-t border-gray-100 pt-3">
            <LanguageSwitcher />
            <InstallNavButton />
            <Link to="/login" onClick={() => setOpen(false)} className="flex-1 rounded-full border border-amber-500 px-4 py-2 text-center text-sm font-semibold text-amber-600">{t("nav.login")}</Link>
            <Link to="/admin" onClick={() => setOpen(false)} className="flex-1 rounded-full bg-slate-800 px-4 py-2 text-center text-sm font-semibold text-white">{t("nav.admin")}</Link>
          </div>
        </div>
      )}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/*  Section wrapper                                                   */
/* ------------------------------------------------------------------ */

export function Section({
  id,
  bg = "white",
  children,
}: {
  id?: string;
  bg?: "white" | "gray";
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={`scroll-mt-20 py-16 sm:py-20 lg:py-24 ${
        bg === "gray" ? "bg-gray-50" : "bg-white"
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">{children}</div>
    </section>
  );
}

export function SectionHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-12 text-center sm:mb-16">
      {subtitle && (
        <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-amber-500">
          {subtitle}
        </p>
      )}
      <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
        {title}
      </h2>
      {children && (
        <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-slate-600">
          {children}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Footer                                                            */
/* ------------------------------------------------------------------ */

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="border-t border-gray-200 bg-slate-900">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 sm:flex-row sm:px-6 lg:px-8">
        <p className="text-sm text-gray-400">
          &copy; {new Date().getFullYear()} Elevate Hub. {t("footer.rights")}
        </p>
        <div className="flex gap-6 text-sm text-gray-400">
          <a href="/privacy" className="transition-colors hover:text-amber-400">{t("footer.privacy")}</a>
          <a href="#" className="transition-colors hover:text-amber-400">{t("footer.terms")}</a>
          <a href="/transcription" className="transition-colors hover:text-amber-400">{t("footer.transcription")}</a>
          <a href="/admin/jobs" className="transition-colors hover:text-amber-400">{t("footer.admin")}</a>
        </div>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ */
/*  Training data                                                     */
/* ------------------------------------------------------------------ */

export const COURSES = [
  {
    title: "Digital Team Building",
    desc: "Interactive workshops to strengthen collaboration and communication in remote and hybrid teams. Includes hands-on exercises, simulations and strategies to improve distributed teamwork.",
  },
  {
    title: "Selling Services Online",
    desc: "Strategies and techniques to sell consulting, packages and digital services effectively. From building your offer to closing the deal, with real case studies.",
  },
  {
    title: "Digital Marketing",
    desc: "A complete course on SEO, social media marketing, content strategy and advertising to grow your business online. Perfect for marketing teams and entrepreneurs.",
  },
];

export const WHY_CHOOSE = [
  "100% online, learn at your own pace",
  "Expert instructors with hands-on industry experience",
  "Practical exercises and real case studies",
  "Completion certificate for every course",
  "Competitive pricing and flexible payment options",
  "Dedicated support throughout your journey",
];

/* ------------------------------------------------------------------ */
/*  Jobs data                                                         */
/* ------------------------------------------------------------------ */

export const FALLBACK_JOBS = [
  { id: "fallback-1", title: "AI Prompt Engineer", company: "Elevate Hub", description: "Write expert-level prompts to train and evaluate frontier AI models.", perks: ["Remote, flexible hours", "No prior AI/ML experience required", "Training provided"], referral_url: "#contact" },
  { id: "fallback-2", title: "AI Annotation Specialist", company: "Elevate Hub", description: "Evaluate and annotate model responses for accuracy, safety, and quality.", perks: ["Remote, flexible hours", "Part-time: 15–25 hrs/week", "Up to 40 hrs/week available"], referral_url: "#contact" },
  { id: "fallback-3", title: "AI Safety & Red Team Analyst", company: "Elevate Hub", description: "Identify vulnerabilities and test AI model robustness through adversarial testing.", perks: ["Remote, flexible hours", "Cybersecurity background preferred", "Critical safety work"], referral_url: "#contact" },
  { id: "fallback-4", title: "Conversation Classifier", company: "Elevate Hub", description: "Classify prompts and conversations to improve AI model performance.", perks: ["Remote, flexible hours", "Detail-oriented role", "No prior experience needed"], referral_url: "#contact" },
];

export const BENEFITS = [
  "Fully remote & flexible schedule",
  "Competitive pay: $60–$90/hr",
  "Weekly payments via Stripe or Wise",
  "Work with leading AI labs on frontier models",
];

export type PublicJob = { id?: string; title: string; company: string; description: string; perks: string[]; referral_url: string; image_url?: string | null };

export function ApplyModal({ job, onClose }: { job: PublicJob; onClose: () => void }) {
  const { t } = useLang();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name || !email) return;
    setSubmitting(true);
    setError("");
    try {
      const r = await fetch("/api/jobs/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_id: job.id,
          name,
          email,
          message: message || undefined,
          resume_url: resumeUrl || undefined,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed to submit");
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("apply.errorSubmit"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {done ? (
          <div className="py-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <CheckIcon />
            </div>
            <h3 className="text-xl font-bold text-slate-900">{t("apply.submitted")}</h3>
            <p className="mt-2 text-slate-600">{t("apply.review", { title: job.title })}</p>
            <button onClick={onClose} className="mt-6 rounded-lg bg-amber-500 px-6 py-2.5 font-semibold text-slate-900">{t("apply.close")}</button>
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-bold text-slate-900">{t("apply.title", { title: job.title })}</h3>
              <button onClick={onClose} className="rounded-full p-1 text-slate-400 hover:bg-gray-100 hover:text-slate-600">
                <CloseIcon />
              </button>
            </div>
            <p className="mb-4 text-sm text-slate-500">{job.company}</p>
            {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <form onSubmit={submit} className="space-y-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">{t("apply.name")}</span>
                <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2.5 text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20" placeholder={t("apply.namePlaceholder")} />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">{t("apply.email")}</span>
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2.5 text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20" placeholder={t("apply.emailPlaceholder")} />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">{t("apply.message")}</span>
                <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2.5 text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20" placeholder={t("apply.messagePlaceholder")} />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">{t("apply.resume")}</span>
                <input type="url" value={resumeUrl} onChange={(e) => setResumeUrl(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2.5 text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20" placeholder={t("apply.resumePlaceholder")} />
              </label>
              <button disabled={submitting} className="w-full rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white hover:bg-amber-500 hover:text-slate-900 disabled:opacity-50">
                {submitting ? t("apply.submitting") : t("apply.submit")}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Referral data                                                     */
/* ------------------------------------------------------------------ */

export const REFERRAL_STEPS = [
  { num: 1, title: "Sign Up", desc: "Create your free account on our platform." },
  { num: 2, title: "Get Your Code", desc: "Generate your unique, personalized referral code." },
  { num: 3, title: "Share It", desc: "Send your code to friends, colleagues, or your social media audience." },
  { num: 4, title: "Earn Rewards", desc: "Receive compensation for every successful referral." },
];

export type ReferralSummary = {
  total: number;
  total_clicks: number;
  total_conversions: number;
  total_earnings: number;
};

/** Fetches referral summary stats for the logged-in user (if any). */
export function useReferralSummary(email: string | null | undefined): ReferralSummary | null {
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  useEffect(() => {
    if (!email) {
      setSummary(null);
      return;
    }
    let cancelled = false;
    fetch("/api/referral/dashboard", { headers: { Authorization: `Bearer ${email}` } })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d.summary) setSummary(d.summary);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [email]);
  return summary;
}
