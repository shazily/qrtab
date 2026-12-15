ALTER TABLE public.restaurants ADD COLUMN review_reward jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE public.menu_daily_stats (
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('qr_scan','dish_view','link_click')),
  ref text NOT NULL DEFAULT '',
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (restaurant_id, day, kind, ref)
);
GRANT SELECT ON public.menu_daily_stats TO authenticated;
GRANT ALL ON public.menu_daily_stats TO service_role;
ALTER TABLE public.menu_daily_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers read menu reach" ON public.menu_daily_stats FOR SELECT TO authenticated
  USING (public.has_restaurant_role((select auth.uid()), restaurant_id, 'manager'::public.app_role));

CREATE FUNCTION public.bump_menu_stat(_restaurant_id uuid, _kind text, _ref text) RETURNS void
LANGUAGE sql SET search_path = public AS $$
  INSERT INTO public.menu_daily_stats (restaurant_id, day, kind, ref, count)
  VALUES (_restaurant_id, (now() AT TIME ZONE 'Asia/Dubai')::date, _kind, coalesce(_ref, ''), 1)
  ON CONFLICT (restaurant_id, day, kind, ref) DO UPDATE SET count = public.menu_daily_stats.count + 1;
$$;
REVOKE EXECUTE ON FUNCTION public.bump_menu_stat(uuid, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_menu_stat(uuid, text, text) TO service_role;

CREATE TABLE public.reward_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[0-9]{4}$'),
  channel text NOT NULL CHECK (channel IN ('google','instagram')),
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  reward_title text NOT NULL,
  issued_by uuid NOT NULL,
  issued_label text NOT NULL DEFAULT 'Staff',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  redeemed_at timestamptz
);
CREATE INDEX reward_codes_restaurant_created_idx ON public.reward_codes (restaurant_id, created_at DESC);
CREATE INDEX reward_codes_table_idx ON public.reward_codes (table_id, code);
CREATE INDEX reward_codes_item_idx ON public.reward_codes (menu_item_id);
GRANT SELECT ON public.reward_codes TO authenticated;
GRANT ALL ON public.reward_codes TO service_role;
ALTER TABLE public.reward_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read reward codes" ON public.reward_codes FOR SELECT TO authenticated
  USING (public.is_restaurant_staff((select auth.uid()), restaurant_id));