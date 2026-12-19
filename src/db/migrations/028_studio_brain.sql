-- 028: Studio AI — Fase 2b (cervello AI, simulazione-first)
-- Conversazioni, messaggi e approvazioni umane per il motore AI.
-- studio_services.payment_link: pronto per la Fase finale (link Stripe del servizio).
CREATE TABLE IF NOT EXISTS studio_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL DEFAULT 'simulation',
  external_id text,
  client_id uuid REFERENCES studio_clients(id) ON DELETE SET NULL,
  state jsonb DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed','archived')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS studio_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES studio_conversations(id) ON DELETE CASCADE,
  channel text,
  direction text NOT NULL CHECK (direction IN ('in','out')),
  text text NOT NULL,
  payload jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS studio_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES studio_conversations(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'other' CHECK (kind IN ('unknown_service','schedule_slots','confirm_booking','free_text','other')),
  question text NOT NULL,
  context jsonb DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','done')),
  human_note text,
  created_at timestamptz DEFAULT now(),
  resolved_at timestamptz
);
ALTER TABLE studio_services ADD COLUMN IF NOT EXISTS payment_link text;
CREATE INDEX IF NOT EXISTS studio_messages_conv_created_idx ON studio_messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS studio_appointments_starts_idx ON studio_appointments (starts_at);
CREATE INDEX IF NOT EXISTS studio_approvals_status_idx ON studio_approvals (status);