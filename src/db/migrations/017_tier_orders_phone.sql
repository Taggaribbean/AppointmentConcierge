-- 017: Platinum tier orders — phone column + extend tier CHECK constraint.
-- Platinum (in-person course in Turin or remote, €450 / €350 with referral)
-- requires a phone number at checkout so the team can contact the buyer and
-- schedule the training (date + modality). The existing CHECK constraint only
-- allowed bronze/gold, so it must be dropped and re-created to include platinum.
ALTER TABLE tier_orders ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE tier_orders DROP CONSTRAINT IF EXISTS tier_orders_tier_check;
ALTER TABLE tier_orders ADD CONSTRAINT tier_orders_tier_check CHECK (tier IN ('bronze','gold','platinum'));
