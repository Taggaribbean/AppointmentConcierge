-- 031: Studio — onboarding titolari + richieste connessione assistita ("Ti connettiamo noi")
-- Stato onboarding per account (solo login email+password; la chiave admin non ha account).
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS onboarding_done boolean NOT NULL DEFAULT false;
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS onboarding_snoozed_at timestamptz;
-- Coda richieste di connessione assistita: il titolare lascia WhatsApp + Instagram,
-- il team completa la configurazione Meta dietro le quinte (nessun invio automatico).
CREATE TABLE IF NOT EXISTS studio_connect_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_account_id uuid NOT NULL REFERENCES studio_accounts(id) ON DELETE CASCADE,
  whatsapp_number text NOT NULL,
  instagram_handle text NOT NULL DEFAULT '',
  notes text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','done','rejected')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_connect_requests_account_idx ON studio_connect_requests (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_connect_requests_status_idx ON studio_connect_requests (status);
