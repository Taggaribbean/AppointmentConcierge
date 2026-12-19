// Admin purchase notifications.
//
// When a payment is confirmed (pending → paid/active in the verify endpoints),
// the site queues an email to the owner: "Nuovo acquisto su ElevateHUB" with
// the purchased item, the real amount paid (€), the customer email and the
// date. Like every other email on the site it is NEVER sent directly: it is
// queued into pending_emails via sendEmail() and delivered by the lead agent.
//
// Recipient is configurable: the admin reads the `admin_notify_email` key from
// the site `settings` table (editable in /admin/settings → "Notifiche email"),
// falling back to the default constant below.
import { sql } from "~/db";
import { sendEmail } from "~/lib/email";
import {
  SILVER_DEFAULT_LINK,
  SILVER_LINKS,
  SILVER_50_LINK,
  SILVER_REFERRAL_LINK,
  BRONZE_PAYMENT_LINK,
  BRONZE_50_LINK,
  BRONZE_REFERRAL_LINK,
  BRONZE_17_LINK,
  GOLD_PAYMENT_LINK,
  PLATINUM_PAYMENT_LINK,
  PLATINUM_REFERRAL_LINK,
} from "~/lib/payments";

/** Default owner notification address (configurable via settings.admin_notify_email). */
export const DEFAULT_ADMIN_NOTIFY_EMAIL = "tages.meini@libero.it";

// Real amount paid (€) for each Stripe payment link. Order rows store
// stripe_payment_link, which encodes the exact variant sold (full price,
// ELEVATE50 promo or referral discount) — so this map gives us the true
// transaction value without a Stripe API call.
const AMOUNT_BY_LINK: Record<string, number> = {
  [SILVER_DEFAULT_LINK]: 200,
  ...Object.fromEntries(Object.values(SILVER_LINKS).map((link) => [link, 200] as [string, number])),
  [SILVER_50_LINK]: 100,
  [SILVER_REFERRAL_LINK]: 160,
  [BRONZE_PAYMENT_LINK]: 80,
  [BRONZE_50_LINK]: 40,
  [BRONZE_REFERRAL_LINK]: 64,
  [BRONZE_17_LINK]: 17,
  [GOLD_PAYMENT_LINK]: 50,
  [PLATINUM_PAYMENT_LINK]: 450,
  [PLATINUM_REFERRAL_LINK]: 350,
};

const BASE_PRICE: Record<string, number> = {
  silver: 200,
  bronze: 80,
  gold: 50,
  platinum: 450,
};

/** Full prices for discounted variants (referral = -20%; Gold never discounted). */
const REFERRAL_PRICE: Record<string, number> = {
  silver: 160,
  bronze: 64,
  platinum: 350,
};

/**
 * Resolve the real amount (€) paid for an order.
 * Prefers the exact Stripe payment link stored on the order; falls back to the
 * tier price (referral code → discounted price) when the link is unknown.
 */
export function amountForOrder(opts: { tier: string; paymentLink?: string; referralCode?: string }): number {
  const { tier, paymentLink, referralCode } = opts;
  if (paymentLink && AMOUNT_BY_LINK[paymentLink] !== undefined) return AMOUNT_BY_LINK[paymentLink];
  if (referralCode && REFERRAL_PRICE[tier] !== undefined) return REFERRAL_PRICE[tier];
  return BASE_PRICE[tier] ?? 0;
}

/** Human-readable tier label (Italian, consistent with the course pages). */
export function tierLabel(tier: string): string {
  switch (tier) {
    case "silver": return "Full Access (Silver)";
    case "bronze": return "PDF Self-Study (Bronze)";
    case "gold": return "Consulenza 1h (Gold)";
    case "platinum": return "Corso in presenza/remoto (Platinum)";
    default: return tier;
  }
}

export type AdminPurchaseNotification = {
  product: string;       // course title (or "il tuo corso" fallback)
  tier: string;          // silver | bronze | gold | platinum
  amount: number;        // €, real order value
  customerEmail: string; // buyer
  orderId?: string;      // tier_orders / enrollments id, for reference
};

/**
 * Queue the "Nuovo acquisto su ElevateHUB" notification for the owner.
 * Idempotency is NOT handled here: callers must invoke this only inside the
 * pending → paid/active transition (i.e. only when their UPDATE returned rows).
 */
export async function queueAdminPurchaseNotification(n: AdminPurchaseNotification): Promise<void> {
  try {
    const rows = await sql`SELECT value FROM settings WHERE key = 'admin_notify_email' LIMIT 1`;
    const to = rows.length && typeof rows[0].value === "string" && rows[0].value.trim()
      ? (rows[0].value as string).trim()
      : DEFAULT_ADMIN_NOTIFY_EMAIL;
    const label = tierLabel(n.tier);
    const amount = n.amount > 0 ? n.amount.toFixed(2) : "—";
    const when = new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "medium", timeStyle: "short" });
    const subject = `🛒 Nuovo acquisto su ElevateHUB — ${n.product} (${label})`;
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">
        <h2 style="color:#0f172a">Nuovo acquisto su ElevateHUB 🛒</h2>
        <p style="color:#475569">È stato confermato un nuovo acquisto sulla piattaforma:</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
          <tr><td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569">Prodotto</td><td style="padding:8px 12px;border:1px solid #e2e8f0;font-weight:bold">${n.product}</td></tr>
          <tr><td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569">Tier</td><td style="padding:8px 12px;border:1px solid #e2e8f0">${label}</td></tr>
          <tr><td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569">Importo</td><td style="padding:8px 12px;border:1px solid #e2e8f0;font-weight:bold;color:#b45309">€${amount}</td></tr>
          <tr><td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569">Cliente</td><td style="padding:8px 12px;border:1px solid #e2e8f0">${n.customerEmail}</td></tr>
          <tr><td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569">Data</td><td style="padding:8px 12px;border:1px solid #e2e8f0">${when}</td></tr>
          ${n.orderId ? `<tr><td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569">Ordine</td><td style="padding:8px 12px;border:1px solid #e2e8f0;font-size:12px">${n.orderId}</td></tr>` : ""}
        </table>
        <p style="color:#475569;font-size:14px">— Il Team Elevate Hub</p>
      </div>`;
    const text = `Nuovo acquisto su ElevateHUB 🛒\n\nProdotto: ${n.product}\nTier: ${label}\nImporto: €${amount}\nCliente: ${n.customerEmail}\nData: ${when}${n.orderId ? `\nOrdine: ${n.orderId}` : ""}\n\n— Il Team Elevate Hub`;
    // Transactional: functional owner notification — always delivered, never
    // suppressed by email_opt_outs (the owner must see every purchase).
    const emailRes = await sendEmail({ to, subject, html, text, transactional: true });
    if (!emailRes.ok) console.error("admin purchase notification failed:", emailRes.error);
  } catch (e) {
    // The notification must never break the verify flow (materials email etc.).
    console.error("admin purchase notification error:", e instanceof Error ? e.message : String(e));
  }
}
