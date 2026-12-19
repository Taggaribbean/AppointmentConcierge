-- Link transcription orders to an optional logged-in user (magic link auth).
ALTER TABLE transcription_orders ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
