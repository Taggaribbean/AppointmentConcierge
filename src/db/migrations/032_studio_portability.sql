-- 032: Studio — portabilità dati (GDPR): esportazione JSON + cancellazione totale per account.
-- Aggiunge studio_account_id a TUTTE le tabelle studio così la cancellazione di
-- un account titolare (ON DELETE CASCADE) rimuove ogni suo dato, e l'export
-- JSON può filtrare per account su ogni sezione.
-- Nota: le righe pre-esistenti (colonna NULL) non appartengono a nessun account
-- e restano fuori da export/delete per-account (comportamento monotenant storico).
-- studio_appointments ha gia' la colonna dalla 030: ADD COLUMN IF NOT EXISTS = no-op.

ALTER TABLE studio_services ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_clients ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_appointments ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_custom_fields ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_lists ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_list_members ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_settings ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_conversations ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_messages ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;
ALTER TABLE studio_approvals ADD COLUMN IF NOT EXISTS studio_account_id uuid REFERENCES studio_accounts(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS studio_services_account_idx ON studio_services (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_clients_account_idx ON studio_clients (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_appointments_account_idx ON studio_appointments (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_custom_fields_account_idx ON studio_custom_fields (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_lists_account_idx ON studio_lists (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_list_members_account_idx ON studio_list_members (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_settings_account_idx ON studio_settings (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_conversations_account_idx ON studio_conversations (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_messages_account_idx ON studio_messages (studio_account_id);
CREATE INDEX IF NOT EXISTS studio_approvals_account_idx ON studio_approvals (studio_account_id);
