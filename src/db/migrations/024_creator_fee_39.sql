-- Creator SaaS: fee mensile fissata a €39 (3900 centesimi) — decisione owner 15/08.
-- La migration 018 aveva impostato il default a €49 (4900); nessun creator esiste ancora.
ALTER TABLE creators ALTER COLUMN monthly_fee_cents SET DEFAULT 3900;
