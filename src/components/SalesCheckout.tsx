import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useLang } from "~/lib/i18n";
import { useAuth } from "~/lib/auth";
import { SILVER_50_LINK, BRONZE_50_LINK } from "~/lib/payments";

/**
 * SalesCheckout — the purchase section (form + 4 tiers + single buy button +
 * ELEVATE50 promo modal) extracted for reuse from the course detail page
 * (`src/routes/courses/$courseId.tsx`). Used on the high-conversion Sales
 * landing (`/sales`).
 *
 * REUSE, not duplication:
 *  - Payment business logic stays in `src/lib/payments.ts` (payment links,
 *    promo/referral constants) and in the shared API endpoints
 *    (`/api/enrollments`, `/api/tier-orders`, `/api/enrollments/verify`,
 *    `/api/tier-orders/verify`). This component only wires those same calls
 *    with the same handler shape as the course page.
 *  - All UI copy comes from the existing `course.*` i18n keys.
 *  - Prices are NOT invented: Silver = course.price_cents/100, Bronze €80,
 *    Gold €50, Platinum €450 (referral discounts Silver €160 / Bronze €64 /
 *    Platinum €350; never Gold), all from `payments.ts` + `/api/*` responses.
 */

type Course = {
  id: string;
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
  image_url_en?: string;
  title_en?: string;
  subtitle_en?: string;
  description_en?: string;
};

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
      {footnote && (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium leading-snug text-slate-500">
          {footnote}
        </p>
      )}
      {requiresPhone && (
        <p className={`mt-3 rounded-lg px-3 py-2 text-center text-xs font-bold uppercase tracking-wide ${selected ? "bg-amber-50 text-amber-700" : "bg-slate-50 text-slate-500"}`}>
          {t("course.checkout.phoneRequired")}
        </p>
      )}
    </div>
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
                <label htmlFor="sales-promo-code" className="mb-1.5 block text-xs font-semibold text-slate-500">{t("course.promo.code")}</label>
                <input
                  id="sales-promo-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off"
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


/**
 * SalesCheckoutCompact — COMPACT purchase form for the /sales-ciglia landing.
 * Shows ONLY the email + referral form and a single "Acquista ora!" button.
 * Creates an order on the BRONZE tier (Self-Study PDF pack, €80) via
 * POST /api/tier-orders and opens the returned Stripe link — so entering the
 * ELEVATE17 promo code in the referral field unlocks the €17 Bronze link
 * (BRONZE_17_LINK), and a valid referral unlocks the €64 Bronze link.
 * Verification ("Ho pagato — inviami i materiali") runs through
 * POST /api/tier-orders/verify with the orderId to mark paid + deliver PDFs.
 *
 * Used ONLY on /sales-ciglia. /sales and the course page keep the 4-tier
 * SalesCheckout unchanged.
 */
export function SalesCheckoutCompact({ course }: { course: Course }) {
  const { t } = useLang();
  const courseId = course.id;
  const { user } = useAuth();
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [checkoutReferral, setCheckoutReferral] = useState("");
  const [buying, setBuying] = useState(false);
  const [checkoutMsg, setCheckoutMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const checkoutMsgRef = useRef<HTMLParagraphElement | null>(null);
  const [tierOrder, setTierOrder] = useState<{ tier: "bronze"; orderId: string } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [tierVerified, setTierVerified] = useState(false);
  const [tierVerifyMsg, setTierVerifyMsg] = useState<string | null>(null);
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  useEffect(() => {
    let prefilled = user?.email || "";
    if (!prefilled) {
      try { prefilled = sessionStorage.getItem("elevate_tier_email") || ""; } catch { /* ignore */ }
    }
    setCheckoutEmail(prefilled);
  }, [user]);

  useEffect(() => {
    if (checkoutMsg) checkoutMsgRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [checkoutMsg]);

  const handleBuy = async () => {
    const email = checkoutEmail.trim();
    if (!EMAIL_RE.test(email)) {
      setCheckoutMsg({ ok: false, text: t("course.checkout.emailInvalid") });
      return;
    }
    setBuying(true);
    setCheckoutMsg(null);
    const referral = checkoutReferral.trim();
    try {
      const r = await fetch("/api/tier-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, courseId, tier: "bronze", referralCode: referral || "" }),
      });
      const d = await r.json();
      if (r.ok) {
        if (d.payment_link) window.open(d.payment_link, "_blank", "noopener");
        if (d.order?.id) {
          setTierOrder({ tier: "bronze", orderId: d.order.id });
          sessionStorage.setItem("elevate_tier_email", email);
          sessionStorage.setItem("elevate_tier_order_id", d.order.id);
          setTierVerified(false);
          setTierVerifyMsg(null);
        }
        let msg = t("course.orderMsg");
        if (d.promo_applied) msg = t("course.promoApplied");
        else if (referral && d.referral_applied) msg = t("course.referralApplied");
        else if (referral && !d.referral_applied) msg = t("course.referralInvalid");
        setCheckoutMsg({ ok: true, text: msg });
      } else {
        setCheckoutMsg({ ok: false, text: d.error || t("course.orderErr") });
      }
    } catch {
      setCheckoutMsg({ ok: false, text: t("course.networkError") });
    }
    setBuying(false);
  };

  const handleVerify = async () => {
    if (!tierOrder) return;
    const email = sessionStorage.getItem("elevate_tier_email") || "";
    setVerifying(true);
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
        setTierVerifyMsg(t("course.confirmBronzeSuccess"));
      } else {
        setTierVerifyMsg(d.error || t("course.confirmErr"));
      }
    } catch {
      setTierVerifyMsg(t("course.confirmErr"));
    }
    setVerifying(false);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <h2 className="text-3xl font-bold leading-snug text-slate-900">{t("ciglia.promo.title")}</h2>
      <div className="mt-10 rounded-2xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-white p-6 shadow-sm sm:p-8">
        <div className="space-y-5">
          <div>
            <label htmlFor="compact-email" className="mb-1.5 block text-xs font-semibold text-slate-500">📧 {t("course.checkout.emailLabel")}</label>
            <input
              id="compact-email" type="email" value={checkoutEmail} onChange={(e) => setCheckoutEmail(e.target.value)}
              autoComplete="email" placeholder={t("course.emailPlaceholder")}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
            />
          </div>
          <div>
            <label htmlFor="compact-referral" className="mb-1.5 block text-xs font-semibold text-slate-500">🏷️ {t("course.checkout.referralLabel")}</label>
            <input
              id="compact-referral" type="text" value={checkoutReferral} onChange={(e) => setCheckoutReferral(e.target.value)}
              autoComplete="off" placeholder={t("course.referralPlaceholder")}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
            />
            <p className="mt-1 text-[11px] leading-snug text-slate-400">{t("course.referralHint")}</p>
          </div>
          <button
            type="button" onClick={handleBuy} disabled={buying}
            className="w-full rounded-xl bg-amber-500 px-8 py-4 text-base font-extrabold text-slate-900 shadow-lg transition-all hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {buying ? t("course.waiting") : t("course.buyNow")}
          </button>
        </div>
        {checkoutMsg && (
          <p ref={checkoutMsgRef} className={`mx-auto mt-5 max-w-2xl rounded-xl p-4 text-center text-sm font-semibold ${checkoutMsg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
            {checkoutMsg.text}
          </p>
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
                <button onClick={handleVerify} disabled={verifying} className="mt-4 inline-block rounded-lg border-2 border-amber-300 bg-white px-5 py-2.5 text-sm font-bold text-amber-800 hover:bg-amber-100">
                  {verifying ? t("course.confirming") : t("course.confirmBronzeBtn")}
                </button>
                {tierVerifyMsg && <p className="mt-3 text-sm font-semibold text-red-600">{tierVerifyMsg}</p>}
                <Link to="/dashboard/student" className="mt-4 block text-sm font-semibold text-slate-600 hover:text-amber-600">{t("course.goDashboard")}</Link>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function SalesCheckout({ course, hideTierNotes = false }: { course: Course; hideTierNotes?: boolean }) {
  const { t } = useLang();
  const courseId = course.id;
  const { user } = useAuth();
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [checkoutPhone, setCheckoutPhone] = useState("");
  const [checkoutReferral, setCheckoutReferral] = useState("");
  const [selectedTier, setSelectedTier] = useState<"silver" | "bronze" | "gold" | "platinum" | null>(null);
  const [buying, setBuying] = useState(false);
  const [checkoutMsg, setCheckoutMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const checkoutMsgRef = useRef<HTMLParagraphElement | null>(null);
  const [enrolled, setEnrolled] = useState(false);
  const [enrollmentId, setEnrollmentId] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);
  const [tierOrder, setTierOrder] = useState<{ tier: "bronze" | "gold" | "platinum"; orderId: string } | null>(null);
  const [tierVerifying, setTierVerifying] = useState(false);
  const [tierVerified, setTierVerified] = useState(false);
  const [tierVerifyMsg, setTierVerifyMsg] = useState<string | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const priceEuros = (course.price_cents / 100).toFixed(2);

  // Prefill email from the logged-in user or last enrollment email.
  useEffect(() => {
    let prefilled = user?.email || "";
    if (!prefilled) {
      try { prefilled = sessionStorage.getItem("elevate_enrollment_email") || ""; } catch { /* ignore */ }
    }
    setCheckoutEmail(prefilled);
  }, [user]);

  useEffect(() => {
    if (checkoutMsg) checkoutMsgRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [checkoutMsg]);

  // 40-second ELEVATE50 popup, once per session (same as course page).
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        if (localStorage.getItem("elevate_promo50_shown")) return;
        localStorage.setItem("elevate_promo50_shown", "1");
      } catch { /* storage unavailable — still show */ }
      setPromoOpen(true);
    }, 40000);
    return () => clearTimeout(timer);
  }, []);

  const handleSilverEnroll = async (email: string, referralCode?: string) => {
    const r = await fetch("/api/enrollments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, courseId, referralCode: referralCode || "" }),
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
      body: JSON.stringify({ email, courseId, tier, phone: phone || "", referralCode: referralCode || "" }),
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

  const silverFeatures = [t("course.silverFeat.1"), t("course.silverFeat.2"), t("course.silverFeat.3")];
  const bronzeFeatures = [t("course.bronzeFeat.1"), t("course.bronzeFeat.2"), t("course.bronzeFeat.3")];
  const goldFeatures = [t("course.goldFeat.1"), t("course.goldFeat.2"), t("course.goldFeat.3")];
  const platinumFeatures = [t("course.platinumFeat.1"), t("course.platinumFeat.2"), t("course.platinumFeat.3")];

  return (
    <>
      <div className="mx-auto max-w-5xl">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-slate-900">{t("course.pricingTitle")}</h2>
          <p className="mt-3 text-lg text-slate-500">{t("course.pricingSub")}</p>
        </div>
        {/* Shared checkout box: one set of fields valid for any tier */}
        <div className="mt-10 rounded-2xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-white p-6 shadow-sm sm:p-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="sales-checkout-email" className="mb-1.5 block text-xs font-semibold text-slate-500">📧 {t("course.checkout.emailLabel")}</label>
              <input
                id="sales-checkout-email" type="email" value={checkoutEmail} onChange={(e) => setCheckoutEmail(e.target.value)}
                autoComplete="email" placeholder={t("course.emailPlaceholder")}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
              />
            </div>
            <div>
              <label htmlFor="sales-checkout-phone" className="mb-1.5 block text-xs font-semibold text-slate-500">📞 {t("course.checkout.phoneLabel")}</label>
              <input
                id="sales-checkout-phone" type="tel" value={checkoutPhone} onChange={(e) => setCheckoutPhone(e.target.value)}
                autoComplete="tel" placeholder={t("course.phonePlaceholder")}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
              />
              <p className={`mt-1 text-[11px] leading-snug ${selectedTier === "platinum" ? "font-semibold text-amber-600" : "text-slate-400"}`}>
                {selectedTier === "platinum" ? t("course.checkout.phoneRequired") : t("course.checkout.phoneHint")}
              </p>
            </div>
            <div>
              <label htmlFor="sales-checkout-referral" className="mb-1.5 block text-xs font-semibold text-slate-500">🏷️ {t("course.checkout.referralLabel")}</label>
              <input
                id="sales-checkout-referral" type="text" value={checkoutReferral} onChange={(e) => setCheckoutReferral(e.target.value)}
                autoComplete="off" placeholder={t("course.referralPlaceholder")}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
              />
              <p className="mt-1 text-[11px] leading-snug text-slate-400">{t("course.referralHint")}</p>
            </div>
          </div>
        </div>
        {/* Selectable tier cards */}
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
            footnote={hideTierNotes ? undefined : t("course.goldFootnote")}
          />
          <TierCard
            emoji="💎" name={t("course.tier.platinum")} price="€450" tagline={t("course.tier.platinumTag")}
            features={platinumFeatures} selected={selectedTier === "platinum"} onSelect={() => setSelectedTier("platinum")}
            footnote={hideTierNotes ? undefined : t("course.platinumFootnote")} requiresPhone={!hideTierNotes} badge={t("course.checkout.phoneRequiredBadge")}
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
      </div>
      {promoOpen && <PromoModal onClose={() => setPromoOpen(false)} />}
    </>
  );
}
