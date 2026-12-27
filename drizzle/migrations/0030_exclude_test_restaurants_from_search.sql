ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS is_test_restaurant boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.restaurants.is_test_restaurant IS 'Internal test tenant: excluded from public sitemaps and search listings';