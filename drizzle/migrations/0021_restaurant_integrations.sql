CREATE TABLE public.restaurant_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('messaging','delivery')),
  provider text NOT NULL CHECK (provider IN ('whatsapp','talabat','deliveroo','noon','careem','keeta','deliverect','urbanpiper')),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','active','paused')),
  external_ref text CHECK (char_length(external_ref) <= 120),
  contact_email text CHECK (char_length(contact_email) <= 200),
  notes text CHECK (char_length(notes) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, provider)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.restaurant_integrations TO authenticated;
GRANT ALL ON public.restaurant_integrations TO service_role;
ALTER TABLE public.restaurant_integrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "managers read integrations" ON public.restaurant_integrations FOR SELECT TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));
CREATE POLICY "managers add integrations" ON public.restaurant_integrations FOR INSERT TO authenticated WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));
CREATE POLICY "managers edit integrations" ON public.restaurant_integrations FOR UPDATE TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));
CREATE POLICY "managers remove integrations" ON public.restaurant_integrations FOR DELETE TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE OR REPLACE FUNCTION public.guard_integration_status() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF current_user NOT IN ('service_role','postgres','supabase_admin') THEN
    IF TG_OP = 'INSERT' AND NEW.status = 'active' THEN NEW.status := 'requested'; END IF;
    IF TG_OP = 'UPDATE' AND NEW.status = 'active' AND OLD.status <> 'active' THEN
      RAISE EXCEPTION 'Only TableQR can activate an integration';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.status = 'active' AND (NEW.external_ref IS DISTINCT FROM OLD.external_ref OR NEW.provider <> OLD.provider) THEN
      RAISE EXCEPTION 'Pause the integration before changing its store ID';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER restaurant_integrations_guard BEFORE INSERT OR UPDATE ON public.restaurant_integrations FOR EACH ROW EXECUTE FUNCTION public.guard_integration_status();