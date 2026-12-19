// Stripe payment links (pre-created in the Stripe dashboard — never call the
// Stripe API directly). Single source of truth for the three purchase tiers:
//   Silver = Full Access (€200, per-course product link)
//   Bronze = Self-Study PDF pack (€80, one product link for all courses)
//   Gold   = 1h Consultation (€50, one product link for all courses)
export const SILVER_DEFAULT_LINK = "https://buy.stripe.com/8x2bJ32PA0QL2oBcPF7N609"; // Team Building (€200)
export const SILVER_LINKS: Record<string, string> = {
  "e1a11689-a099-418b-b5de-53b7df019de7": "https://buy.stripe.com/8x2bJ32PA0QL2oBcPF7N609", // Silver — Team Building (€200)
  "22f1a88c-4095-4a04-9bb9-8a63efc036c6": "https://buy.stripe.com/eVq28t3TE0QLfbn5nd7N607", // Silver — Sales Multicanality (€200)
  "55697c80-abf5-4701-b8dd-7b2e33389b9f": "https://buy.stripe.com/28E6oJduefLFaV77vl7N60l", // Silver — Extension Ciglia (€200)
};
export const SILVER_PRICE_TIER_LINKS: Record<number, string> = {
  20000: SILVER_DEFAULT_LINK, // default €200 tier link
};
export const BRONZE_PAYMENT_LINK = "https://buy.stripe.com/eVq00lduegPJbZb02T7N606"; // Bronze PDF Self-Study (€80)
export const GOLD_PAYMENT_LINK = "https://buy.stripe.com/cNifZj4XIcztfbn02T7N608"; // Gold Consulenza 1h (€50)
export const PLATINUM_PAYMENT_LINK = "https://buy.stripe.com/8x2cN7cqa0QLd3f02T7N60g"; // Platinum — in-person/remote (€450)
export const PLATINUM_REFERRAL_LINK = "https://buy.stripe.com/14A3cx61MeHBgfrcPF7N60h"; // Platinum — referral discount (€350)
// 50% off promo links (gated behind the ELEVATE50 code on our side — Stripe
// hosted checkout can't apply coupon codes itself).
export const SILVER_50_LINK = "https://buy.stripe.com/fZu6oJai2gPJbZb8zp7N60a"; // Silver — 50% off promo (€100)
export const BRONZE_50_LINK = "https://buy.stripe.com/6oU9AVdueeHB3sF2b17N60b"; // Bronze — 50% off promo (€40)
// Referral-discount links (20% off, unlocked by a valid referral code).
export const SILVER_REFERRAL_LINK = "https://buy.stripe.com/9B63cxgGq2YT9R3cPF7N60c"; // Silver — 20% referral discount (€160)
export const BRONZE_REFERRAL_LINK = "https://buy.stripe.com/8x2fZjbm6571aV7eXN7N60d"; // Bronze — 20% referral discount (€64)
export const BRONZE_17_LINK = "https://buy.stripe.com/00wcN79dY0QLgfr9Dt7N60n"; // Bronze — ELEVATE17 promo (€17)
// Nerio Vela painting gallery — donation link (Stripe). Value set by the lead
// once the owner shares the real link; the /pittore page hides the donate
// button while this stays empty.
export const DONATION_LINK = ""; // e.g. "https://buy.stripe.com/..."

// Referrer reward (owner decision 12/08/2026, plan rev 7): the referrer earns
// 10% of the DISCOUNTED purchase value made with their code — Silver sale €160
// → €16, Bronze sale €64 → €6.40. Gold is never discounted and never rewarded.
// These are credited on the referrals.earnings column at conversion time and
// are PENDING until the Stripe payment is actually confirmed (see dashboard).
export const REFERRAL_REWARD_SILVER = 16.0; // 10% of €160 (Silver, referral price)
export const REFERRAL_REWARD_BRONZE = 6.4; // 10% of €64 (Bronze, referral price)
export const REFERRAL_REWARD_PLATINUM = 35.0; // 10% of €350 (Platinum, referral price)

/** Silver (full-access) payment link for a course: per-course override, else price-tier fallback. */
export function silverPaymentLink(courseId: string, priceCents: number): string | null {
  return SILVER_LINKS[courseId] ?? SILVER_PRICE_TIER_LINKS[Number(priceCents)] ?? null;
}

export function bronzePaymentLink(): string {
  return BRONZE_PAYMENT_LINK;
}

export function goldPaymentLink(): string {
  return GOLD_PAYMENT_LINK;
}
/**
 * Platinum (in-person/remote course) payment link. The €350 referral link is
 * returned ONLY when a valid referral code was validated server-side (the
 * caller passes validReferral — mirroring how bronze validates the code in
 * /api/tier-orders). No ELEVATE50 discount ever applies to Platinum.
 */
export function platinumPaymentLink(referralCode?: string, validReferral?: boolean): string {
  return referralCode && validReferral ? PLATINUM_REFERRAL_LINK : PLATINUM_PAYMENT_LINK;
}
