CREATE TABLE public.demo_accounts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.demo_accounts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.demo_accounts TO service_role;
ALTER TABLE public.demo_accounts ENABLE ROW LEVEL SECURITY;

INSERT INTO public.demo_accounts (user_id, role) VALUES
  ('31f8a4e6-2755-4638-91f9-344b7a236c29', 'manager'),
  ('6123b6ca-bcf3-451b-8308-d14a3d1dad48', 'waiter'),
  ('2bd0d838-7d17-4bc1-8b49-88ab6882db0c', 'kitchen'),
  ('f7bd3f72-60ff-45d5-8423-1cb99a4414e4', 'cashier');

CREATE FUNCTION public.is_demo_account(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.demo_accounts WHERE user_id = _uid);
$$;
REVOKE EXECUTE ON FUNCTION public.is_demo_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_demo_account(uuid) TO authenticated, service_role;

-- Fires inside SECURITY DEFINER functions too, where row-level security does not apply.
CREATE FUNCTION public.block_demo_account_writes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.demo_accounts WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Demo accounts are read-only' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.block_demo_account_writes() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' LOOP
    EXECUTE format('CREATE POLICY "demo accounts cannot insert" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (NOT (SELECT public.is_demo_account((SELECT auth.uid()))))', t.relname);
    EXECUTE format('CREATE POLICY "demo accounts cannot update" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (NOT (SELECT public.is_demo_account((SELECT auth.uid())))) WITH CHECK (NOT (SELECT public.is_demo_account((SELECT auth.uid()))))', t.relname);
    EXECUTE format('CREATE POLICY "demo accounts cannot delete" ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (NOT (SELECT public.is_demo_account((SELECT auth.uid()))))', t.relname);
    EXECUTE format('CREATE TRIGGER block_demo_account_writes BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.block_demo_account_writes()', t.relname);
  END LOOP;
END $$;