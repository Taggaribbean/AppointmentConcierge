CREATE TABLE IF NOT EXISTS users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL, name text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, course_id text NOT NULL, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed')), enrolled_at timestamptz NOT NULL DEFAULT now(), progress int NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100));
CREATE TABLE IF NOT EXISTS referrals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), referrer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, referred_email text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','signed_up')), code text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS contact_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, email text NOT NULL, subject text, message text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE IF NOT EXISTS jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT 'SME Careers',
  description TEXT NOT NULL,
  perks TEXT[] DEFAULT '{}',
  referral_url TEXT NOT NULL,
  source TEXT DEFAULT 'sme.careers',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO settings (key, value) VALUES ('admin_api_key', 'elevate-admin-2026') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS transcription_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), customer_email TEXT NOT NULL, customer_name TEXT,
  file_url TEXT NOT NULL, language TEXT NOT NULL DEFAULT 'english', turnaround_time TEXT DEFAULT '5_days',
  text_format TEXT DEFAULT 'clean_verbatim', number_of_speakers TEXT DEFAULT '1_or_2', comment TEXT,
  status TEXT DEFAULT 'pending', gotranscript_order_id INTEGER, order_total DECIMAL(10,2),
  delivery_estimate TEXT, transcription_url TEXT, callback_received_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE referrals ADD COLUMN IF NOT EXISTS clicks INTEGER DEFAULT 0;
ALTER TABLE referrals ADD COLUMN IF NOT EXISTS conversions INTEGER DEFAULT 0;
ALTER TABLE referrals ADD COLUMN IF NOT EXISTS earnings DECIMAL(10,2) DEFAULT 0.00;

ALTER TABLE transcription_orders ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS job_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES jobs(id),
  applicant_name TEXT NOT NULL,
  applicant_email TEXT NOT NULL,
  applicant_message TEXT,
  resume_url TEXT,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ab_test_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant TEXT NOT NULL,
  action TEXT NOT NULL,
  session_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE referrals ADD COLUMN IF NOT EXISTS owner_email TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS course_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS module_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  video_url TEXT DEFAULT '',
  content_text TEXT DEFAULT '',
  pdf_url TEXT DEFAULT '',
  duration_minutes INTEGER DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_course_modules_course_id ON course_modules(course_id);
CREATE INDEX IF NOT EXISTS idx_module_lessons_module_id ON module_lessons(module_id);
