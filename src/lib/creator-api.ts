import { sql } from "~/db";

/**
 * Shared helpers for the Creator SaaS APIs.
 *
 * Auth model: the caller identifies themselves with the email of a registered
 * user (a `users` row is created at first login via /api/auth/login). Unknown
 * email → 401. Course/module/lesson/enrollment/upload endpoints additionally
 * require the user's `creators` row to have status 'active' (manual approval
 * after Stripe payment verification) → 403 otherwise.
 *
 * v1 fee decision (15/08, owner): €39/month, collected via a hosted Stripe
 * payment link for the first month + manual renewal. No recurring subscription.
 */

export const CREATOR_PAYMENT_LINK = "https://buy.stripe.com/9B628t61MeHB8MZ4j97N60j";
export const CREATOR_MONTHLY_FEE_CENTS = 3900;

export function emailOf(raw: string): string {
  return (raw || "").trim().toLowerCase();
}

export async function userFor(email: string): Promise<{ id: string; name: string } | null> {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const rows = await sql`SELECT id, name FROM users WHERE email = ${email} LIMIT 1`;
  return rows.length ? rows[0] : null;
}

export type CreatorRow = {
  id: string;
  user_id: string;
  status: "pending" | "active" | "cancelled";
  plan_started_at: string | null;
  monthly_fee_cents: number;
  created_at: string;
};

export async function creatorRowFor(userId: string): Promise<CreatorRow | null> {
  const rows = await sql`SELECT * FROM creators WHERE user_id = ${userId} LIMIT 1`;
  return rows.length ? rows[0] : null;
}

export async function isActiveCreator(userId: string): Promise<boolean> {
  const rows = await sql`SELECT 1 FROM creators WHERE user_id = ${userId} AND status = 'active' LIMIT 1`;
  return rows.length > 0;
}

/** True when the course exists AND belongs to the given user. */
export async function courseOwnedBy(courseId: string, userId: string): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM courses WHERE id = ${courseId} AND owner_user_id = ${userId} LIMIT 1`;
  return rows.length > 0;
}

/** True when the module exists AND belongs to one of the user's courses. */
export async function moduleOwnedBy(moduleId: string, userId: string): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM course_modules cm
    JOIN courses c ON c.id = cm.course_id
    WHERE cm.id = ${moduleId} AND c.owner_user_id = ${userId} LIMIT 1`;
  return rows.length > 0;
}

/** True when the lesson exists AND belongs to one of the user's courses. */
export async function lessonOwnedBy(lessonId: string, userId: string): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM module_lessons ml
    JOIN course_modules cm ON cm.id = ml.module_id
    JOIN courses c ON c.id = cm.course_id
    WHERE ml.id = ${lessonId} AND c.owner_user_id = ${userId} LIMIT 1`;
  return rows.length > 0;
}
