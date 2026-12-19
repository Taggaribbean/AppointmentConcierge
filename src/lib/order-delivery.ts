import { sql } from "~/db";
import { sendEmail } from "~/lib/email";
import { schedulePostPurchaseFollowUp, flushDueScheduledEmails } from "~/lib/email-funnel";
import { REFERRAL_REWARD_SILVER, REFERRAL_REWARD_BRONZE, REFERRAL_REWARD_PLATINUM } from "~/lib/payments";
import { amountForOrder, queueAdminPurchaseNotification } from "~/lib/admin-notify";
// Tier email builders + PDF-list parser live on the tier-orders route for
// historic reasons (they were written alongside the create handler). We import
// them here (plain exported functions — no circular dependency) so BOTH the
// manual "Ho pagato → verify" flow AND the Stripe webhook deliver through the
// exact same email code, guaranteeing identical copy and behaviour.
import {
  bronzeEmailHtml,
  bronzeEmailText,
  goldEmailHtml,
  goldEmailText,
  platinumEmailHtml,
  platinumEmailText,
  parsePdfUrls,
  SITE_URL,
} from "../routes/api/tier-orders";

/**
 * Shared post-purchase delivery for a **tier order** (Bronze / Gold / Platinum).
 *
 * This is the single source of truth for "flip pending → paid, credit the
 * referrer, notify the owner, send the materials email, schedule the follow-up".
 * It is invoked by BOTH:
 *   - POST /api/tier-orders/verify  (manual "Ho pagato" click — the fallback), and
 *   - the Stripe `checkout.session.completed` webhook (automatic delivery).
 *
 * Idempotency: the UPDATE only matches rows still in `status='pending'`, so the
 * first caller that wins the transition does all the work and any later caller
 * (manual click after the webhook, or a Stripe delivery retry) finds no rows and
 * returns `{ already: true }` — NO duplicate email, NO double referral credit.
 *
 * Returns a discriminated result so HTTP callers can map to the right status:
 *   { ok: true, tier }                — delivered now
 *   { ok: true, already: true, tier } — already paid by a previous delivery
 *   { ok: false, missing: true }      — no such order for this email
 *   { ok: false, error: true }        — unexpected failure
 */
export async function claimAndDeliverTierOrder(opts: {
  email: string;
  orderId: string;
}): Promise<{ ok: boolean; already?: boolean; missing?: boolean; tier?: string }> {
  try {
    const { email, orderId } = opts;
    const rows = await sql`
      UPDATE tier_orders
      SET status = 'paid'
      WHERE id = ${orderId} AND email = ${email} AND status = 'pending'
      RETURNING id, email, course_id, tier, status, referral_code, stripe_payment_link`;
    if (!rows.length) {
      // No transition happened: either the order doesn't exist or it is already
      // paid. Return already-paid (idempotent), missing only when truly unknown.
      const existing = await sql`SELECT tier FROM tier_orders WHERE id = ${orderId} AND email = ${email} LIMIT 1`;
      if (!existing.length) return { ok: false, missing: true };
      return { ok: true, already: true, tier: existing[0].tier };
    }
    const order = rows[0] as {
      id: string;
      email: string;
      course_id: string;
      tier: string;
      status: string;
      referral_code: string;
      stripe_payment_link: string;
    };
    // Referrer reward — credited ONLY on the pending → paid transition above
    // (never at order creation, never twice). Gold never carries a code.
    if (order.referral_code) {
      const reward =
        order.tier === "platinum" ? REFERRAL_REWARD_PLATINUM : REFERRAL_REWARD_BRONZE;
      await sql`UPDATE referrals SET conversions = conversions + 1, earnings = earnings + ${reward} WHERE code = ${order.referral_code}`;
    }
    const courseRows = await sql`SELECT id, title, slug, pdf_urls, pdf_urls_it, pdf_url FROM courses WHERE id = ${order.course_id} LIMIT 1`;
    const course = courseRows[0] as { id: string; title: string; slug: string | null; pdf_urls: unknown; pdf_urls_it: unknown; pdf_url: string | null };
    const courseTitle = course?.title || "il tuo corso";
    // Owner notification queued to pending_emails. Inside the transition guard → never twice.
    await queueAdminPurchaseNotification({
      product: courseTitle,
      tier: order.tier,
      amount: amountForOrder({
        tier: order.tier,
        paymentLink: order.stripe_payment_link,
        referralCode: order.referral_code,
      }),
      customerEmail: order.email,
      orderId: order.id,
    });
    // Promote any due scheduled emails first (keeps the funnel on schedule).
    await flushDueScheduledEmails();
    let subject: string;
    let html: string;
    let text: string;
    if (order.tier === "bronze") {
      // Italian PDF list first, falling back to the base list — same picker
      // logic as pickPdfUrls() in i18n.tsx and the legacy single PDF fallback.
      const pdfUrlsIt = parsePdfUrls(course?.pdf_urls_it);
      const pdfUrls = pdfUrlsIt.length ? pdfUrlsIt : parsePdfUrls(course?.pdf_urls);
      if (pdfUrls.length === 0 && course?.pdf_url) pdfUrls.push(course.pdf_url);
      subject = `I tuoi PDF del corso ${courseTitle} — Elevate Hub`;
      const courseUrl = course?.slug ? `${SITE_URL}/courses/${course.slug}` : undefined;
      html = bronzeEmailHtml(courseTitle, pdfUrls, courseUrl);
      text = bronzeEmailText(courseTitle, pdfUrls, courseUrl);
    } else if (order.tier === "platinum") {
      // Platinum thank-you / planning email (IT copy, no locale column on tier_orders).
      subject = `Il tuo corso Platinum ${courseTitle} — Elevate Hub`;
      html = platinumEmailHtml(courseTitle);
      text = platinumEmailText(courseTitle);
    } else {
      subject = "La tua consulenza — Elevate Hub";
      html = goldEmailHtml(courseTitle);
      text = goldEmailText(courseTitle);
    }
    const emailRes = await sendEmail({ to: email, subject, html, text, transactional: true });
    if (!emailRes.ok) console.error("tier delivery email failed:", emailRes.error);
    // Post-purchase follow-up scheduled 1 day from now.
    await schedulePostPurchaseFollowUp(email, courseTitle);
    return { ok: true, tier: order.tier };
  } catch (e) {
    console.error("claimAndDeliverTierOrder error:", e instanceof Error ? e.message : String(e));
    return { ok: false, error: true };
  }
}

/**
 * Shared post-purchase delivery for a **Silver enrollment** (full-access course).
 *
 * Same role as claimAndDeliverTierOrder, for the `enrollments` table. Used by
 * both POST /api/enrollments/verify (manual click) and the Stripe webhook.
 * The pending → active UPDATE guard keeps it idempotent (no double email / no
 * double referral credit) across retries and across the webhook + manual click.
 */
export async function claimAndDeliverSilverEnrollment(opts: {
  email: string;
  enrollmentId: string;
}): Promise<{ ok: boolean; already?: boolean; missing?: boolean }> {
  try {
    const { email, enrollmentId } = opts;
    const rows = await sql`
      UPDATE enrollments
      SET status = 'active', updated_at = now()
      WHERE id = ${enrollmentId} AND email = ${email} AND status = 'pending'
      RETURNING id, email, course_id, status, referral_code, stripe_payment_link`;
    if (!rows.length) {
      const existing = await sql`SELECT status FROM enrollments WHERE id = ${enrollmentId} AND email = ${email} LIMIT 1`;
      if (!existing.length) return { ok: false, missing: true };
      return { ok: true, already: true };
    }
    // Silver referrer reward — credited ONLY on the pending → active transition.
    if (rows[0].referral_code) {
      await sql`UPDATE referrals SET conversions = conversions + 1, earnings = earnings + ${REFERRAL_REWARD_SILVER} WHERE code = ${rows[0].referral_code}`;
    }
    const courseRows = await sql`SELECT title FROM courses WHERE id = ${rows[0].course_id} LIMIT 1`;
    const courseTitle = (courseRows[0] as any)?.title || "il tuo corso";
    await queueAdminPurchaseNotification({
      product: courseTitle,
      tier: "silver",
      amount: amountForOrder({
        tier: "silver",
        paymentLink: (rows[0] as any).stripe_payment_link,
        referralCode: (rows[0] as any).referral_code,
      }),
      customerEmail: rows[0].email,
      orderId: rows[0].id,
    });
    await flushDueScheduledEmails();
    const emailRes = await sendEmail({
      to: email,
      subject: "Il tuo accesso al corso è attivo! — Elevate Hub",
      transactional: true,
      html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">
            <h2 style="color:#0f172a">Il tuo accesso al corso è attivo! 🎉</h2>
            <p>Ciao ${email},</p>
            <p>La tua iscrizione è stata confermata e il tuo accesso al corso è ora <strong>attivo</strong>.</p>
            <p style="margin:24px 0">
              <a href="https://site-phi-six-14.vercel.app/login" style="background:#f59e0b;color:#0f172a;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Accedi alla tua dashboard</a>
            </p>
            <p style="color:#475569;font-size:14px">Accedi con la tua email a <a href="https://site-phi-six-14.vercel.app/login" style="color:#b45309">https://site-phi-six-14.vercel.app/login</a> per iniziare il corso: troverai moduli, lezioni, video e materiali.</p>
            <p style="color:#475569;font-size:14px">Buono studio!<br/>— Il Team Elevate Hub</p>
          </div>`,
      text: `Il tuo accesso al corso è attivo!\n\nAccedi a https://site-phi-six-14.vercel.app/login con la tua email per iniziare il corso.\n\n— Il Team Elevate Hub`,
    });
    if (!emailRes.ok) console.error("silver delivery email failed:", emailRes.error);
    await schedulePostPurchaseFollowUp(email, courseTitle);
    return { ok: true };
  } catch (e) {
    console.error("claimAndDeliverSilverEnrollment error:", e instanceof Error ? e.message : String(e));
    return { ok: false, error: true };
  }
}
