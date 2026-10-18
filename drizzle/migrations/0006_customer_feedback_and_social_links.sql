ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS google_place_id text;
CREATE TABLE public.analytics_cache (restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE, cache_key text NOT NULL, payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (restaurant_id, cache_key));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analytics_cache TO authenticated;
GRANT ALL ON public.analytics_cache TO service_role;
ALTER TABLE public.analytics_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers manage restaurant analytics cache" ON public.analytics_cache FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));