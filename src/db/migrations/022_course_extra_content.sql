-- 022: "Contenuti extra" box on the student course page.
-- Rich-text extra materials (localized: base + optional IT/EN overrides)
-- and a shared list of downloadable PDF urls shown under the video player.
ALTER TABLE courses ADD COLUMN IF NOT EXISTS extra_content_text TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS extra_content_text_it TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS extra_content_text_en TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS extra_pdf_urls JSONB NOT NULL DEFAULT '[]'::jsonb;
