-- 035: Studio — presa visione legale/GDPR (Fase 1).
-- Traccia data/ora di accettazione dei testi legali (DPA + informative)
-- sulla riga studio_accounts, con versione dei testi accettati.
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS legal_dpa_at timestamptz;
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS legal_privacy_at timestamptz;
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS legal_clients_at timestamptz;
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS legal_version text;
