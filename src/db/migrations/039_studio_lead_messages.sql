-- 039: Studio — Lead generation Fase 2: bozza AI del messaggio di primo contatto.
-- L'AI prepara una bozza personalizzata a partire dall'annuncio trovato; il
-- titolare la rivede/modifica e la invia A MANO (WhatsApp/IG/email).
-- Nessun invio automatico: la colonna serve solo a persistene la bozza.
ALTER TABLE studio_leads ADD COLUMN IF NOT EXISTS ai_message text;
ALTER TABLE studio_leads ADD COLUMN IF NOT EXISTS ai_message_at timestamptz;
