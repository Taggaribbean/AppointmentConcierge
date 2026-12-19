-- 026: paintings table for Nerio Vela's art gallery (admin-managed, sold via Stripe links)
CREATE TABLE IF NOT EXISTS paintings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  image_url text,
  price_original_cents integer,
  price_canvas_cents integer,
  price_poster_cents integer,
  pa_link text,
  canvas_link text,
  poster_link text,
  delivery_time text,
  is_active boolean DEFAULT true,
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
