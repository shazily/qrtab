-- QR-01: Add Dufoodie integration pointer columns to restaurants table.
-- These columns link QRtab restaurants to their Dufoodie directory counterparts
-- without sharing credentials or merging databases.

-- Add dufoodie_slug column (the restaurant's slug on dufoodie.ae)
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS dufoodie_slug text;

-- Add dufoodie_link_status column with check constraint
-- Status values: suggested (auto-detected match), verified (confirmed by webhook), removed (explicitly unlinked)
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS dufoodie_link_status text;

-- Add check constraint for valid status values (idempotent: drop if exists first)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'restaurants_dufoodie_link_status_check'
  ) THEN
    ALTER TABLE public.restaurants DROP CONSTRAINT restaurants_dufoodie_link_status_check;
  END IF;
END$$;

ALTER TABLE public.restaurants
ADD CONSTRAINT restaurants_dufoodie_link_status_check
CHECK (dufoodie_link_status IS NULL OR dufoodie_link_status IN ('suggested', 'verified', 'removed'));

-- Index for faster lookups when Dufoodie queries by slug
CREATE INDEX IF NOT EXISTS restaurants_dufoodie_slug_idx ON public.restaurants(dufoodie_slug) WHERE dufoodie_slug IS NOT NULL;

COMMENT ON COLUMN public.restaurants.dufoodie_slug IS 'The restaurant slug on dufoodie.ae (pointer only, no credential sharing)';
COMMENT ON COLUMN public.restaurants.dufoodie_link_status IS 'Link status: suggested (auto-match), verified (webhook-confirmed), removed (unlinked)';
