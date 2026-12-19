-- 038: Studio — Lead generation (Fase 1).
-- Il titolare imposta dei criteri di ricerca (keywords + località) e l'app
-- raccoglie richieste/annunci pertinenti dal web (Subito.it) in una sezione
-- "Lead". I gruppi Facebook restano coperti dall'import manuale.
-- Fase 2 (bozza AI del primo contatto) e Fase 3 (contatto automatico) NON sono
-- in questa migrazione.
CREATE TABLE IF NOT EXISTS studio_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_account_id uuid NOT NULL REFERENCES studio_accounts(id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'manual',
  source_url text,
  title text NOT NULL,
  description text,
  location text,
  price text,
  contact_info text,
  status text NOT NULL DEFAULT 'new',
  matched_keyword text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT studio_leads_source_check CHECK (source IN ('subito', 'facebook', 'manual')),
  CONSTRAINT studio_leads_status_check CHECK (status IN ('new', 'to_contact', 'contacted', 'archived'))
);
CREATE INDEX IF NOT EXISTS studio_leads_account_idx
  ON studio_leads (studio_account_id, created_at DESC);
-- Dedup per studio: lo stesso annuncio (stessa URL) non entra due volte.
-- Le lead senza URL (import manuale senza link) non sono vincolate.
CREATE UNIQUE INDEX IF NOT EXISTS studio_leads_account_url_idx
  ON studio_leads (studio_account_id, source_url) WHERE source_url IS NOT NULL;

-- Criteri di ricerca per studio. Il default copre i corsi del settore beauty:
-- chi cerca un corso di estetica/ciglia/nail/trucco è una lead per lo studio.
ALTER TABLE studio_accounts ADD COLUMN IF NOT EXISTS lead_gen_settings jsonb NOT NULL DEFAULT '{"keywords":["cerco corso estetica","corso extension ciglia","cerco corso lash","corso onicotecnica","cerco corso trucco"],"location":null}'::jsonb;
