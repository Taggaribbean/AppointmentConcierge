-- 040: Studio — "Connetti con Meta" (OAuth Facebook) + fix storage settings per-account.
--
-- 1) studio_settings aveva la PRIMARY KEY solo su (key): la riga storica globale
--    (studio_account_id NULL) occupa la chiave, quindi l'INSERT per-account di
--    PUT /api/studio/settings (es. social_connections) falliva con duplicate key
--    e il salvataggio per account non avveniva. Si sostituisce il vincolo con un
--    indice univoco su (key, COALESCE(studio_account_id, zero-uuid)): la riga
--    globale resta unica, ogni account puo' avere la propria riga con la stessa key.
--
-- 2) studio_meta_oauth_states: state OAuth monouso legato all'account titolare
--    (10 minuti di validita'), con il redirect_uri usato nel dialog.
--    Nessun dato sensibile: solo state random, account e redirect.

ALTER TABLE studio_settings DROP CONSTRAINT IF EXISTS studio_settings_pkey;

CREATE UNIQUE INDEX IF NOT EXISTS studio_settings_key_account_uidx
  ON studio_settings (key, COALESCE(studio_account_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE TABLE IF NOT EXISTS studio_meta_oauth_states (
  state text PRIMARY KEY,
  studio_account_id uuid NOT NULL REFERENCES studio_accounts(id) ON DELETE CASCADE,
  redirect_uri text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS studio_meta_oauth_states_account_idx ON studio_meta_oauth_states (studio_account_id);
