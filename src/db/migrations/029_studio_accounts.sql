-- 029: Studio — registrazione titolari (account email+password + sessioni)
-- Gli account dei titolari di studio coesistono con la chiave admin condivisa.
CREATE TABLE IF NOT EXISTS studio_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text,
  studio_name text NOT NULL,
  privacy_consent boolean NOT NULL DEFAULT false,
  terms_consent boolean NOT NULL DEFAULT true,
  marketing_consent boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS studio_sessions (
  token text PRIMARY KEY,
  studio_account_id uuid NOT NULL REFERENCES studio_accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_sessions_account_idx ON studio_sessions (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_sessions_expires_idx ON studio_sessions (expires_at);
