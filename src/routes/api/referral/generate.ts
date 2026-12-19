import { createFileRoute } from "@tanstack/react-router";
import { sql } from "~/db";

export const Route = createFileRoute("/api/referral/generate")({
  server: { handlers: { POST: async ({ request }) => {
    try {
      const body = await request.json();
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!email || !/^\S+@\S+\.\S+$/.test(email)) return Response.json({ error: "A valid email is required" }, { status: 400 });
      const query = sql();
      await query`ALTER TABLE referrals ADD COLUMN IF NOT EXISTS owner_email TEXT NOT NULL DEFAULT ''`;
      const existing = await query`SELECT code FROM referrals WHERE owner_email = ${email} LIMIT 1`;
      if (existing.length) return Response.json({ code: existing[0].code });
      let code = "";
      for (let i = 0; i < 5; i++) {
        const candidate = `REF-${crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
        const taken = await query`SELECT 1 FROM referrals WHERE code = ${candidate} LIMIT 1`;
        if (!taken.length) { code = candidate; break; }
      }
      if (!code) return Response.json({ error: "Unable to create a unique code" }, { status: 500 });
      await query`INSERT INTO referrals (referred_email, owner_email, code, clicks, conversions, earnings) VALUES (${email}, ${email}, ${code}, 0, 0, 0)`;
      return Response.json({ code });
    } catch (error) { console.error(error); return Response.json({ error: "Unable to generate referral code" }, { status: 500 }); }
  } } },
});
