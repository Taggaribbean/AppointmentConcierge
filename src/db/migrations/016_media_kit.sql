-- 016: Media kit files for the referral promoter program.
-- Stores files uploaded via /admin/media-kit (PDF/PNG). Files themselves live
-- in public/uploads/media-kit/; the table tracks name, type and size so the
-- referral dashboard can offer a "Scarica Media Kit" ZIP download.
CREATE TABLE IF NOT EXISTS media_kit_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
