-- 030: Studio — calendario sul telefono (feed iCal privato per studio)
-- Ogni account titolare ha il proprio feed con token casuale (capability URL).
-- Gli appuntamenti vengono legati all'account quando creati/aggiornati da una
-- sessione account (le richieste con chiave admin restano non legate).

ALTER TABLE studio_appointments ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS studio_appointments_account_idx ON studio_appointments (studio_account_id);

CREATE TABLE IF NOT EXISTS studio_calendar_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_account_id uuid NOT NULL REFERENCES studio_accounts(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_calendar_feeds_account_idx ON studio_calendar_feeds (studio_account_id);