-- 012: Bilingual course content (base columns = English, _it columns = Italian)
-- Applies to courses, course_modules and module_lessons.

ALTER TABLE courses ADD COLUMN IF NOT EXISTS title_it TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS subtitle_it TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS description_it TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS video_url_it TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS pdf_urls_it JSONB NOT NULL DEFAULT '[]';

ALTER TABLE course_modules ADD COLUMN IF NOT EXISTS title_it TEXT NOT NULL DEFAULT '';
ALTER TABLE course_modules ADD COLUMN IF NOT EXISTS description_it TEXT NOT NULL DEFAULT '';

ALTER TABLE module_lessons ADD COLUMN IF NOT EXISTS title_it TEXT NOT NULL DEFAULT '';
ALTER TABLE module_lessons ADD COLUMN IF NOT EXISTS description_it TEXT NOT NULL DEFAULT '';
ALTER TABLE module_lessons ADD COLUMN IF NOT EXISTS content_text_it TEXT NOT NULL DEFAULT '';
