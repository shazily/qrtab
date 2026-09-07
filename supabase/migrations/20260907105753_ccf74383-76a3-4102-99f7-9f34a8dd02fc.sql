
-- ENUMS
CREATE TYPE public.app_role AS ENUM ('platform_admin','manager','waiter','kitchen','cashier');
CREATE TYPE public.item_status AS ENUM ('queued','preparing','ready','served');
CREATE TYPE public.session_status AS ENUM ('active','closed');

-- PROFILES
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_admins TO authenticated;
GRANT ALL ON public.platform_admins TO service_role;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  logo_url text,
  primary_color text NOT NULL DEFAULT '#6B1220',
  accent_color text NOT NULL DEFAULT '#B7862E',
  plan text NOT NULL DEFAULT 'free_trial',
  max_branches int NOT NULL DEFAULT 2,
  max_tables int NOT NULL DEFAULT 20,
  dessert_nudge_threshold numeric NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.restaurants TO authenticated;
GRANT ALL ON public.restaurants TO service_role;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.branches TO authenticated;
GRANT ALL ON public.branches TO service_role;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.restaurant_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  table_number text NOT NULL,
  qr_token text NOT NULL DEFAULT encode(gen_random_bytes(18),'hex'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (branch_id, table_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.restaurant_tables TO authenticated;
GRANT ALL ON public.restaurant_tables TO service_role;
ALTER TABLE public.restaurant_tables ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.staff_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  role public.app_role NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, restaurant_id, role)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_users TO authenticated;
GRANT ALL ON public.staff_users TO service_role;
ALTER TABLE public.staff_users ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL,
  icon text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_categories TO authenticated;
GRANT ALL ON public.menu_categories TO service_role;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.menu_categories(id) ON DELETE SET NULL,
  name text NOT NULL,
  base_price numeric NOT NULL DEFAULT 0,
  notes text,
  day_tags text[] NOT NULL DEFAULT '{}',
  is_spicy boolean NOT NULL DEFAULT false,
  is_veg boolean NOT NULL DEFAULT false,
  group_tag text,
  is_active boolean NOT NULL DEFAULT true,
  is_popular boolean NOT NULL DEFAULT false,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_items TO authenticated;
GRANT ALL ON public.menu_items TO service_role;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.menu_item_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  variant_name text NOT NULL,
  price numeric NOT NULL DEFAULT 0,
  sort_order int NOT NULL DEFAULT 0
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_item_variants TO authenticated;
GRANT ALL ON public.menu_item_variants TO service_role;
ALTER TABLE public.menu_item_variants ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.pairing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  source_group text NOT NULL,
  target_group text NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pairing_rules TO authenticated;
GRANT ALL ON public.pairing_rules TO service_role;
ALTER TABLE public.pairing_rules ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.daily_specials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  day_of_week int NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  UNIQUE (restaurant_id, day_of_week, menu_item_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_specials TO authenticated;
GRANT ALL ON public.daily_specials TO service_role;
ALTER TABLE public.daily_specials ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.table_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  status public.session_status NOT NULL DEFAULT 'active',
  token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE UNIQUE INDEX one_active_session_per_table ON public.table_sessions (table_id) WHERE status = 'active';
GRANT SELECT, INSERT, UPDATE, DELETE ON public.table_sessions TO authenticated;
GRANT ALL ON public.table_sessions TO service_role;
ALTER TABLE public.table_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  table_session_id uuid NOT NULL REFERENCES public.table_sessions(id) ON DELETE CASCADE,
  is_printed boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'customer',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES public.menu_item_variants(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  variant_name text,
  unit_price numeric NOT NULL DEFAULT 0,
  quantity int NOT NULL DEFAULT 1,
  status public.item_status NOT NULL DEFAULT 'queued',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.impersonation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'read_only',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
GRANT SELECT, INSERT, UPDATE ON public.impersonation_logs TO authenticated;
GRANT ALL ON public.impersonation_logs TO service_role;
ALTER TABLE public.impersonation_logs ENABLE ROW LEVEL SECURITY;

-- HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.is_platform_admin(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = _uid);
$$;

CREATE OR REPLACE FUNCTION public.is_restaurant_staff(_uid uuid, _restaurant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.staff_users
    WHERE user_id = _uid AND restaurant_id = _restaurant_id
  ) OR public.is_platform_admin(_uid);
$$;

CREATE OR REPLACE FUNCTION public.has_restaurant_role(_uid uuid, _restaurant_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.staff_users
    WHERE user_id = _uid AND restaurant_id = _restaurant_id AND role = _role
  ) OR public.is_platform_admin(_uid);
$$;

-- POLICIES
CREATE POLICY "own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_platform_admin(auth.uid()));
CREATE POLICY "update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid());
CREATE POLICY "insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

CREATE POLICY "read platform admins" ON public.platform_admins FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_platform_admin(auth.uid()));

CREATE POLICY "staff read own restaurant" ON public.restaurants FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), id));
CREATE POLICY "manager updates restaurant" ON public.restaurants FOR UPDATE TO authenticated USING (public.has_restaurant_role(auth.uid(), id, 'manager'));
CREATE POLICY "platform inserts restaurant" ON public.restaurants FOR INSERT TO authenticated WITH CHECK (public.is_platform_admin(auth.uid()));
CREATE POLICY "platform deletes restaurant" ON public.restaurants FOR DELETE TO authenticated USING (public.is_platform_admin(auth.uid()));

CREATE POLICY "staff read branches" ON public.branches FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes branches" ON public.branches FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE POLICY "staff read tables" ON public.restaurant_tables FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes tables" ON public.restaurant_tables FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE POLICY "staff read staff" ON public.staff_users FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes staff" ON public.staff_users FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE POLICY "staff read categories" ON public.menu_categories FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes categories" ON public.menu_categories FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE POLICY "staff read items" ON public.menu_items FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes items" ON public.menu_items FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE POLICY "staff read variants" ON public.menu_item_variants FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes variants" ON public.menu_item_variants FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE POLICY "staff read pairings" ON public.pairing_rules FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes pairings" ON public.pairing_rules FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE POLICY "staff read specials" ON public.daily_specials FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "manager writes specials" ON public.daily_specials FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE POLICY "staff read sessions" ON public.table_sessions FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "staff writes sessions" ON public.table_sessions FOR ALL TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id)) WITH CHECK (public.is_restaurant_staff(auth.uid(), restaurant_id));

CREATE POLICY "staff read orders" ON public.orders FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "staff writes orders" ON public.orders FOR ALL TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id)) WITH CHECK (public.is_restaurant_staff(auth.uid(), restaurant_id));

CREATE POLICY "staff read order items" ON public.order_items FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "staff writes order items" ON public.order_items FOR ALL TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id)) WITH CHECK (public.is_restaurant_staff(auth.uid(), restaurant_id));

CREATE POLICY "platform reads logs" ON public.impersonation_logs FOR SELECT TO authenticated USING (public.is_platform_admin(auth.uid()));
CREATE POLICY "platform writes logs" ON public.impersonation_logs FOR INSERT TO authenticated WITH CHECK (public.is_platform_admin(auth.uid()) AND platform_user_id = auth.uid());
CREATE POLICY "platform updates logs" ON public.impersonation_logs FOR UPDATE TO authenticated USING (public.is_platform_admin(auth.uid()));

-- PROFILE TRIGGER
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name',''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
