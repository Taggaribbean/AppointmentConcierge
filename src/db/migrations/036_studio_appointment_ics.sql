-- 036: Studio -- token .ics per singolo appuntamento (invito "Aggiungi al calendario").
ALTER TABLE studio_appointments ADD COLUMN IF NOT EXISTS ics_token TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS studio_appointments_ics_token_idx ON studio_appointments (ics_token);
