-- 014: Course slugs (human-readable URLs, e.g. /courses/corso-extension-ciglia)
ALTER TABLE courses ADD COLUMN IF NOT EXISTS slug TEXT;

-- Backfill the three existing courses with their canonical slugs.
UPDATE courses SET slug = 'corso-extension-ciglia' WHERE id = '55697c80-abf5-4701-b8dd-7b2e33389b9f' AND (slug IS NULL OR slug = '');
UPDATE courses SET slug = 'corso-team-building' WHERE id = 'e1a11689-a099-418b-b5de-53b7df019de7' AND (slug IS NULL OR slug = '');
UPDATE courses SET slug = 'corso-vendite-multicanalita' WHERE id = '22f1a88c-4095-4a04-9bb9-8a63efc036c6' AND (slug IS NULL OR slug = '');

-- Fallback: auto-generate a slug from the title for any other course missing one.
UPDATE courses SET slug = trim(both '-' from regexp_replace(translate(lower(title), 'àáâäãåèéêëìíîïòóôöõùúûüñç', 'aaaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', '-', 'g')) WHERE (slug IS NULL OR slug = '') AND title <> '';

-- Uniqueness (partial: NULL slugs are allowed until a course gets one).
CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_slug ON courses (slug) WHERE slug IS NOT NULL;
