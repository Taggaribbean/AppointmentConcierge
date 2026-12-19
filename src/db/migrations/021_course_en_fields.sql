-- 021: English content fields for courses, modules and lessons.
-- EN fields are empty by default: rendering falls back to base (IT) content
-- until translations/images are provided by the owner.
ALTER TABLE courses ADD COLUMN IF NOT EXISTS title_en TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS subtitle_en TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS description_en TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS image_url_en TEXT NOT NULL DEFAULT '';
ALTER TABLE course_modules ADD COLUMN IF NOT EXISTS title_en TEXT NOT NULL DEFAULT '';
ALTER TABLE course_modules ADD COLUMN IF NOT EXISTS description_en TEXT NOT NULL DEFAULT '';
ALTER TABLE module_lessons ADD COLUMN IF NOT EXISTS title_en TEXT NOT NULL DEFAULT '';
ALTER TABLE module_lessons ADD COLUMN IF NOT EXISTS description_en TEXT NOT NULL DEFAULT '';
ALTER TABLE module_lessons ADD COLUMN IF NOT EXISTS content_text_en TEXT NOT NULL DEFAULT '';
