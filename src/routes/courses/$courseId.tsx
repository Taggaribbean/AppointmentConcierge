import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import RichText from "~/components/RichText";
import { stripHtml } from "~/lib/sanitize-html";
import { SeoMeta, SITE_BASE } from "~/components/SeoMeta";
import { Navbar, Footer } from "~/components/LandingShared";
import { useLang, pickField, pickImage } from "~/lib/i18n";
import { useAuth } from "~/lib/auth";
import { SILVER_50_LINK, BRONZE_50_LINK } from "~/lib/payments";
import { trackViewContent } from "~/lib/facebookPixel";
export const Route = createFileRoute("/courses/$courseId")({
  component: CourseDetail,
  head: ({ params }) => ({
    meta: [
      { title: "Corso Online | ElevateHUB" },
      { name: "description", content: "Corso online professionale su ElevateHUB: formazione digitale, lezioni video, materiali PDF e certificazione." },
      { property: "og:title", content: "Corso Online | ElevateHUB" },
      { property: "og:description", content: "Corso online professionale su ElevateHUB: formazione digitale, lezioni video, materiali PDF e certificazione." },
      { property: "og:type", content: "article" },
      { property: "og:url", content: `${SITE_BASE}/courses/${params.courseId}` },
      { property: "og:image", content: `${SITE_BASE}/images/og-image.png` },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Corso Online | ElevateHUB" },
      { name: "twitter:description", content: "Corso online professionale su ElevateHUB: formazione digitale, lezioni video, materiali PDF e certificazione." },
      { name: "twitter:image", content: `${SITE_BASE}/images/og-image.png` },
    ],
    links: [{ rel: "canonical", href: `${SITE_BASE}/courses/${params.courseId}` }],
  }),
});
type Course = {
  id: string;
  slug?: string | null;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  price_cents: number;
  image_url: string;
  video_url: string;
  pdf_url: string;
  pdf_urls: string[] | string;
  created_at: string;
  title_it?: string;
  subtitle_it?: string;
  description_it?: string;
  video_url_it?: string;
  pdf_urls_it?: string[] | string;
};
type Review = { id: string; student_name: string; rating: number; text: string; created_at: string };
const categoryLabels: Record<string, string> = {
  team_building: "Team Building",
  vendita_servizi: "Online Sales",
  digital_marketing: "Digital Marketing",
};
function getYouTubeEmbed(url: string): string | null {
  if (!url) return null;
  const watchMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
  if (watchMatch) return `https://www.youtube.com/embed/${watchMatch[1]}`;
  const embedMatch = url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]+)/);
  if (embedMatch) return url;
  const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  if (url.includes("embed") || url.includes("player")) return url;
  return null;
}
function CheckIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-amber-500">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
type TierCardProps = {
  emoji: string;
  name: string;
  price: string;
  tagline: string;
  features: string[];
  highlight?: boolean;
  badge?: string;
  footnote?: string;
  selected: boolean;
  requiresPhone?: boolean;
  onSelect: () => void;
};
function TierCard({ emoji, name, price, tagline, features, highlight, badge, footnote, selected, requiresPhone, onSelect }: TierCardProps) {
  const { t } = useLang();
  return (
    <div
      role="radio"
      aria-checked={selected}
      aria-label={name}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(); } }}
      className={`relative flex cursor-pointer flex-col rounded-2xl border bg-white p-8 shadow-sm transition-all hover:shadow-md ${selected ? "border-amber-500 ring-2 ring-amber-400/60" : highlight ? "border-amber-400 ring-2 ring-amber-400/40" : "border-slate-200"}`}
    >
      {badge && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-500 px-4 py-1 text-xs font-bold uppercase tracking-wider text-slate-900">
          {badge}
        </span>
      )}
      {/* selection indicator (radio/checkmark) */}
      <span className={`absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${selected ? "border-amber-500 bg-amber-500 text-white" : "border-slate-300 bg-white text-transparent"}`}>
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
      </span>
      <div className="text-center">
        <div className="text-4xl">{emoji}</div>
        <h3 className="mt-3 text-xl font-bold text-slate-900">{name}</h3>
        <p className="mt-1 text-sm text-slate-500">{tagline}</p>
        <div className="mt-4">
          <span className="text-4xl font-extrabold text-slate-900">{price}</span>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-400">{t("course.singlePayment")}</p>
        </div>
      </div>
      <ul className="mt-6 flex-1 space-y-3">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-600">
            <CheckIcon />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      {requiresPhone && (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-center text-xs font-semibold text-slate-500">📞 {t("course.checkout.phoneRequiredBadge")}</p>
      )}
      {footnote && <p className="mt-3 text-center text-xs text-slate-400">{footnote}</p>}
    </div>
  );
}
function Stars({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5 text-amber-400" aria-label={`${rating} su 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill={n <= rating ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" className="h-4 w-4">
          <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.29 3.95a1 1 0 0 0 .95.7h4.16c.97 0 1.37 1.24.59 1.81l-3.37 2.44a1 1 0 0 0-.36 1.12l1.29 3.95c.3.92-.75 1.69-1.54 1.12l-3.36-2.44a1 1 0 0 0-1.18 0l-3.36 2.44c-.79.57-1.84-.2-1.54-1.12l1.29-3.95a1 1 0 0 0-.36-1.12L2.06 9.4c-.78-.57-.38-1.81.59-1.81h4.16a1 1 0 0 0 .95-.7l1.29-3.95Z" />
        </svg>
      ))}
    </div>
  );
}
function relativeDate(iso: string, t: (k: string, v?: Record<string, string | number>) => string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return t("course.relative.today");
  if (days === 1) return t("course.relative.yesterday");
  if (days < 30) return t("course.relative.days", { days });
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? t("course.relative.month") : t("course.relative.months", { months });
  const years = Math.floor(months / 12);
  return years === 1 ? t("course.relative.year") : t("course.relative.years", { years });
}
function ReviewCard({ review }: { review: Review }) {
  const { t } = useLang();
  return (
    <figure className="w-80 shrink-0 snap-start rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <figcaption className="font-bold text-slate-900">{review.student_name}</figcaption>
        <span className="text-xs font-semibold text-slate-400">{relativeDate(review.created_at, t)}</span>
      </div>
      <div className="mt-2"><Stars rating={review.rating} /></div>
      <blockquote className="mt-3 text-sm leading-relaxed text-slate-600">“{review.text}”</blockquote>
    </figure>
  );
}
function PromoModal({ onClose }: { onClose: () => void }) {
  const { t } = useLang();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(false);
  const claim = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().toUpperCase() === "ELEVATE50") {
      setError(null);
      setClaimed(true);
      window.open(SILVER_50_LINK, "_blank", "noopener");
    } else {
      setError(t("course.promo.error"));
    }
  };
  const priceLine = (label: string, oldPrice: string, newPrice: string) => (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <span className="text-sm font-bold text-slate-900">
        <span className="mr-2 text-slate-400 line-through">{oldPrice}</span>
        <span className="text-amber-600">{newPrice}</span>
      </span>
    </div>
  );
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="relative w-full max-w-md rounded-2xl border-t-4 border-amber-500 bg-white p-8 shadow-2xl">
        <button onClick={onClose} aria-label={t("course.promo.close")}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-700">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
        {!claimed ? (
          <>
            <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-700">{t("course.promo.badge")}</span>
            <h3 className="mt-3 text-2xl font-extrabold text-slate-900">{t("course.promo.title")}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">{t("course.promo.subtitle")}</p>
            <div className="mt-5 space-y-2.5">
              {priceLine(t("course.promo.silver"), t("course.promo.silverOld"), t("course.promo.silverNew"))}
              {priceLine(t("course.promo.bronze"), t("course.promo.bronzeOld"), t("course.promo.bronzeNew"))}
            </div>
            <form onSubmit={claim} className="mt-6 space-y-3">
              <div>
                <label htmlFor="promo-code" className="mb-1.5 block text-xs font-semibold text-slate-500">{t("course.promo.code")}</label>
                <input
                  id="promo-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off"
                  placeholder={t("course.promo.placeholder")}
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-center text-base font-bold uppercase tracking-widest text-slate-900 placeholder:font-normal placeholder:normal-case placeholder:tracking-normal focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
                />
              </div>
              {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{error}</p>}
              <button type="submit" className="w-full rounded-lg bg-amber-500 px-6 py-3.5 text-sm font-bold text-slate-900 shadow transition-all hover:bg-amber-400">
                {t("course.promo.claim")}
              </button>
            </form>
            <button onClick={onClose} className="mt-3 w-full text-center text-xs font-semibold text-slate-400 transition hover:text-slate-600">
              {t("course.promo.later")}
            </button>
          </>
        ) : (
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-2xl">&#127881;</div>
            <h3 className="mt-4 text-2xl font-extrabold text-slate-900">{t("course.promo.successTitle")}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">{t("course.promo.successDesc")}</p>
            <div className="mt-6 space-y-3">
              <a href={SILVER_50_LINK} target="_blank" rel="noopener" className="block w-full rounded-lg bg-amber-500 px-6 py-3.5 text-sm font-bold text-slate-900 shadow transition-all hover:bg-amber-400">
                {t("course.promo.openSilver")}
              </a>
              <a href={BRONZE_50_LINK} target="_blank" rel="noopener" className="block w-full rounded-lg border-2 border-slate-200 bg-white px-6 py-3 text-sm font-bold text-slate-700 transition hover:border-amber-300 hover:text-amber-700">
                {t("course.promo.openBronze")}
              </a>
            </div>
            <button onClick={onClose} className="mt-4 text-xs font-semibold text-slate-400 transition hover:text-slate-600">{t("course.promo.close")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
function CourseDetail() {
  const { courseId } = Route.useParams();
  const { t, lang } = useLang();
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrolled, setEnrolled] = useState(false);
  const [enrollmentId, setEnrollmentId] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);
  const [tierOrder, setTierOrder] = useState<{ tier: "bronze" | "gold" | "platinum"; orderId: string } | null>(null);
  const [tierVerifying, setTierVerifying] = useState(false);
  const [tierVerified, setTierVerified] = useState(false);
  const [tierVerifyMsg, setTierVerifyMsg] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);
  const { user } = useAuth();
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [checkoutPhone, setCheckoutPhone] = useState("");
  const [checkoutReferral, setCheckoutReferral] = useState("");
  const [selectedTier, setSelectedTier] = useState<"silver" | "bronze" | "gold" | "platinum" | null>(null);
  const [checkoutMsg, setCheckoutMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [buying, setBuying] = useState(false);
  const checkoutMsgRef = useRef<HTMLParagraphElement | null>(null);
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // Prefill email from the logged-in user or the last enrollment email.
  useEffect(() => {
    let prefilled = user?.email || "";
    if (!prefilled) {
      try { prefilled = sessionStorage.getItem("elevate_enrollment_email") || ""; } catch { /* ignore */ }
    }
    setCheckoutEmail(prefilled);
  }, [user]);
  // Scroll the result message into view after a submit attempt.
  useEffect(() => {
    if (checkoutMsg) checkoutMsgRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [checkoutMsg]);
  useEffect(() => {
    if (!course) return;
    fetch(`/api/courses/${course.id}/reviews`)
      .then(r => r.json())
      .then(d => setReviews(Array.isArray(d.reviews) ? d.reviews : []))
      .catch(() => setReviews([]));
  }, [course?.id]);
  // Meta Pixel: track course ViewContent (remarketing) once per course visit.
  // Deduped via ref so re-renders / hydration double-mounts don't fire twice.
  const viewContentTracked = useRef<string>("");
  useEffect(() => {
    if (!course) return;
    if (viewContentTracked.current === course.id) return;
    viewContentTracked.current = course.id;
    const ct = pickField(lang, course.title, course.title_it, course.title_en);
    trackViewContent(course.id, ct, course.price_cents / 100);
  }, [course?.id, lang]);
  // 40-second discount popup: fires once per session (localStorage flag set
  // as soon as it is shown or dismissed; timer cleared on unmount).
  useEffect(() => {
    if (!course) return;
    const timer = setTimeout(() => {
      try {
        if (localStorage.getItem("elevate_promo50_shown")) return;
        localStorage.setItem("elevate_promo50_shown", "1");
      } catch { /* storage unavailable — still show */ }
      setPromoOpen(true);
    }, 40000);
    return () => clearTimeout(timer);
  }, [course]);
  useEffect(() => {
    fetch(`/api/courses/${courseId}`)
      .then(r => r.json())
      .then(d => { setCourse(d.course || null); setLoading(false); })
      .catch(() => setLoading(false));
  }, [courseId]);
  const handleSilverEnroll = async (email: string, referralCode?: string) => {
    const r = await fetch("/api/enrollments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, courseId: course?.id ?? courseId, referralCode: referralCode || "" }),
    });
    const d = await r.json();
    if (r.ok) {
      setEnrolled(true);
      if (d.enrollment?.id) {
        setEnrollmentId(d.enrollment.id);
        sessionStorage.setItem("elevate_enrollment_email", email);
        sessionStorage.setItem("elevate_enrollment_id", d.enrollment.id);
      }
      if (d.payment_link) window.open(d.payment_link, "_blank", "noopener");
      let message = t("course.enrollMsg");
      if (referralCode && d.referral_applied) message = t("course.referralApplied");
      else if (referralCode && !d.referral_applied) message = t("course.referralInvalid");
      return { ok: true, message };
    }
    return { ok: false, message: d.error || t("course.enrollErr") };
  };
  const handleTierOrder = (tier: "bronze" | "gold" | "platinum") => async (email: string, phone?: string, referralCode?: string) => {
    const r = await fetch("/api/tier-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, courseId: course?.id ?? courseId, tier, phone: phone || "", referralCode: referralCode || "" }),
    });
    const d = await r.json();
    if (r.ok) {
      if (d.payment_link) window.open(d.payment_link, "_blank", "noopener");
      if (d.order?.id) {
        setTierOrder({ tier, orderId: d.order.id });
        sessionStorage.setItem("elevate_tier_email", email);
        sessionStorage.setItem("elevate_tier_order_id", d.order.id);
        setTierVerified(false);
        setTierVerifyMsg(null);
      }
      let message = t("course.orderMsg");
      if (d.promo_applied) message = t("course.promoApplied");
      else if ((tier === "bronze" || tier === "platinum") && referralCode && d.referral_applied) message = t("course.referralApplied");
      else if ((tier === "bronze" || tier === "platinum") && referralCode && !d.referral_applied) message = t("course.referralInvalid");
      return { ok: true, message };
    }
    return { ok: false, message: d.error || t("course.orderErr") };
  };
  const handleBuy = async () => {
    const email = checkoutEmail.trim();
    if (!selectedTier) {
      setCheckoutMsg({ ok: false, text: t("course.checkout.selectTier") });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setCheckoutMsg({ ok: false, text: t("course.checkout.emailInvalid") });
      return;
    }
    if (selectedTier === "platinum" && !checkoutPhone.trim()) {
      setCheckoutMsg({ ok: false, text: t("course.checkout.phoneRequired") });
      return;
    }
    setBuying(true);
    setCheckoutMsg(null);
    const referral = checkoutReferral.trim();
    try {
      let res: { ok: boolean; message?: string };
      if (selectedTier === "silver") {
        res = await handleSilverEnroll(email, referral || undefined);
      } else {
        res = await handleTierOrder(selectedTier)(email, checkoutPhone.trim() || undefined, referral || undefined);
      }
      setCheckoutMsg({ ok: res.ok, text: res.message || (res.ok ? t("course.done") : t("course.error")) });
    } catch {
      setCheckoutMsg({ ok: false, text: t("course.networkError") });
    }
    setBuying(false);
  };
  const handleVerify = async () => {
    if (!enrollmentId) return;
    const email = sessionStorage.getItem("elevate_enrollment_email") || "";
    setVerifying(true);
    try {
      const r = await fetch("/api/enrollments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, enrollmentId }),
      });
      if (r.ok) setVerified(true);
    } catch { /* keep state */ }
    setVerifying(false);
  };
  const handleTierVerify = async () => {
    if (!tierOrder) return;
    const email = sessionStorage.getItem("elevate_tier_email") || "";
    setTierVerifying(true);
    setTierVerifyMsg(null);
    try {
      const r = await fetch("/api/tier-orders/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, orderId: tierOrder.orderId }),
      });
      const d = await r.json();
      if (r.ok) {
        setTierVerified(true);
        setTierVerifyMsg(tierOrder.tier === "bronze" ? t("course.confirmBronzeSuccess") : tierOrder.tier === "platinum" ? t("course.confirmPlatinumSuccess") : t("course.confirmGoldSuccess"));
      } else {
        setTierVerifyMsg(d.error || t("course.confirmErr"));
      }
    } catch {
      setTierVerifyMsg(t("course.confirmErr"));
    }
    setTierVerifying(false);
  };
  if (loading) return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
    </main>
  );
  if (!course) return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <h1 className="text-3xl font-extrabold text-slate-900">{t("course.notFound")}</h1>
      <Link to="/training" className="mt-6 rounded-lg bg-amber-500 px-6 py-3 font-bold text-slate-900 hover:bg-amber-400">{t("course.backToCourses").replace("← ", "")}</Link>
    </main>
  );
  const cTitle = pickField(lang, course.title, course.title_it, course.title_en);
  const cSubtitle = pickField(lang, course.subtitle, course.subtitle_it, course.subtitle_en);
  const cDesc = pickField(lang, course.description, course.description_it, course.description_en);
  const cVideo = pickField(lang, course.video_url, course.video_url_it);
  const embedUrl = getYouTubeEmbed(cVideo);
  const isUploadedVideo = cVideo && !embedUrl;
  const priceEuros = (course.price_cents / 100).toFixed(2);
  let galleryImages: string[] = [];
  try { galleryImages = Array.isArray((course as any).gallery_images) ? (course as any).gallery_images : JSON.parse((course as any).gallery_images || "[]"); } catch { galleryImages = []; }
  const courseSlug = course.slug || courseId;
  const courseUrl = `${SITE_BASE}/courses/${courseSlug}`;
  const metaDesc =
    cSubtitle ||
    (cDesc ? stripHtml(cDesc).replace(/\s+/g, " ").trim().slice(0, 155) : t("meta.course.genericDescription"));
  const courseLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: cTitle,
    description: metaDesc,
    url: courseUrl,
    provider: { "@type": "Organization", name: "ElevateHUB", url: SITE_BASE },
    offers: {
      "@type": "Offer",
      price: Number(priceEuros),
      priceCurrency: "EUR",
      url: courseUrl,
    },
  };
  if (course.image_url) courseLd.image = pickImage(lang, course.image_url, course.image_url_en);
  if (Array.isArray(reviews) && reviews.length) {
    const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
    courseLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(avg.toFixed(1)),
      reviewCount: reviews.length,
      bestRating: 5,
    };
  }
  const silverFeatures = [t("course.silverFeat.1"), t("course.silverFeat.2"), t("course.silverFeat.3")];
  const bronzeFeatures = [t("course.bronzeFeat.1"), t("course.bronzeFeat.2"), t("course.bronzeFeat.3")];
  const goldFeatures = [t("course.goldFeat.1"), t("course.goldFeat.2"), t("course.goldFeat.3")];
  const platinumFeatures = [t("course.platinumFeat.1"), t("course.platinumFeat.2"), t("course.platinumFeat.3")];
  return (
    <>
      <SeoMeta
        path={courseSlug ? `/courses/${courseSlug}` : `/courses/${courseId}`}
        title={t("meta.course.title", { title: cTitle })}
        description={metaDesc}
        type="article"
        image={pickImage(lang, course.image_url, course.image_url_en) || undefined}
        jsonLd={courseLd}
      />
      <Navbar />
      <main className="min-h-screen bg-slate-50">
      {/* 1) Course image full-width at the top - no overlay, no absolute text */}
      {pickImage(lang, course.image_url, course.image_url_en) ? (
        <div className="w-full bg-slate-100">
          <img
            src={pickImage(lang, course.image_url, course.image_url_en)}
            alt={cTitle}
            className="mx-auto h-[300px] w-full object-contain sm:h-[420px] lg:h-[500px]"
            onError={(e) => { (e.target as HTMLElement).style.display = "none"; }}
          />
        </div>
      ) : (
        <div className="h-48 w-full bg-gradient-to-br from-slate-800 via-slate-700 to-amber-600" />
      )}

      {/* 2) Title / subtitle / video / description - video right under the subtitle */}
      <section className="mx-auto max-w-5xl px-4 pt-10 sm:px-6 lg:px-8">
        <Link to="/training" className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-amber-600">
          &larr; {t("course.backToCourses").replace("← ", "")}
        </Link>
        <span className="inline-block rounded-full bg-amber-100 px-4 py-1 text-sm font-semibold text-amber-700">
          {categoryLabels[course.category] || course.category}
        </span>
        <h1 className="mt-4 text-xl text-slate-600">{cTitle}</h1>
        {cSubtitle && <p className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">{cSubtitle}</p>}
        {cVideo && embedUrl ? (
          <div className="mt-8 aspect-video w-full overflow-hidden rounded-2xl bg-slate-900 shadow-sm">
            <iframe src={embedUrl} title={`${cTitle} video`} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
          </div>
        ) : cVideo && isUploadedVideo ? (
          <div className="mt-8 aspect-video w-full overflow-hidden rounded-2xl bg-slate-900 shadow-sm">
            <video src={cVideo} controls className="h-full w-full" />
          </div>
        ) : (
          <div className="mt-8 flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white text-center shadow-sm">
            <span className="text-5xl">🎬</span>
            <p className="text-lg font-bold text-slate-700">{t("course.videoComing")}</p>
            <p className="text-sm text-slate-400">{t("course.videoComingSub")}</p>
          </div>
        )}
        {cDesc && (
          <RichText
            html={cDesc}
            className="prose prose-slate mt-6 max-w-none text-lg leading-relaxed text-slate-600 whitespace-pre-line"
          />
        )}
      </section>
      {/* 4) Price tier cards - Silver / Bronze / Gold */}
      <section id="pricing" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-slate-900">{t("course.pricingTitle")}</h2>
          <p className="mt-3 text-lg text-slate-500">{t("course.pricingSub")}</p>
        </div>
        {/* Shared checkout box: one set of fields valid for any tier */}
        <div className="mt-10 rounded-2xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2">
            <span className="text-2xl">📋</span>
            <h3 className="text-xl font-bold text-slate-900">{t("course.checkout.title")}</h3>
          </div>
          <p className="mt-1 text-sm text-slate-500">{t("course.checkout.subtitle")}</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="checkout-email" className="mb-1.5 block text-xs font-semibold text-slate-500">📧 {t("course.checkout.emailLabel")}</label>
              <input
                id="checkout-email" type="email" value={checkoutEmail} onChange={(e) => setCheckoutEmail(e.target.value)}
                autoComplete="email" placeholder={t("course.checkout.emailPlaceholder")}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
              />
            </div>
            <div>
              <label htmlFor="checkout-phone" className="mb-1.5 block text-xs font-semibold text-slate-500">📞 {t("course.checkout.phoneLabel")}</label>
              <input
                id="checkout-phone" type="tel" value={checkoutPhone} onChange={(e) => setCheckoutPhone(e.target.value)}
                autoComplete="tel" placeholder={t("course.phonePlaceholder")}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
              />
              <p className={`mt-1 text-[11px] leading-snug ${selectedTier === "platinum" ? "font-semibold text-amber-600" : "text-slate-400"}`}>
                {selectedTier === "platinum" ? t("course.checkout.phoneRequired") : t("course.checkout.phoneHint")}
              </p>
            </div>
            <div>
              <label htmlFor="checkout-referral" className="mb-1.5 block text-xs font-semibold text-slate-500">🏷️ {t("course.checkout.referralLabel")}</label>
              <input
                id="checkout-referral" type="text" value={checkoutReferral} onChange={(e) => setCheckoutReferral(e.target.value)}
                autoComplete="off" placeholder={t("course.referralPlaceholder")}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
              />
              <p className="mt-1 text-[11px] leading-snug text-slate-400">{t("course.referralHint")}</p>
            </div>
          </div>
        </div>
        {/* Selectable tier cards — info only, no fields inside */}
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label={t("course.pricingSub")}>
          <TierCard
            emoji="🥈" name={t("course.tier.silver")} price={`€${priceEuros}`} tagline={t("course.tier.silverTag")}
            features={silverFeatures} selected={selectedTier === "silver"} onSelect={() => setSelectedTier("silver")}
          />
          <TierCard
            emoji="🥉" name={t("course.tier.bronze")} price="€80" tagline={t("course.tier.bronzeTag")}
            features={bronzeFeatures} selected={selectedTier === "bronze"} onSelect={() => setSelectedTier("bronze")}
            footnote={t("course.bronzeFootnote")}
          />
          <TierCard
            emoji="🥇" name={t("course.tier.gold")} price="€50" tagline={t("course.tier.goldTag")}
            features={goldFeatures} selected={selectedTier === "gold"} onSelect={() => setSelectedTier("gold")}
            footnote={t("course.goldFootnote")}
          />
          <TierCard
            emoji="💎" name={t("course.tier.platinum")} price="€450" tagline={t("course.tier.platinumTag")}
            features={platinumFeatures} selected={selectedTier === "platinum"} onSelect={() => setSelectedTier("platinum")}
            footnote={t("course.platinumFootnote")} requiresPhone badge={t("course.checkout.phoneRequiredBadge")}
          />
        </div>
        {/* Single buy button under the cards */}
        <div className="mt-8 text-center">
          <button
            type="button" onClick={handleBuy} disabled={!selectedTier || buying}
            className="w-full rounded-xl bg-amber-500 px-8 py-4 text-base font-extrabold text-slate-900 shadow-lg transition-all hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-[340px]"
          >
            {buying ? t("course.waiting") : t("course.buyNow")}
          </button>
          {!selectedTier && <p className="mt-3 text-sm text-slate-400">{t("course.checkout.selectTierHint")}</p>}
        </div>
        {checkoutMsg && (
          <p ref={checkoutMsgRef} className={`mx-auto mt-5 max-w-2xl rounded-xl p-4 text-center text-sm font-semibold ${checkoutMsg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
            {checkoutMsg.text}
          </p>
        )}
        {enrolled && !verified && (
          <div className="mt-8 rounded-2xl bg-white p-6 text-center shadow-sm">
            <p className="font-bold text-green-800">&check; {t("course.enrolledTitle").replace("✓ ", "")}</p>
            <p className="mt-2 text-sm text-green-700">{t("course.enrolledDesc")}</p>
            <p className="mt-2 text-sm font-semibold text-green-800">{t("course.paidInstruction")}</p>
            {enrollmentId && (
              <button onClick={handleVerify} disabled={verifying} className="mt-4 inline-block rounded-lg border-2 border-green-300 bg-white px-5 py-2.5 text-sm font-bold text-green-800 hover:bg-green-100">
                {verifying ? t("course.activating") : t("course.activateBtn")}
              </button>
            )}
            <Link to="/dashboard/student" className="mt-4 block text-sm font-semibold text-slate-600 hover:text-amber-600">{t("course.goDashboard")}</Link>
          </div>
        )}
        {verified && (
          <div className="mt-8 rounded-2xl bg-white p-6 text-center shadow-sm">
            <p className="font-bold text-green-800">&check; {t("course.verifiedTitle").replace("✓ ", "")}</p>
            <p className="mt-2 text-sm text-green-700">{t("course.verifiedDesc")}</p>
            <Link to="/login" className="mt-4 inline-block rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white">{t("course.loginDashboard")}</Link>
          </div>
        )}
        {tierOrder && (
          <div className="mt-8 rounded-2xl bg-white p-6 text-center shadow-sm">
            {tierVerified ? (
              <>
                <p className="font-bold text-green-800">&check; {t("course.tierPaidTitle").replace("✓ ", "")}</p>
                {tierVerifyMsg && <p className="mt-2 text-sm text-green-700">{tierVerifyMsg}</p>}
                <Link to="/login" className="mt-4 inline-block rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white">{t("course.loginDashboard")}</Link>
              </>
            ) : (
              <>
                <p className="font-bold text-amber-800">&check; {t("course.tierOrderedTitle")}</p>
                <p className="mt-2 text-sm text-amber-700">{t("course.paidInstruction")}</p>
                <button onClick={handleTierVerify} disabled={tierVerifying} className="mt-4 inline-block rounded-lg border-2 border-amber-300 bg-white px-5 py-2.5 text-sm font-bold text-amber-800 hover:bg-amber-100">
                  {tierVerifying ? t("course.confirming") : tierOrder.tier === "bronze" ? t("course.confirmBronzeBtn") : tierOrder.tier === "platinum" ? t("course.confirmPlatinumBtn") : t("course.confirmGoldBtn")}
                </button>
                {tierVerifyMsg && <p className="mt-3 text-sm font-semibold text-red-600">{tierVerifyMsg}</p>}
              </>
            )}
          </div>
        )}
      </section>

      {/* 5) Student reviews strip */}
      <section className="mx-auto max-w-5xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-slate-900">{t("course.reviewsTitle")}</h2>
          <p className="mt-3 text-lg text-slate-500">{t("course.reviewsSub")}</p>
        </div>
        {reviews === null ? (
          <div className="mt-10 flex justify-center"><div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" /></div>
        ) : reviews.length === 0 ? (
          <div className="mt-10 rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center">
            <span className="text-5xl">💬</span>
            <p className="mt-4 text-lg font-bold text-slate-700">{t("course.reviewEmpty.1")}</p>
            <p className="mt-2 text-sm text-slate-500">{t("course.reviewEmpty.2")}</p>
          </div>
        ) : (
          <div className="mt-10 flex snap-x gap-6 overflow-x-auto pb-4">
            {reviews.map((r) => <ReviewCard key={r.id} review={r} />)}
          </div>
        )}
      </section>

      {/* Gallery */}
      {galleryImages.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 pb-16 sm:px-6 lg:px-8">
          <h2 className="mb-6 text-2xl font-bold text-slate-900">{t("course.galleryTitle")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {galleryImages.map((url, i) => <img key={url + i} src={url} alt={t("meta.course.galleryAlt", { title: cTitle, n: i + 1 })} className="w-full rounded-xl object-contain" />)}
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="bg-slate-900 py-16">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-white">{t("course.ctaTitle")}</h2>
          <p className="mt-4 text-lg text-gray-300">{t("course.ctaDesc")}</p>
          <a href="#pricing" className="mt-8 inline-block rounded-lg bg-amber-500 px-8 py-3.5 text-base font-bold text-slate-900 shadow-lg transition-all hover:bg-amber-400">
            {t("course.ctaBtn")}
          </a>
        </div>
      </section>
      </main>
      <Footer />
      {promoOpen && <PromoModal onClose={() => setPromoOpen(false)} />}
    </>
  );
}
