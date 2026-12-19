-- 041: Studio — Lead generation: fonte web (Tavily).
-- La ricerca lead ora interroga anche l'API Tavily (risultati web) oltre a
-- Subito.it. Il CHECK su studio_leads.source va esteso con 'tavily'.
ALTER TABLE studio_leads DROP CONSTRAINT IF EXISTS studio_leads_source_check;
ALTER TABLE studio_leads ADD CONSTRAINT studio_leads_source_check
  CHECK (source IN ('subito', 'tavily', 'facebook', 'manual'));
