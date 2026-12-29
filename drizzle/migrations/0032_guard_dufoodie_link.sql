-- Signed-in users may point a restaurant at a Dufoodie page, but only the
-- Dufoodie confirmation (service role) can mark that link verified.
CREATE OR REPLACE FUNCTION public.guard_dufoodie_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF coalesce(auth.role(), '') IN ('authenticated', 'anon') THEN
    IF NEW.dufoodie_slug IS NULL THEN
      NEW.dufoodie_link_status := NULL;
    ELSIF TG_OP = 'UPDATE'
      AND NEW.dufoodie_slug IS NOT DISTINCT FROM OLD.dufoodie_slug
      AND NEW.dufoodie_link_status IS NOT DISTINCT FROM OLD.dufoodie_link_status THEN
      NULL;
    ELSE
      NEW.dufoodie_link_status := 'suggested';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_dufoodie_link ON public.restaurants;
CREATE TRIGGER guard_dufoodie_link
BEFORE INSERT OR UPDATE ON public.restaurants
FOR EACH ROW EXECUTE FUNCTION public.guard_dufoodie_link();