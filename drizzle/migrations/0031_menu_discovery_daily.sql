CREATE TABLE public.menu_discovery_daily (
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT current_date,
  platform text NOT NULL CHECK (platform IN ('google', 'chatgpt', 'claude', 'perplexity', 'gemini', 'copilot')),
  event_type text NOT NULL CHECK (event_type IN ('search_index', 'live_lookup', 'diner_click', 'training_crawl')),
  hit_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (restaurant_id, day, platform, event_type)
);

COMMENT ON TABLE public.menu_discovery_daily IS 'Daily aggregate counts of search and AI assistant activity on public menu pages. Holds no personal data.';

GRANT SELECT ON public.menu_discovery_daily TO authenticated;
GRANT ALL ON public.menu_discovery_daily TO service_role;

ALTER TABLE public.menu_discovery_daily ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Restaurant staff can view discovery activity"
  ON public.menu_discovery_daily
  FOR SELECT
  TO authenticated
  USING (public.is_restaurant_staff((select auth.uid()), restaurant_id));

CREATE OR REPLACE FUNCTION public.increment_menu_discovery(p_restaurant_id uuid, p_platform text, p_event_type text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.menu_discovery_daily (restaurant_id, day, platform, event_type, hit_count)
  VALUES (p_restaurant_id, current_date, p_platform, p_event_type, 1)
  ON CONFLICT (restaurant_id, day, platform, event_type)
  DO UPDATE SET hit_count = public.menu_discovery_daily.hit_count + 1;
$$;

REVOKE ALL ON FUNCTION public.increment_menu_discovery(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_menu_discovery(uuid, text, text) TO service_role;