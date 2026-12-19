-- 010: Bronze/Gold tier orders + course PDF URLs (JSONB array)
-- Bronze (Self-Study PDF) and Gold (1h Consultation) purchases are recorded in
-- tier_orders; the PDFs delivered by email come from courses.pdf_urls.

ALTER TABLE courses ADD COLUMN IF NOT EXISTS pdf_urls JSONB DEFAULT '[]';

CREATE TABLE IF NOT EXISTS tier_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  course_id UUID REFERENCES courses(id),
  tier TEXT NOT NULL CHECK (tier IN ('bronze','gold')),
  stripe_payment_link TEXT DEFAULT '',
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT now()
);
