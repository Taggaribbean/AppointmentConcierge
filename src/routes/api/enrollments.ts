import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";
import { sendEmail } from "~/lib/email";
import { silverPaymentLink, SILVER_REFERRAL_LINK } from "~/lib/payments";

function getPaymentLink(course: { id: string; price_cents: number }): string | null {
  return silverPaymentLink(course.id, course.price_cents);
}

export const Route = createFileRoute("/api/enrollments")({ server: { handlers: {
  POST: async ({ request }) => {
    try {
      const b = await request.json();
      const { email, courseId } = b;
      const referralCode = typeof b?.referralCode === "string" ? b.referralCode.trim().toUpperCase() : "";
      if (!email || !courseId) return Response.json({ error: "Email e courseId sono obbligatori" }, { status: 400 });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Email non valida" }, { status: 400 });
      // Inline migration: referral_code column on enrollments (see 013_referral_discounts.sql)
      await sql`ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS referral_code TEXT NOT NULL DEFAULT ''`;
      // Valid referral code unlocks the 20% discounted Silver link (€160);
      // invalid or empty code → normal link (€200). Referral discount never
      // combines with the 50% promo (that one is only via the ELEVATE50 popup).
      let referralApplied = false;
      if (referralCode) {
        const found = await sql`SELECT 1 FROM referrals WHERE code = ${referralCode} LIMIT 1`;
        if (found.length) referralApplied = true;
      }
      // Check course exists and is active
      const courses = await sql`SELECT id, title, subtitle, description, price_cents FROM courses WHERE id=${courseId} AND is_active=true`;
      if (!courses.length) return Response.json({ error: "Corso non trovato o non attivo" }, { status: 404 });
      const course = courses[0] as { id: string; title: string; subtitle: string; description: string; price_cents: number };
      const paymentLink = referralApplied ? SILVER_REFERRAL_LINK : getPaymentLink(course);
      if (!paymentLink) return Response.json({ error: "Nessun link di pagamento configurato per questo corso" }, { status: 400 });
      // Check for existing enrollment
      const existing = await sql`SELECT id, status, stripe_payment_link FROM enrollments WHERE email=${email} AND course_id=${courseId}`;
      if (existing.length) {
        const e = existing[0] as any;
        if (e.status === "active") {
          return Response.json({ enrollment: e, payment_link: e.stripe_payment_link, message: "Sei già iscritto a questo corso. Accedi alla tua dashboard per iniziare." });
        }
        return Response.json({ enrollment: e, payment_link: e.stripe_payment_link || paymentLink, message: "Iscrizione già presente: completa il pagamento tramite il link nella tua email." });
      }
      // Create enrollment with the correct payment link. NOTE: the referrer is
      // NOT credited here — the Silver reward (€16, 10% of the discounted €160)
      // is credited by POST /api/enrollments/verify only when the enrollment
      // flips pending → active, so earnings are never attributed at order
      // creation (see ./enrollments/verify.ts).
      const rows = await sql`INSERT INTO enrollments (email, course_id, status, stripe_payment_link, referral_code) VALUES (${email}, ${courseId}, 'pending', ${paymentLink}, ${referralApplied ? referralCode : ""}) RETURNING *`;
      const enrollment = rows[0];
      // Confirmation email with payment link + login instructions (in italiano)
      const priceEuros = (course.price_cents / 100).toFixed(2);
      const displayPrice = referralApplied ? "160.00" : priceEuros;
      const emailRes = await sendEmail({
        to: email,
        subject: `La tua iscrizione a ${course.title} — Elevate Hub`,
        // Transactional: functional confirmation with the payment link —
        // always delivered, never suppressed by email_opt_outs.
        transactional: true,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">
            <h2 style="color:#0f172a">Grazie per esserti iscritto a <span style="color:#b45309">${course.title}</span>! 🎓</h2>
            <p>La tua iscrizione è stata registrata. Per completarla e iniziare il corso, paga tramite il link qui sotto:</p>
            <p style="margin:24px 0">
              <a href="${paymentLink}" style="background:#f59e0b;color:#0f172a;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Paga ora — €${displayPrice}</a>
            </p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:16px 0">
              <p style="margin:0 0 8px;font-weight:bold;color:#0f172a">Riepilogo del corso</p>
              <p style="margin:0;color:#475569;font-size:14px">${course.title}${course.subtitle ? ` — ${course.subtitle}` : ""}</p>
              <p style="margin:4px 0 0;color:#475569;font-size:14px">Prezzo: <strong>€${displayPrice}</strong></p>
            </div>
            <p style="color:#475569;font-size:14px">Dopo il pagamento torna sulla <a href="https://site-phi-six-14.vercel.app/courses/${courseId}" style="color:#b45309">pagina del corso</a> e clicca su <strong>"Attiva l'accesso"</strong> per sbloccare il corso.</p>
            <p style="color:#475569;font-size:14px">In alternativa, puoi accedere a <a href="https://site-phi-six-14.vercel.app/login" style="color:#b45309">https://site-phi-six-14.vercel.app/login</a> con la tua email per iniziare il corso.</p>
            <p style="color:#475569;font-size:14px">A presto!<br/>— Il Team Elevate Hub</p>
          </div>`,
        text: `Grazie per esserti iscritto a ${course.title}!\n\nLa tua iscrizione è stata registrata. Per completarla, paga tramite questo link:\n${paymentLink}\n\nRiepilogo del corso: ${course.title} — €${displayPrice}\n\nDopo il pagamento torna sulla pagina del corso e clicca su "Attiva l'accesso" per sbloccare il corso:\nhttps://site-phi-six-14.vercel.app/courses/${courseId}\n\nIn alternativa, accedi a https://site-phi-six-14.vercel.app/login con la tua email per iniziare il corso.\n\n— Il Team Elevate Hub`,
      });
      if (!emailRes.ok) console.error("enrollment email failed:", emailRes.error);
      return Response.json({
        enrollment,
        payment_link: paymentLink,
        referral_applied: referralApplied,
        message: "Controlla la tua email per completare l'iscrizione! Ti abbiamo inviato il link di pagamento."
      }, { status: 201 });
    } catch {
      return Response.json({ error: "Impossibile creare l'iscrizione" }, { status: 500 });
    }
  },
  GET: async ({ request }) => {
    try {
      const url = new URL(request.url);
      const email = url.searchParams.get("email");
      if (!email) return Response.json({ error: "Email è obbligatoria" }, { status: 400 });
      const rows = await sql`
        SELECT e.id, e.email, e.course_id, e.status, e.stripe_payment_link, e.stripe_session_id, e.created_at, e.updated_at,
               c.title, c.subtitle, c.description, c.category, c.price_cents, c.image_url, c.video_url,
               c.title_it, c.subtitle_it, c.description_it, c.title_en, c.subtitle_en, c.description_en,
               c.extra_content_text, c.extra_content_text_it, c.extra_content_text_en, c.extra_pdf_urls, c.course_images
        FROM enrollments e
        JOIN courses c ON c.id = e.course_id
        WHERE e.email = ${email}
        ORDER BY e.created_at DESC
      `;
      const enrollments = rows.map((r: any) => ({
        id: r.id,
        email: r.email,
        course_id: r.course_id,
        status: r.status,
        stripe_payment_link: r.stripe_payment_link,
        stripe_session_id: r.stripe_session_id,
        created_at: r.created_at,
        updated_at: r.updated_at,
        course: {
          title: r.title,
          subtitle: r.subtitle,
          description: r.description,
          category: r.category,
          price_cents: r.price_cents,
          image_url: r.image_url,
          video_url: r.video_url,
          title_it: r.title_it,
          subtitle_it: r.subtitle_it,
          description_it: r.description_it,
          title_en: r.title_en,
          subtitle_en: r.subtitle_en,
          description_en: r.description_en,
          extra_content_text: r.extra_content_text,
          extra_content_text_it: r.extra_content_text_it,
          extra_content_text_en: r.extra_content_text_en,
          extra_pdf_urls: r.extra_pdf_urls,
          course_images: r.course_images,
        }
      }));
      return Response.json({ enrollments });
    } catch {
      return Response.json({ error: "Impossibile caricare le iscrizioni" }, { status: 500 });
    }
  }
} } });
