-- 023: "3 caselle immagine" — image gallery box on the student course page.
-- Up to 3 image URLs per course (language-neutral, like the extra PDFs),
-- shown in a gallery box below the "Contenuti extra" area.
ALTER TABLE courses ADD COLUMN IF NOT EXISTS course_images JSONB NOT NULL DEFAULT '[]'::jsonb;
