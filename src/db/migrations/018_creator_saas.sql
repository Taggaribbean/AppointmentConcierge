-- Creator SaaS (part 1: foundations)
-- Creators: platform users who publish and manage their own courses, paying a monthly fee.
CREATE TABLE IF NOT EXISTS creators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | active | cancelled
  plan_started_at TIMESTAMPTZ,
  monthly_fee_cents INTEGER NOT NULL DEFAULT 4900,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Courses owned by a creator (NULL = platform-owned course).
ALTER TABLE courses ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES users(id) ON DELETE SET NULL;
-- Creator-provided external sales link for their course (optional; alternative to the platform checkout).
ALTER TABLE courses ADD COLUMN IF NOT EXISTS sales_link TEXT;
CREATE INDEX IF NOT EXISTS idx_courses_owner ON courses (owner_user_id);
