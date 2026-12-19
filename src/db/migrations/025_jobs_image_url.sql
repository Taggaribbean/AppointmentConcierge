-- 025: add image_url to jobs (nullable, for /opportunita landing cards)
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS image_url TEXT;
