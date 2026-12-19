-- 044: Studio — chiamate in ENTRATA (inbound) con lo stesso assistente vocale.
-- Lo stesso assistente per-studio risponde alle chiamate in entrata: in
-- studio_calls si registra la direzione (inbound/outbound) e il numero
-- chiamante. Il chiamante che non è già una lead viene salvato come nuova lead
-- con source 'call' (nome se detto, numero, richiesta nel riassunto).
ALTER TABLE studio_calls ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'outbound';
ALTER TABLE studio_calls DROP CONSTRAINT IF EXISTS studio_calls_direction_check;
ALTER TABLE studio_calls ADD CONSTRAINT studio_calls_direction_check
  CHECK (direction IN ('inbound', 'outbound'));

ALTER TABLE studio_leads DROP CONSTRAINT IF EXISTS studio_leads_source_check;
ALTER TABLE studio_leads ADD CONSTRAINT studio_leads_source_check
  CHECK (source IN ('subito', 'tavily', 'facebook', 'manual', 'call'));
