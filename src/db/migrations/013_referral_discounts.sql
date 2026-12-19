-- 013: Referral-discount tracking on enrollments + tier_orders.
-- Stores the referral code used at checkout so conversions can be attributed;
-- the discount itself is applied via dedicated Stripe payment links
-- (SILVER_REFERRAL_LINK €160 / BRONZE_REFERRAL_LINK €64) chosen server-side.
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS referral_code TEXT NOT NULL DEFAULT '';
ALTER TABLE tier_orders ADD COLUMN IF NOT EXISTS referral_code TEXT NOT NULL DEFAULT '';
