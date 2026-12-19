-- 027: Studio AI — Fase 1 (dashboard titolare studio: listino, clienti, appuntamenti, liste, impostazioni)
-- Modello dati pronto per la Fase 2 (AI): studio_clients.source (canale di origine) e
-- studio_settings (orari + istruzioni AI) vivono gia' qui.

CREATE TABLE IF NOT EXISTS studio_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  duration_minutes int,
  price_cents int,
  price_currency text DEFAULT 'eur',
  category text,
  active boolean DEFAULT true,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  email text,
  instagram text,
  notes text,
  custom_fields jsonb DEFAULT '{}',
  source text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES studio_clients ON DELETE CASCADE,
  service_id uuid REFERENCES studio_services ON DELETE SET NULL,
  starts_at timestamptz,
  duration_minutes int,
  status text DEFAULT 'confirmed' CHECK (status IN ('pending','confirmed','completed','cancelled')),
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio_list_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id uuid NOT NULL REFERENCES studio_lists ON DELETE CASCADE,
  email text NOT NULL,
  name text,
  created_at timestamptz DEFAULT now()
);

-- Una email per lista (case-insensitive): l'import salta i duplicati.
CREATE UNIQUE INDEX IF NOT EXISTS studio_list_members_list_email_idx ON studio_list_members (list_id, lower(email));

CREATE TABLE IF NOT EXISTS studio_settings (
  key text PRIMARY KEY,
  value jsonb
);

CREATE TABLE IF NOT EXISTS studio_custom_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  field_type text NOT NULL DEFAULT 'text' CHECK (field_type IN ('text','number','date','select')),
  options jsonb,
  active boolean DEFAULT true,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now()
);