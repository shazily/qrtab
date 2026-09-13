
-- 1. First account becomes platform owner
CREATE OR REPLACE FUNCTION public.claim_platform_owner()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.platform_admins) THEN RETURN false; END IF;
  INSERT INTO public.platform_admins (user_id) VALUES (uid) ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_platform_owner() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.claim_platform_owner() TO authenticated;

-- 2. Restaurant settings
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS auto_send_to_kitchen boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS wifi_ssid text,
  ADD COLUMN IF NOT EXISTS wifi_password text,
  ADD COLUMN IF NOT EXISTS loyalty_points_per_currency numeric NOT NULL DEFAULT 1;

-- 3. Menu item tags
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS diet_tags text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS meal_periods text[] NOT NULL DEFAULT '{}'::text[];

-- 4. Session context
ALTER TABLE public.table_sessions
  ADD COLUMN IF NOT EXISTS waiter_id uuid REFERENCES public.staff_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS party_size integer,
  ADD COLUMN IF NOT EXISTS appetite text,
  ADD COLUMN IF NOT EXISTS allergies text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS diet_preferences text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS guest_profile_id uuid;

-- 5. Order approval + status history
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'accepted',
  ADD COLUMN IF NOT EXISTS status_note text;

CREATE TABLE IF NOT EXISTS public.order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.order_events TO authenticated;
GRANT ALL ON public.order_events TO service_role;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read order events" ON public.order_events FOR SELECT TO authenticated
  USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "staff write order events" ON public.order_events FOR INSERT TO authenticated
  WITH CHECK (public.is_restaurant_staff(auth.uid(), restaurant_id));

-- 6. Offers
CREATE TABLE IF NOT EXISTS public.restaurant_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'promotion',
  title text NOT NULL,
  body text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.restaurant_offers TO authenticated;
GRANT ALL ON public.restaurant_offers TO service_role;
ALTER TABLE public.restaurant_offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read offers" ON public.restaurant_offers FOR SELECT TO authenticated
  USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes offers" ON public.restaurant_offers FOR ALL TO authenticated
  USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'::app_role))
  WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'::app_role));

-- 7. Loyalty
CREATE TABLE IF NOT EXISTS public.guest_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  phone text NOT NULL,
  full_name text,
  points numeric NOT NULL DEFAULT 0,
  visits integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, phone)
);
GRANT SELECT ON public.guest_profiles TO authenticated;
GRANT ALL ON public.guest_profiles TO service_role;
ALTER TABLE public.guest_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read guests" ON public.guest_profiles FOR SELECT TO authenticated
  USING (public.is_restaurant_staff(auth.uid(), restaurant_id));

CREATE TABLE IF NOT EXISTS public.loyalty_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  guest_profile_id uuid NOT NULL REFERENCES public.guest_profiles(id) ON DELETE CASCADE,
  points numeric NOT NULL DEFAULT 0,
  reason text NOT NULL DEFAULT 'order',
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.loyalty_events TO authenticated;
GRANT ALL ON public.loyalty_events TO service_role;
ALTER TABLE public.loyalty_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read loyalty events" ON public.loyalty_events FOR SELECT TO authenticated
  USING (public.is_restaurant_staff(auth.uid(), restaurant_id));

-- one-time codes for phone sign-up
CREATE TABLE IF NOT EXISTS public.guest_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  phone text NOT NULL,
  code text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.guest_otps TO service_role;
ALTER TABLE public.guest_otps ENABLE ROW LEVEL SECURITY;

-- 8. Learned pairings
CREATE TABLE IF NOT EXISTS public.pairing_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  item_a uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  item_b uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  co_orders integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, item_a, item_b)
);
GRANT SELECT ON public.pairing_stats TO authenticated;
GRANT ALL ON public.pairing_stats TO service_role;
ALTER TABLE public.pairing_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read pairing stats" ON public.pairing_stats FOR SELECT TO authenticated
  USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
