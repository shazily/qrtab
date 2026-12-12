ALTER TABLE public.restaurants ADD COLUMN ordering_enabled boolean NOT NULL DEFAULT false;
UPDATE public.restaurants SET ordering_enabled = true
 WHERE is_demo = true OR id = '812f93d4-6ab2-446c-adb7-51769abfa426';

ALTER TABLE public.orders ADD COLUMN is_demo_order boolean NOT NULL DEFAULT false;
CREATE INDEX orders_demo_purge_idx ON public.orders (created_at) WHERE is_demo_order;

CREATE TABLE public.ordering_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  actor_user_id uuid,
  old_value boolean NOT NULL,
  new_value boolean NOT NULL,
  source text NOT NULL CHECK (source IN ('platform_admin','system')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ordering_audit_log_restaurant_idx ON public.ordering_audit_log (restaurant_id, created_at DESC);
GRANT SELECT ON public.ordering_audit_log TO authenticated;
GRANT ALL ON public.ordering_audit_log TO service_role;
ALTER TABLE public.ordering_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "platform and managers read ordering audit" ON public.ordering_audit_log
  FOR SELECT TO authenticated
  USING (public.has_restaurant_role((select auth.uid()), restaurant_id, 'manager'::public.app_role));

CREATE TABLE public.upgrade_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  requested_by_user_id uuid NOT NULL,
  contact_name text NOT NULL CHECK (char_length(contact_name) BETWEEN 1 AND 120),
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  table_count integer NOT NULL CHECK (table_count BETWEEN 1 AND 1000),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','activated','declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX upgrade_requests_one_open ON public.upgrade_requests (restaurant_id) WHERE status IN ('new','contacted');
CREATE INDEX upgrade_requests_restaurant_idx ON public.upgrade_requests (restaurant_id, created_at DESC);
CREATE INDEX upgrade_requests_status_idx ON public.upgrade_requests (status, created_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.upgrade_requests TO authenticated;
GRANT ALL ON public.upgrade_requests TO service_role;
ALTER TABLE public.upgrade_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "managers and platform read upgrade requests" ON public.upgrade_requests
  FOR SELECT TO authenticated
  USING (public.has_restaurant_role((select auth.uid()), restaurant_id, 'manager'::public.app_role));
CREATE POLICY "managers create upgrade requests" ON public.upgrade_requests
  FOR INSERT TO authenticated
  WITH CHECK (public.has_restaurant_role((select auth.uid()), restaurant_id, 'manager'::public.app_role)
    AND requested_by_user_id = (select auth.uid()) AND status = 'new');
CREATE POLICY "managers and platform update upgrade requests" ON public.upgrade_requests
  FOR UPDATE TO authenticated
  USING (public.has_restaurant_role((select auth.uid()), restaurant_id, 'manager'::public.app_role))
  WITH CHECK (public.has_restaurant_role((select auth.uid()), restaurant_id, 'manager'::public.app_role));

CREATE FUNCTION public.guard_upgrade_request() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' AND coalesce(auth.role(), '') IN ('authenticated','anon')
     AND NOT public.is_platform_admin(auth.uid()) THEN
    IF NEW.status IS DISTINCT FROM OLD.status OR NEW.restaurant_id IS DISTINCT FROM OLD.restaurant_id THEN
      RAISE EXCEPTION 'Only TableQR can change a request status';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_upgrade_request BEFORE INSERT OR UPDATE ON public.upgrade_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_upgrade_request();

-- Only the platform team (or trusted server code) may change the ordering tier; every change is audited.
CREATE FUNCTION public.audit_ordering_enabled() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE is_platform boolean := auth.uid() IS NOT NULL AND public.is_platform_admin(auth.uid());
BEGIN
  IF coalesce(auth.role(), '') IN ('authenticated','anon') AND NOT is_platform THEN
    RAISE EXCEPTION 'Only TableQR can change the ordering plan';
  END IF;
  INSERT INTO public.ordering_audit_log (restaurant_id, actor_user_id, old_value, new_value, source)
  VALUES (NEW.id, auth.uid(), OLD.ordering_enabled, NEW.ordering_enabled,
          CASE WHEN is_platform THEN 'platform_admin' ELSE 'system' END);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.audit_ordering_enabled() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER audit_ordering_enabled AFTER UPDATE OF ordering_enabled ON public.restaurants
  FOR EACH ROW WHEN (OLD.ordering_enabled IS DISTINCT FROM NEW.ordering_enabled)
  EXECUTE FUNCTION public.audit_ordering_enabled();

-- Self-serve inserts can never start with ordering on.
CREATE FUNCTION public.guard_new_restaurant_ordering() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF coalesce(auth.role(), '') IN ('authenticated','anon') AND NOT public.is_platform_admin(auth.uid()) THEN
    NEW.ordering_enabled := false;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_new_restaurant_ordering BEFORE INSERT ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.guard_new_restaurant_ordering();

-- No new order (guest draft or staff ticket) without the ordering tier; demo orders are marked.
CREATE FUNCTION public.guard_order_creation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  SELECT ordering_enabled, is_demo INTO r FROM public.restaurants WHERE id = NEW.restaurant_id;
  IF NOT coalesce(r.ordering_enabled, false) THEN
    RAISE EXCEPTION 'ORDERING_DISABLED';
  END IF;
  NEW.is_demo_order := coalesce(r.is_demo, false);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_order_creation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER a_guard_order_creation BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_order_creation();

-- Demo sandbox clean-up: marked demo orders older than a day, then emptied demo visits and stale demo waiter calls.
CREATE FUNCTION public.purge_demo_sandbox() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE removed integer;
BEGIN
  DELETE FROM public.orders WHERE is_demo_order AND created_at < now() - interval '24 hours';
  GET DIAGNOSTICS removed = ROW_COUNT;
  DELETE FROM public.table_sessions s USING public.restaurants r
   WHERE r.id = s.restaurant_id AND r.is_demo AND s.demo_visit_id IS NOT NULL
     AND s.created_at < now() - interval '24 hours'
     AND NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.table_session_id = s.id);
  UPDATE public.table_sessions s SET waiter_called_at = NULL FROM public.restaurants r
   WHERE r.id = s.restaurant_id AND r.is_demo AND s.waiter_called_at < now() - interval '24 hours';
  RETURN removed;
END $$;
REVOKE EXECUTE ON FUNCTION public.purge_demo_sandbox() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_demo_sandbox() TO service_role;