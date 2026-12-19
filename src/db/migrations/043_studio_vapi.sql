-- 043: Studio — chiamate con assistente vocale (Vapi).
-- Ogni studio ha il proprio assistente vocale creato via API (italiano, si
-- dichiara AI). Le chiamate in uscita e i loro esiti (webhook end-of-call-report)
-- vivono in studio_calls; l'ultimo riassunto resta anche sul lead.
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS vapi_assistant_id text;
-- Hash della configurazione inviata all'assistente: se cambia (servizi, orari,
-- istruzioni) l'assistente viene aggiornato con PATCH.
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS vapi_assistant_hash text;

ALTER TABLE studio_leads ADD COLUMN IF NOT EXISTS last_call_summary text;

CREATE TABLE IF NOT EXISTS studio_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_account_id uuid NOT NULL REFERENCES studio_accounts(id) ON DELETE CASCADE,
  vapi_call_id text,
  lead_id uuid REFERENCES studio_leads(id) ON DELETE SET NULL,
  client_id uuid REFERENCES studio_clients(id) ON DELETE SET NULL,
  phone_number text,
  status text NOT NULL DEFAULT 'queued',
  duration_seconds int,
  transcript text,
  summary text,
  recording_url text,
  ended_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_calls_account_idx
  ON studio_calls (studio_account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS studio_calls_lead_idx
  ON studio_calls (lead_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS studio_calls_vapi_id_idx
  ON studio_calls (vapi_call_id) WHERE vapi_call_id IS NOT NULL;
